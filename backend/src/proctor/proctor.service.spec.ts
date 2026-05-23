import { Test, TestingModule } from '@nestjs/testing';
import { ProctorService } from './proctor.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { DetectFacesCommand, DetectLabelsCommand } from '@aws-sdk/client-rekognition';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import { ProctorGateway } from './proctor.gateway';

const mockSendRekognition = jest.fn();
const mockSendS3 = jest.fn();
const mockProctorGateway = {
  sendViolationLog: jest.fn(),
  sendDisqualification: jest.fn(),
};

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
  };

  const mockConfigService = {
    get: jest.fn((key: string) => {
      if (key === 'AWS_REGION') return 'us-east-1';
      if (key === 'AWS_ACCESS_KEY_ID') return 'key';
      if (key === 'AWS_SECRET_ACCESS_KEY') return 'secret';
      if (key === 'AWS_S3_BUCKET_NAME') return 'test-bucket';
      return null;
    }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProctorService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: ProctorGateway, useValue: mockProctorGateway },
      ],
    }).compile();

    service = module.get<ProctorService>(ProctorService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
    mockSendRekognition.mockReset();
    mockSendS3.mockReset();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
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
