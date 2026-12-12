import { Test, TestingModule } from '@nestjs/testing';
import { ProctorService } from './proctor.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { DetectFacesCommand, DetectLabelsCommand, RekognitionClient } from '@aws-sdk/client-rekognition';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { ProctorGateway } from './proctor.gateway';
import { getLiveScanResetAt, reserveRekognitionScan } from './rekognition-quota';

const mockSendRekognition = jest.fn();
const mockSendS3 = jest.fn();
const mockProctorGateway = {
  sendViolationLog: jest.fn(),
  sendDisqualification: jest.fn(),
};

jest.mock('./rekognition-quota', () => ({
  ...jest.requireActual('./rekognition-quota'),
  reserveRekognitionScan: jest.fn(),
}));

jest.mock('@aws-sdk/client-rekognition', () => {
  return {
    RekognitionClient: jest.fn().mockImplementation(() => {
      return {
        send: mockSendRekognition,
      };
    }),
    DetectFacesCommand: jest.fn().mockImplementation((args) => args),
    DetectLabelsCommand: jest.fn().mockImplementation((args) => args),
  };
});

jest.mock('@aws-sdk/client-s3', () => {
  return {
    S3Client: jest.fn().mockImplementation(() => {
      return {
        send: mockSendS3,
      };
    }),
    PutObjectCommand: jest.fn().mockImplementation((args) => args),
    GetObjectCommand: jest.fn().mockImplementation((args) => args),
  };
});

jest.mock('@aws-sdk/s3-request-presigner', () => {
  return {
    getSignedUrl: jest.fn().mockResolvedValue('https://signed-url.com/mock-key'),
  };
});

describe('ProctorService', () => {
  let service: ProctorService;
  let prisma: PrismaService;
  let gateway: ProctorGateway;
  let jwtService: JwtService;

  const mockSession = {
    id: 'session-uuid',
    examId: 'exam-uuid',
    candidateId: 'candidate-uuid',
    startedAt: new Date(),
    submittedAt: null,
    isDisqualified: false,
    disqualifyReason: null,
    exam: {
      id: 'exam-uuid',
      title: 'Math Exam',
      educatorId: 'educator-uuid',
    },
  };

  const mockPrismaService = {
    examSession: {
      findUnique: jest.fn(),
    },
    violationLog: {
      create: jest.fn(),
    },
    violationImage: {
      findUnique: jest.fn(),
    },
    rekognitionQuota: {
      findMany: jest.fn(),
    },
  };

  const mockConfigService = {
    get: jest.fn((key: string) => {
      if (key === 'REKOGNITION_ENABLED') return 'true';
      if (key === 'AWS_REGION') return 'us-east-1';
      if (key === 'AWS_ACCESS_KEY_ID') return 'key';
      if (key === 'AWS_SECRET_ACCESS_KEY') return 'secret';
      if (key === 'AWS_S3_BUCKET_NAME') return 'test-bucket';
      return null;
    }),
  };

  beforeEach(async () => {
    jest.mocked(reserveRekognitionScan).mockResolvedValue('reserved');
    mockPrismaService.rekognitionQuota.findMany.mockResolvedValue([]);
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProctorService,
        JwtService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: ProctorGateway, useValue: mockProctorGateway },
      ],
    }).compile();

    service = module.get<ProctorService>(ProctorService);
    prisma = module.get<PrismaService>(PrismaService);
    gateway = module.get<ProctorGateway>(ProctorGateway);
    jwtService = module.get<JwtService>(JwtService);
  });

  afterEach(() => {
    jest.clearAllMocks();
    mockSendRekognition.mockReset();
    mockSendS3.mockReset();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('keeps the existing AWS region, keys, and bucket for Amazon S3', async () => {
    expect(S3Client).toHaveBeenLastCalledWith({
      endpoint: undefined,
      region: 'us-east-1',
      credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
    });

    await service.generatePresignedUrl('existing-evidence.png');

    expect(GetObjectCommand).toHaveBeenLastCalledWith({
      Bucket: 'test-bucket',
      Key: 'existing-evidence.png',
    });
  });

  it('uses R2 for evidence while keeping the AWS configuration for Rekognition', async () => {
    const r2 = new ProctorService(prisma, new ConfigService({
      AWS_REGION: 'ap-south-1',
      AWS_ACCESS_KEY_ID: 'aws-key',
      AWS_SECRET_ACCESS_KEY: 'aws-secret',
      AWS_S3_BUCKET_NAME: 'legacy-bucket',
      S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      S3_BUCKET_NAME: 'r2-bucket',
      S3_ACCESS_KEY_ID: 'r2-key',
      S3_SECRET_ACCESS_KEY: 'r2-secret',
    }), gateway, jwtService);

    expect(RekognitionClient).toHaveBeenLastCalledWith({
      region: 'ap-south-1',
      credentials: { accessKeyId: 'aws-key', secretAccessKey: 'aws-secret' },
      maxAttempts: 1,
    });
    expect(S3Client).toHaveBeenLastCalledWith({
      endpoint: 'https://account.r2.cloudflarestorage.com',
      region: 'auto',
      credentials: { accessKeyId: 'r2-key', secretAccessKey: 'r2-secret' },
    });

    await r2.generatePresignedUrl('existing-evidence.png');

    expect(GetObjectCommand).toHaveBeenLastCalledWith({
      Bucket: 'r2-bucket',
      Key: 'existing-evidence.png',
    });
  });

  it('does not fall back to AWS credentials for a custom storage endpoint', () => {
    const config = new ConfigService({
      AWS_ACCESS_KEY_ID: 'aws-key',
      AWS_SECRET_ACCESS_KEY: 'aws-secret',
      S3_ENDPOINT: 'https://account.r2.cloudflarestorage.com',
      S3_ACCESS_KEY_ID: 'r2-key',
    });

    expect(() => new ProctorService(prisma, config, gateway, jwtService)).toThrow(
      'Configure both S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY',
    );
  });

  it('stores evidence bytes in PostgreSQL and signs a link scoped to that image', async () => {
    const postgres = new ProctorService(prisma, new ConfigService({
      REKOGNITION_ENABLED: 'true',
      EVIDENCE_STORAGE: 'postgres',
      API_PUBLIC_URL: 'https://api.example.test',
      JWT_SECRET: 'test-authentication-secret',
    }), gateway, jwtService);
    const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);
    mockPrismaService.examSession.findUnique.mockResolvedValueOnce(mockSession);
    mockPrismaService.violationLog.create.mockResolvedValueOnce({ id: 'log-uuid' });
    mockSendRekognition
      .mockResolvedValueOnce({ FaceDetails: [] })
      .mockResolvedValueOnce({ Labels: [] });

    const result = await postgres.analyzeFrame('session-uuid', image.toString('base64'), 'candidate-uuid');
    if (result.status !== 'FLAGGED' || !('imageUrl' in result)) throw new Error('Expected an evidence link');

    const url = new URL(result.imageUrl);
    const id = url.pathname.split('/').pop()!;
    const token = url.searchParams.get('token');
    expect(url.origin).toBe('https://api.example.test');
    expect(mockSendS3).not.toHaveBeenCalled();
    expect(mockPrismaService.violationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        imageUrl: `postgres:${id}`,
        evidence: { create: { id, contentType: 'image/jpeg', bytes: new Uint8Array(image) } },
      }),
    });

    mockPrismaService.violationImage.findUnique.mockResolvedValueOnce({
      contentType: 'image/jpeg',
      bytes: image,
    });
    await expect(postgres.getStoredEvidence(id, token)).resolves.toEqual({
      contentType: 'image/jpeg',
      bytes: image,
    });
    await expect(postgres.getStoredEvidence('another-image', token)).rejects.toThrow(NotFoundException);
    await expect(jwtService.verifyAsync(token!, { secret: 'test-authentication-secret' })).rejects.toThrow();
    expect(mockPrismaService.violationImage.findUnique).toHaveBeenCalledTimes(1);
  });

  it('uses no paid calls for implicit demo traffic or when live checks are disabled', async () => {
    const disabled = new ProctorService(prisma, new ConfigService(), gateway, jwtService);
    mockPrismaService.examSession.findUnique.mockResolvedValueOnce(mockSession);

    await expect(service.analyzeDemoFrame('image')).resolves.toEqual({
      mode: 'unavailable',
      status: 'UNAVAILABLE',
      reason: 'opt-in',
      details: { warning: 'Start the live demo before scanning.' },
    });
    await expect(disabled.startDemoTrial()).resolves.toMatchObject({ mode: 'unavailable' });
    await expect(disabled.analyzeFrame('session-uuid', 'image', 'candidate-uuid'))
      .resolves.toMatchObject({ status: 'UNAVAILABLE', reason: 'disabled' });
    expect(reserveRekognitionScan).not.toHaveBeenCalled();
    expect(mockSendRekognition).not.toHaveBeenCalled();
  });

  it('does not accept a forged token and shares the cap between demo and exam scans', async () => {
    const trial = await service.startDemoTrial();
    expect(trial.token).toBeDefined();
    mockPrismaService.examSession.findUnique.mockResolvedValueOnce(mockSession);
    jest.mocked(reserveRekognitionScan).mockResolvedValue('limit');

    await expect(service.analyzeDemoFrame('image', 'invalid-token'))
      .resolves.toMatchObject({ mode: 'unavailable', reason: 'expired' });
    expect(reserveRekognitionScan).not.toHaveBeenCalled();
    await expect(service.analyzeDemoFrame('image', trial.token))
      .resolves.toMatchObject({ mode: 'unavailable', reason: 'limit' });
    await expect(service.analyzeFrame('session-uuid', 'image', 'candidate-uuid'))
      .resolves.toMatchObject({ status: 'UNAVAILABLE', reason: 'limit' });
    expect(mockSendRekognition).not.toHaveBeenCalled();
  });

  it('reports the later reset when the daily and monthly scan limits are both reached', async () => {
    const now = new Date('2026-12-13T09:00:00.000Z');
    mockPrismaService.rekognitionQuota.findMany
      .mockResolvedValueOnce([{ key: 'day:2026-12-13', used: 200 }])
      .mockResolvedValueOnce([{ key: 'day:2026-12-13', used: 200 }, { key: 'month:2026-12', used: 2000 }]);

    await expect(getLiveScanResetAt(prisma, now)).resolves.toBe('2026-12-14T00:00:00.000Z');
    await expect(getLiveScanResetAt(prisma, now)).resolves.toBe('2027-01-01T00:00:00.000Z');
    expect(reserveRekognitionScan).not.toHaveBeenCalled();
    expect(mockSendRekognition).not.toHaveBeenCalled();
  });

  it('allows one extra demo on December 12 and restores the daily cap at midnight IST', async () => {
    mockPrismaService.rekognitionQuota.findMany
      .mockResolvedValueOnce([{ key: 'day:2026-12-12', used: 228 }])
      .mockResolvedValueOnce([{ key: 'day:2026-12-12', used: 230 }])
      .mockResolvedValueOnce([{ key: 'day:2026-12-12', used: 200 }])
      .mockResolvedValueOnce([{ key: 'day:2026-12-13', used: 200 }]);

    const beforeMidnight = new Date('2026-12-12T18:29:59.999Z');
    await expect(getLiveScanResetAt(prisma, beforeMidnight)).resolves.toBeUndefined();
    await expect(getLiveScanResetAt(prisma, beforeMidnight)).resolves.toBe('2026-12-13T00:00:00.000Z');
    await expect(getLiveScanResetAt(prisma, new Date('2026-12-12T18:30:00.000Z')))
      .resolves.toBe('2026-12-13T00:00:00.000Z');
    await expect(getLiveScanResetAt(prisma, new Date('2026-12-13T09:00:00.000Z')))
      .resolves.toBe('2026-12-14T00:00:00.000Z');
  });

  it('reports the reset before issuing a demo token or reserving a scan', async () => {
    const today = new Date().toISOString().slice(0, 10);
    mockPrismaService.rekognitionQuota.findMany.mockResolvedValue([{ key: `day:${today}`, used: 230 }]);
    const sign = jest.spyOn(jwtService, 'signAsync');

    const availability = await service.getDemoAvailability();
    expect(availability).toMatchObject({
      mode: 'unavailable',
      reason: 'limit',
      retryAt: expect.any(String),
    });
    await expect(service.startDemoTrial()).resolves.toMatchObject(availability);
    expect(sign).not.toHaveBeenCalled();
    sign.mockRestore();
    expect(reserveRekognitionScan).not.toHaveBeenCalled();
    expect(mockSendRekognition).not.toHaveBeenCalled();
  });

  it('makes one pair of calls after reserving a live trial scan', async () => {
    const trial = await service.startDemoTrial();
    mockSendRekognition
      .mockResolvedValueOnce({ FaceDetails: [{ Pose: {} }] })
      .mockResolvedValueOnce({ Labels: [] });

    await expect(service.analyzeDemoFrame('image', trial.token))
      .resolves.toMatchObject({ mode: 'live', status: 'OK' });
    expect(reserveRekognitionScan).toHaveBeenCalledWith(prisma, expect.any(String));
    expect(mockSendRekognition).toHaveBeenCalledTimes(2);
  });

  it('reports a failed live trial scan without returning a detection result', async () => {
    const trial = await service.startDemoTrial();
    mockSendRekognition.mockRejectedValue(new Error('Rekognition request failed'));

    await expect(service.analyzeDemoFrame('image', trial.token)).resolves.toEqual({
      mode: 'unavailable',
      status: 'UNAVAILABLE',
      reason: 'error',
      details: { warning: 'Live proctoring is temporarily unavailable.' },
    });
  });

  it('fails closed when the quota database is unavailable', async () => {
    mockPrismaService.examSession.findUnique.mockResolvedValueOnce(mockSession);
    jest.mocked(reserveRekognitionScan).mockRejectedValueOnce(new Error('Connection lost'));
    await expect(service.analyzeFrame('session-uuid', 'image', 'candidate-uuid'))
      .resolves.toMatchObject({ status: 'UNAVAILABLE', reason: 'error' });
    expect(mockSendRekognition).not.toHaveBeenCalled();
  });

  describe('analyzeFrame', () => {
    it('should throw NotFoundException if session is not found', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(null);

      await expect(
        service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if candidate ID does not match session', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);

      await expect(
        service.analyzeFrame('session-uuid', 'base64image', 'wrong-candidate-uuid'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should return INACTIVE if session is already submitted', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue({
        ...mockSession,
        submittedAt: new Date(),
      });

      const result = await service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid');
      expect(result).toEqual({ status: 'INACTIVE', message: 'Session is already finished or disqualified' });
    });

    it('should return INACTIVE if session is disqualified', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue({
        ...mockSession,
        isDisqualified: true,
      });

      const result = await service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid');
      expect(result).toEqual({ status: 'INACTIVE', message: 'Session is already finished or disqualified' });
    });

    it('should return OK if no violations are detected', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);

      mockSendRekognition
        .mockResolvedValueOnce({ FaceDetails: [{ Pose: { Yaw: 0, Pitch: 0 } }] }) // face detection
        .mockResolvedValueOnce({ Labels: [] }); // label detection

      const result = await service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid');
      expect(result).toEqual({ status: 'OK', violations: [] });
    });

    it('should detect violation: Face Not Detected (0 faces)', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);

      mockSendRekognition
        .mockResolvedValueOnce({ FaceDetails: [] }) // 0 faces
        .mockResolvedValueOnce({ Labels: [] });

      mockSendS3.mockResolvedValue({});
      mockPrismaService.violationLog.create.mockResolvedValue({ id: 'log-uuid' });

      const result = await service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid');
      expect(result.status).toBe('FLAGGED');
      expect(result.violations).toContain('Face Not Detected');
      expect(mockPrismaService.violationLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            reason: 'Face Not Detected',
            sessionId: 'session-uuid',
          }),
        }),
      );
    });

    it('should detect violation: Multiple People Detected (>1 faces)', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);

      mockSendRekognition
        .mockResolvedValueOnce({ FaceDetails: [{}, {}] }) // 2 faces
        .mockResolvedValueOnce({ Labels: [] });

      mockSendS3.mockResolvedValue({});
      mockPrismaService.violationLog.create.mockResolvedValue({ id: 'log-uuid' });

      const result = await service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid');
      expect(result.status).toBe('FLAGGED');
      expect(result.violations).toContain('Multiple People Detected');
    });

    it('should detect violation: Candidate looking away (head pose angles)', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);

      mockSendRekognition
        .mockResolvedValueOnce({ FaceDetails: [{ Pose: { Yaw: 20, Pitch: 0 } }] }) // Yaw deviance
        .mockResolvedValueOnce({ Labels: [] });

      mockSendS3.mockResolvedValue({});
      mockPrismaService.violationLog.create.mockResolvedValue({ id: 'log-uuid' });

      const result = await service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid');
      expect(result.status).toBe('FLAGGED');
      expect(result.violations).toContain('Candidate looking away (Left)');
    });

    it('should detect violation: Prohibited Object Detected', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);

      mockSendRekognition
        .mockResolvedValueOnce({ FaceDetails: [{ Pose: { Yaw: 0, Pitch: 0 } }] })
        .mockResolvedValueOnce({
          Labels: [
            { Name: 'Mobile Phone', Confidence: 90 },
            { Name: 'Laptop', Confidence: 95 },
          ],
        });

      mockSendS3.mockResolvedValue({});
      mockPrismaService.violationLog.create.mockResolvedValue({ id: 'log-uuid' });

      const result = await service.analyzeFrame('session-uuid', 'base64image', 'candidate-uuid');
      expect(result.status).toBe('FLAGGED');
      expect(result.violations).toContain('Mobile Phone Detected');
    });
  });

  describe('disqualifySession', () => {
    it('should throw NotFoundException if session is not found', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(null);

      await expect(
        service.disqualifySession('session-uuid', 'cheating', 'educator-uuid'),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw ForbiddenException if educator ID does not match exam owner', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);

      await expect(
        service.disqualifySession('session-uuid', 'cheating', 'wrong-educator-uuid'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should update session and call gateway sendDisqualification', async () => {
      mockPrismaService.examSession.findUnique.mockResolvedValue(mockSession);
      const updatedSession = { ...mockSession, isDisqualified: true, disqualifyReason: 'cheating' };
      
      const mockUpdate = jest.fn().mockResolvedValue(updatedSession);
      mockPrismaService.examSession.update = mockUpdate;

      const result = await service.disqualifySession('session-uuid', 'cheating', 'educator-uuid');
      
      expect(mockUpdate).toHaveBeenCalledWith({
        where: { id: 'session-uuid' },
        data: { isDisqualified: true, disqualifyReason: 'cheating' },
      });
      expect(mockProctorGateway.sendDisqualification).toHaveBeenCalledWith('session-uuid', 'cheating');
      expect(result.isDisqualified).toBe(true);
    });
  });
});
