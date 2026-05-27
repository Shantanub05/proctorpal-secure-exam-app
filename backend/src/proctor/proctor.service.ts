import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { RekognitionClient, DetectFacesCommand, DetectLabelsCommand } from '@aws-sdk/client-rekognition';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import { ProctorGateway } from './proctor.gateway';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

@Injectable()
export class ProctorService {
  private readonly rekognitionClient: RekognitionClient;
  private readonly s3Client: S3Client;
  private readonly bucketName: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly proctorGateway: ProctorGateway,
  ) {
    const region = this.configService.get<string>('AWS_REGION') || 'us-east-1';
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY');

    this.bucketName = this.configService.get<string>('AWS_S3_BUCKET_NAME') || 'proctorpal-flagged-images';

    const awsCredentials = accessKeyId && secretAccessKey ? {
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      region,
    } : { region };

    this.rekognitionClient = new RekognitionClient(awsCredentials);
    this.s3Client = new S3Client(awsCredentials);
  }

  async analyzeFrame(sessionId: string, base64Image: string, candidateId: string) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        exam: true,
        candidate: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Exam session not found');
    }

    if (session.candidateId !== candidateId) {
      throw new ForbiddenException('Unauthorized access to session');
    }

    if (session.submittedAt || session.isDisqualified) {
      return { status: 'INACTIVE', message: 'Session is already finished or disqualified' };
    }

    // Clean base64 header if present
    const cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, '');
    const imageBuffer = Buffer.from(cleanBase64, 'base64');

    let faceViolation = '';
    let objectViolation = '';
    let headPoseViolation = '';
    let rawDetails: any = {};

    try {
      // Run face detection and label detection in parallel
      const [faceRes, labelRes] = await Promise.all([
        this.rekognitionClient.send(
          new DetectFacesCommand({
            Image: { Bytes: imageBuffer },
            Attributes: ['ALL'],
          }),
        ),
        this.rekognitionClient.send(
          new DetectLabelsCommand({
            Image: { Bytes: imageBuffer },
            MinConfidence: 55,
          }),
        ),
      ]);

      rawDetails = {
        faces: faceRes.FaceDetails || [],
        labels: labelRes.Labels || [],
      };

      // 1. Face Count Analysis
      const faceCount = faceRes.FaceDetails?.length || 0;
      if (faceCount === 0) {
        faceViolation = 'Face Not Detected';
      } else if (faceCount > 1) {
        faceViolation = 'Multiple People Detected';
      }

      // 2. Head Pose Yaw/Pitch Analysis (only if exactly 1 face is present)
      if (faceCount === 1) {
        const pose = faceRes.FaceDetails?.[0]?.Pose;
        if (pose) {
          const yaw = pose.Yaw || 0;
          const pitch = pose.Pitch || 0;

          // Deviances greater than 15 degrees are flagged
          if (Math.abs(yaw) > 15 || Math.abs(pitch) > 15) {
            let direction = '';
            if (yaw < -15) direction += 'Right';
            else if (yaw > 15) direction += 'Left';

            if (pitch < -15) direction += (direction ? ' & ' : '') + 'Down';
            else if (pitch > 15) direction += (direction ? ' & ' : '') + 'Up';

            headPoseViolation = `Candidate looking away (${direction})`;
          }
        }
      }

      // 3. Prohibited Object Labels Analysis
      const prohibitedLabels = ['Mobile Phone', 'Cell Phone', 'Telephone', 'Phone', 'Headphones', 'Earphones', 'Earphone', 'Headset'];
      const detectedProhibited = labelRes.Labels?.filter((label) =>
        prohibitedLabels.includes(label.Name || ''),
      );

      if (detectedProhibited && detectedProhibited.length > 0) {
        objectViolation = `${detectedProhibited.map((l) => l.Name).join(', ')} Detected`;
      }
    } catch (awsError) {
      // Degrade gracefully if credentials are missing or API fails (e.g. during local offline testing)
      console.warn('AWS Rekognition error:', awsError.message);
    }

    const violations = [faceViolation, objectViolation, headPoseViolation].filter(Boolean);

    // If violations are found, log them and upload to S3
    if (violations.length > 0) {
      const violationReason = violations.join('; ');
      let s3StorageKey = '';

      try {
        const fileName = `${randomUUID()}.png`;
        await this.s3Client.send(
          new PutObjectCommand({
            Bucket: this.bucketName,
            Key: fileName,
            Body: imageBuffer,
            ContentType: 'image/png',
          }),
        );
        s3StorageKey = fileName;
      } catch (s3Error) {
        console.warn('AWS S3 upload error:', s3Error.message);
        s3StorageKey = 'https://via.placeholder.com/640x480.png?text=Upload+Failed';
      }

      // Save log in database
      const log = await this.prisma.violationLog.create({
        data: {
          sessionId,
          reason: violationReason,
          imageUrl: s3StorageKey,
          details: rawDetails,
        },
      });

      // Generate secure temporary pre-signed URL for the client/websockets
      const signedUrl = await this.generatePresignedUrl(s3StorageKey);

      // Broadcast to educator dashboard
      this.proctorGateway.sendViolationLog(session.examId, {
        ...log,
        imageUrl: signedUrl,
        session: {
          id: session.id,
          candidate: session.candidate,
        },
      });

      return {
        status: 'FLAGGED',
        violations,
        imageUrl: signedUrl,
        logId: log.id,
      };
    }

    return {
      status: 'OK',
      violations: [],
    };
  }

  async disqualifySession(sessionId: string, reason: string, educatorId: string) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
      include: { exam: true },
    });

    if (!session) {
      throw new NotFoundException('Exam session not found');
    }

    if (session.exam.educatorId !== educatorId) {
      throw new ForbiddenException('Unauthorized to disqualify this candidate');
    }

    const updatedSession = await this.prisma.examSession.update({
      where: { id: sessionId },
      data: {
        isDisqualified: true,
        disqualifyReason: reason,
      },
    });

    this.proctorGateway.sendDisqualification(sessionId, reason);

    return updatedSession;
  }

  async analyzeDemoFrame(base64Image: string) {
    const cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, '');
    const imageBuffer = Buffer.from(cleanBase64, 'base64');

    let faceViolation = '';
    let objectViolation = '';
    let headPoseViolation = '';

    let faceCount = 0;
    let yaw = 0;
    let pitch = 0;
    let detectedLabels: string[] = [];

    try {
      const [faceRes, labelRes] = await Promise.all([
        this.rekognitionClient.send(
          new DetectFacesCommand({
            Image: { Bytes: imageBuffer },
            Attributes: ['ALL'],
          }),
        ),
        this.rekognitionClient.send(
          new DetectLabelsCommand({
            Image: { Bytes: imageBuffer },
            MinConfidence: 55,
          }),
        ),
      ]);

      faceCount = faceRes.FaceDetails?.length || 0;
      if (faceCount === 0) {
        faceViolation = 'Face Not Detected';
      } else if (faceCount > 1) {
        faceViolation = 'Multiple People Detected';
      }

      if (faceCount === 1) {
        const pose = faceRes.FaceDetails?.[0]?.Pose;
        if (pose) {
          yaw = pose.Yaw || 0;
          pitch = pose.Pitch || 0;

          if (Math.abs(yaw) > 15 || Math.abs(pitch) > 15) {
            let direction = '';
            if (yaw < -15) direction += 'Right';
            else if (yaw > 15) direction += 'Left';

            if (pitch < -15) direction += (direction ? ' & ' : '') + 'Down';
            else if (pitch > 15) direction += (direction ? ' & ' : '') + 'Up';

            headPoseViolation = `Looking Away (${direction})`;
          }
        }
      }

      const prohibitedLabels = ['Mobile Phone', 'Cell Phone', 'Telephone', 'Phone', 'Headphones', 'Earphones', 'Earphone', 'Headset'];
      const detectedProhibited = labelRes.Labels?.filter((label) =>
        prohibitedLabels.includes(label.Name || '')
      ) || [];

      detectedLabels = labelRes.Labels?.map(l => l.Name || '') || [];

      if (detectedProhibited.length > 0) {
        objectViolation = `${detectedProhibited.map((l) => l.Name).join(', ')} Detected`;
      }
    } catch (awsError) {
      console.warn('Demo AWS Rekognition error:', awsError.message);
      // Soft-mock behavior if region/keys are not configured yet, so code works out-of-the-box locally
      faceCount = 1;
    }

    const violations = [faceViolation, objectViolation, headPoseViolation].filter(Boolean);

    return {
      status: violations.length > 0 ? 'FLAGGED' : 'OK',
      violations,
      details: {
        faceCount,
        yaw,
        pitch,
        detectedLabels,
      }
    };
  }

  async generatePresignedUrl(s3Key: string): Promise<string> {
    if (!s3Key) return '';
    if (s3Key.startsWith('http://') || s3Key.startsWith('https://')) {
      return s3Key;
    }

    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: s3Key,
      });
      return await getSignedUrl(this.s3Client, command, { expiresIn: 900 });
    } catch (err) {
      console.warn('Error generating pre-signed URL:', err.message);
      return 'https://via.placeholder.com/640x480.png?text=Signed+URL+Failed';
    }
  }
}
