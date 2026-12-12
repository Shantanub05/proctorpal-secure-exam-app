import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { RekognitionClient, DetectFacesCommand, DetectLabelsCommand } from '@aws-sdk/client-rekognition';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomBytes, randomUUID } from 'crypto';
import { ProctorGateway } from './proctor.gateway';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { getLiveScanResetAt, reserveRekognitionScan, TRIAL_SECONDS } from './rekognition-quota';

const EVIDENCE_LINK_TTL = 900;
const POSTGRES_EVIDENCE_PREFIX = 'postgres:';
const TRIAL_AUDIENCE = 'proctorpal-demo-trial';
const LIVE_DISABLED = 'Live proctoring is disabled.';
const LIVE_LIMIT = 'The live scan limit has been reached.';
const LIVE_ERROR = 'Live proctoring is temporarily unavailable.';

@Injectable()
export class ProctorService {
  private readonly rekognitionClient: RekognitionClient;
  private readonly rekognitionEnabled: boolean;
  private readonly trialSecret: string;
  private readonly s3Client: S3Client;
  private readonly bucketName: string;
  private readonly evidenceStorage: 's3' | 'postgres';
  private readonly evidenceSecret: string;
  private readonly publicApiUrl: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly proctorGateway: ProctorGateway,
    private readonly jwtService: JwtService,
  ) {
    const region = this.configService.get<string>('AWS_REGION') || 'us-east-1';
    const accessKeyId = this.configService.get<string>('AWS_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>('AWS_SECRET_ACCESS_KEY');
    const sessionToken = this.configService.get<string>('AWS_SESSION_TOKEN') || undefined;

    const awsCredentials = accessKeyId && secretAccessKey ? {
      credentials: {
        accessKeyId,
        secretAccessKey,
        ...(sessionToken && { sessionToken }),
      },
      region,
    } : { region };

    this.rekognitionClient = new RekognitionClient({ ...awsCredentials, maxAttempts: 1 });
    this.rekognitionEnabled = this.configService.get<string>('REKOGNITION_ENABLED') === 'true';

    const evidenceStorage = this.configService.get<string>('EVIDENCE_STORAGE') || 's3';
    if (evidenceStorage !== 's3' && evidenceStorage !== 'postgres') {
      throw new Error('EVIDENCE_STORAGE must be s3 or postgres');
    }
    this.evidenceStorage = evidenceStorage;
    const jwtSecret = this.configService.get<string>('JWT_SECRET');
    // Separate evidence link signatures from authentication tokens.
    this.evidenceSecret = jwtSecret
      ? createHmac('sha256', jwtSecret).update('proctorpal:evidence:v1').digest('hex')
      : randomBytes(32).toString('hex');
    this.trialSecret = jwtSecret
      ? createHmac('sha256', jwtSecret).update(TRIAL_AUDIENCE).digest('hex')
      : randomBytes(32).toString('hex');
    this.publicApiUrl = this.configService.get<string>('API_PUBLIC_URL')
      || `http://localhost:${this.configService.get<string>('PORT') || '3001'}`;

    const storageEndpoint = this.configService.get<string>('S3_ENDPOINT') || undefined;
    const storageAccessKeyId = this.configService.get<string>('S3_ACCESS_KEY_ID');
    const storageSecretAccessKey = this.configService.get<string>('S3_SECRET_ACCESS_KEY');

    if (
      Boolean(storageAccessKeyId) !== Boolean(storageSecretAccessKey) ||
      (storageEndpoint && !storageAccessKeyId)
    ) {
      throw new Error('Configure both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY when setting storage credentials or S3_ENDPOINT');
    }

    this.bucketName = this.configService.get<string>('S3_BUCKET_NAME')
      || this.configService.get<string>('AWS_S3_BUCKET_NAME')
      || 'proctorpal-flagged-images';
    this.s3Client = new S3Client({
      endpoint: storageEndpoint,
      region: this.configService.get<string>('S3_REGION') || (storageEndpoint ? 'auto' : region),
      credentials: storageAccessKeyId && storageSecretAccessKey
        ? { accessKeyId: storageAccessKeyId, secretAccessKey: storageSecretAccessKey }
        : awsCredentials.credentials,
    });
  }

  private async scanWithRekognition(image: Buffer, trialId?: string) {
    if (!this.rekognitionEnabled) return { ok: false, reason: 'disabled', warning: LIVE_DISABLED } as const;

    try {
      const reservation = await reserveRekognitionScan(this.prisma, trialId);
      if (reservation === 'interval') {
        return { ok: false, reason: 'interval', warning: 'Wait three seconds between live scans.' } as const;
      }
      if (reservation === 'limit') return { ok: false, reason: 'limit', warning: LIVE_LIMIT } as const;

      const [faceRes, labelRes] = await Promise.all([
        this.rekognitionClient.send(new DetectFacesCommand({
          Image: { Bytes: image },
          Attributes: ['ALL'],
        })),
        this.rekognitionClient.send(new DetectLabelsCommand({
          Image: { Bytes: image },
          MinConfidence: 55,
        })),
      ]);
      return { ok: true, faceRes, labelRes } as const;
    } catch (error) {
      console.warn('Live proctoring failed:', error instanceof Error ? error.name : 'Unknown error');
      return { ok: false, reason: 'error', warning: LIVE_ERROR } as const;
    }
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
    const scan = await this.scanWithRekognition(imageBuffer);
    if (!scan.ok) {
      return { status: 'UNAVAILABLE', violations: [], reason: scan.reason, message: scan.warning };
    }
    const { faceRes, labelRes } = scan;
    const rawDetails = {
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

    const violations = [faceViolation, objectViolation, headPoseViolation].filter(Boolean);

    if (violations.length > 0) {
      const violationReason = violations.join('; ');
      const evidenceId = this.evidenceStorage === 'postgres' ? randomUUID() : undefined;
      const storageKey = evidenceId
        ? `${POSTGRES_EVIDENCE_PREFIX}${evidenceId}`
        : await this.uploadEvidence(imageBuffer);

      const log = await this.prisma.violationLog.create({
        data: {
          sessionId,
          reason: violationReason,
          imageUrl: storageKey,
          details: JSON.parse(JSON.stringify(rawDetails)),
          ...(evidenceId && {
            evidence: {
              create: {
                id: evidenceId,
                contentType: this.getImageContentType(imageBuffer),
                bytes: new Uint8Array(imageBuffer),
              },
            },
          }),
        },
      });

      const signedUrl = await this.generatePresignedUrl(storageKey);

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

  async getDemoAvailability() {
    if (!this.rekognitionEnabled) return { mode: 'unavailable', reason: 'disabled', warning: LIVE_DISABLED } as const;
    try {
      const retryAt = await getLiveScanResetAt(this.prisma);
      if (retryAt) {
        return { mode: 'unavailable', reason: 'limit', warning: LIVE_LIMIT, retryAt } as const;
      }
      return { mode: 'live' } as const;
    } catch (error) {
      console.warn('Live scan availability check failed:', error instanceof Error ? error.name : 'Unknown error');
      return { mode: 'unavailable', reason: 'error', warning: LIVE_ERROR } as const;
    }
  }

  async startDemoTrial() {
    const availability = await this.getDemoAvailability();
    if (availability.mode !== 'live') return { ...availability, token: undefined };
    const token = await this.jwtService.signAsync({}, {
      secret: this.trialSecret,
      subject: randomUUID(),
      audience: TRIAL_AUDIENCE,
      expiresIn: TRIAL_SECONDS,
    });
    return { mode: 'live', token };
  }

  private unavailableDemoFrame(reason: string, warning: string, retryAt?: string) {
    return {
      mode: 'unavailable',
      status: 'UNAVAILABLE',
      reason,
      details: { warning, ...(retryAt && { retryAt }) },
    };
  }

  async analyzeDemoFrame(base64Image: string, trialToken?: string) {
    if (!this.rekognitionEnabled) return this.unavailableDemoFrame('disabled', LIVE_DISABLED);
    if (!trialToken) return this.unavailableDemoFrame('opt-in', 'Start the live demo before scanning.');
    let trialId: string;
    try {
      const claims = await this.jwtService.verifyAsync<{ sub: string }>(trialToken, {
        secret: this.trialSecret,
        audience: TRIAL_AUDIENCE,
      });
      trialId = claims.sub;
    } catch {
      return this.unavailableDemoFrame('expired', 'The live trial has ended.');
    }

    const cleanBase64 = base64Image.replace(/^data:image\/\w+;base64,/, '');
    const imageBuffer = Buffer.from(cleanBase64, 'base64');

    let faceViolation = '';
    let objectViolation = '';
    let headPoseViolation = '';

    const scan = await this.scanWithRekognition(imageBuffer, trialId);
    if (!scan.ok) {
      const availability = scan.reason === 'limit' ? await this.getDemoAvailability() : undefined;
      const retryAt = availability?.mode === 'unavailable' && availability.reason === 'limit' ? availability.retryAt : undefined;
      return this.unavailableDemoFrame(scan.reason, scan.warning, retryAt);
    }
    const { faceRes, labelRes } = scan;
    const faceCount = faceRes.FaceDetails?.length || 0;
    let yaw = 0;
    let pitch = 0;
    const detectedLabels = labelRes.Labels?.map(l => l.Name || '') || [];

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

    if (detectedProhibited.length > 0) {
      objectViolation = `${detectedProhibited.map((l) => l.Name).join(', ')} Detected`;
    }

    const violations = [faceViolation, objectViolation, headPoseViolation].filter(Boolean);

    return {
      mode: 'live',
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

  private async uploadEvidence(image: Buffer): Promise<string> {
    try {
      const fileName = `${randomUUID()}.png`;
      await this.s3Client.send(new PutObjectCommand({
        Bucket: this.bucketName,
        Key: fileName,
        Body: image,
        ContentType: 'image/png',
      }));
      return fileName;
    } catch (error) {
      console.warn('Object storage upload error:', error.message);
      return 'https://via.placeholder.com/640x480.png?text=Upload+Failed';
    }
  }

  private getImageContentType(image: Buffer): string {
    if (image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff) {
      return 'image/jpeg';
    }
    if (image.toString('ascii', 0, 4) === 'RIFF' && image.toString('ascii', 8, 12) === 'WEBP') {
      return 'image/webp';
    }
    return 'image/png';
  }

  async getStoredEvidence(id: string, token: unknown) {
    if (typeof token !== 'string') throw new NotFoundException('Evidence not found');
    try {
      await this.jwtService.verifyAsync(token, { secret: this.evidenceSecret, subject: id });
    } catch {
      throw new NotFoundException('Evidence not found');
    }

    const evidence = await this.prisma.violationImage.findUnique({
      where: { id },
      select: { bytes: true, contentType: true },
    });
    if (!evidence) throw new NotFoundException('Evidence not found');
    return evidence;
  }

  async generatePresignedUrl(storageKey: string): Promise<string> {
    if (!storageKey) return '';
    if (storageKey.startsWith('http://') || storageKey.startsWith('https://')) {
      return storageKey;
    }
    if (storageKey.startsWith(POSTGRES_EVIDENCE_PREFIX)) {
      const id = storageKey.slice(POSTGRES_EVIDENCE_PREFIX.length);
      const url = new URL(`/api/proctor/evidence/${encodeURIComponent(id)}`, this.publicApiUrl);
      const token = await this.jwtService.signAsync({}, {
        subject: id,
        secret: this.evidenceSecret,
        expiresIn: EVIDENCE_LINK_TTL,
      });
      url.searchParams.set('token', token);
      return url.toString();
    }

    try {
      const command = new GetObjectCommand({
        Bucket: this.bucketName,
        Key: storageKey,
      });
      return await getSignedUrl(this.s3Client, command, { expiresIn: EVIDENCE_LINK_TTL });
    } catch (err) {
      console.warn('Error generating pre-signed URL:', err.message);
      return 'https://via.placeholder.com/640x480.png?text=Signed+URL+Failed';
    }
  }
}
