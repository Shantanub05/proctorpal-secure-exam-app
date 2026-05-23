import { Test, TestingModule } from '@nestjs/testing';
import { SessionsService } from './sessions.service';
import { PrismaService } from '../prisma/prisma.service';
import { ForbiddenException, NotFoundException } from '@nestjs/common';

describe('SessionsService', () => {
  let service: SessionsService;
  let prisma: PrismaService;

  const mockExam = {
    id: 'exam-uuid',
    title: 'Chemistry 101',
    duration: 45,
    educatorId: 'educator-uuid',
  };

  const mockSession = {
    id: 'session-uuid',
    examId: 'exam-uuid',
    candidateId: 'candidate-uuid',
    startedAt: new Date(),
    submittedAt: null,
    isDisqualified: false,
    disqualifyReason: null,
  };

  const mockAnswer = {
    id: 'answer-uuid',
    sessionId: 'session-uuid',
    questionId: 'question-uuid',
    selectedOption: 2,
  };

  const mockPrismaService = {
    exam: {
      findUnique: jest.fn(),
    },
    examSession: {
      findFirst: jest.fn(),
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    answer: {
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SessionsService,
        { provide: PrismaService, useValue: mockPrismaService },
      ],
    }).compile();

    service = module.get<SessionsService>(SessionsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('startSession', () => {
    it('should successfully create a new session if no active session exists', async () => {
      const dto = { examId: 'exam-uuid' };

      jest.spyOn(prisma.exam, 'findUnique').mockResolvedValue(mockExam);
      jest.spyOn(prisma.examSession, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.examSession, 'create').mockResolvedValue(mockSession);

      const result = await service.startSession(dto, 'candidate-uuid');

      expect(prisma.exam.findUnique).toHaveBeenCalledWith({ where: { id: 'exam-uuid' } });
      expect(prisma.examSession.findFirst).toHaveBeenCalled();
      expect(prisma.examSession.create).toHaveBeenCalledWith({
        data: { examId: 'exam-uuid', candidateId: 'candidate-uuid' },
      });
      expect(result.id).toEqual(mockSession.id);
    });

    it('should return active session if candidate already has an active session (resume support)', async () => {
      const dto = { examId: 'exam-uuid' };

      jest.spyOn(prisma.exam, 'findUnique').mockResolvedValue(mockExam);
      jest.spyOn(prisma.examSession, 'findFirst').mockResolvedValue(mockSession);

      const result = await service.startSession(dto, 'candidate-uuid');

      expect(prisma.examSession.findFirst).toHaveBeenCalled();
      expect(prisma.examSession.create).not.toHaveBeenCalled();
      expect(result.id).toEqual(mockSession.id);
    });

    it('should throw NotFoundException if exam does not exist', async () => {
      const dto = { examId: 'missing-exam' };
      jest.spyOn(prisma.exam, 'findUnique').mockResolvedValue(null);

      await expect(service.startSession(dto, 'candidate-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('submitAnswer', () => {
    it('should successfully create a new answer if none exists', async () => {
      const dto = { questionId: 'question-uuid', selectedOption: 2 };

      jest.spyOn(prisma.examSession, 'findUnique').mockResolvedValue(mockSession);
      jest.spyOn(prisma.answer, 'findFirst').mockResolvedValue(null);
      jest.spyOn(prisma.answer, 'create').mockResolvedValue(mockAnswer);

      const result = await service.submitAnswer('session-uuid', dto, 'candidate-uuid');

      expect(prisma.answer.findFirst).toHaveBeenCalled();
      expect(prisma.answer.create).toHaveBeenCalledWith({
        data: {
          sessionId: 'session-uuid',
          questionId: 'question-uuid',
          selectedOption: 2,
        },
      });
      expect(result.selectedOption).toEqual(2);
    });

    it('should successfully update answer if it already exists', async () => {
      const dto = { questionId: 'question-uuid', selectedOption: 1 };

      jest.spyOn(prisma.examSession, 'findUnique').mockResolvedValue(mockSession);
      jest.spyOn(prisma.answer, 'findFirst').mockResolvedValue(mockAnswer);
      jest.spyOn(prisma.answer, 'update').mockResolvedValue({ ...mockAnswer, selectedOption: 1 });

      const result = await service.submitAnswer('session-uuid', dto, 'candidate-uuid');

      expect(prisma.answer.findFirst).toHaveBeenCalled();
      expect(prisma.answer.update).toHaveBeenCalledWith({
        where: { id: mockAnswer.id },
        data: { selectedOption: 1 },
      });
      expect(result.selectedOption).toEqual(1);
    });

    it('should throw ForbiddenException if session does not belong to candidate', async () => {
      const dto = { questionId: 'question-uuid', selectedOption: 2 };
      jest.spyOn(prisma.examSession, 'findUnique').mockResolvedValue(mockSession);

      await expect(
        service.submitAnswer('session-uuid', dto, 'wrong-candidate-uuid'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if session is already submitted', async () => {
      const dto = { questionId: 'question-uuid', selectedOption: 2 };
      jest.spyOn(prisma.examSession, 'findUnique').mockResolvedValue({
        ...mockSession,
        submittedAt: new Date(),
      });

      await expect(
        service.submitAnswer('session-uuid', dto, 'candidate-uuid'),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw ForbiddenException if candidate is disqualified', async () => {
      const dto = { questionId: 'question-uuid', selectedOption: 2 };
      jest.spyOn(prisma.examSession, 'findUnique').mockResolvedValue({
        ...mockSession,
        isDisqualified: true,
      });

      await expect(
        service.submitAnswer('session-uuid', dto, 'candidate-uuid'),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('submitSession', () => {
    it('should mark session as submitted', async () => {
      jest.spyOn(prisma.examSession, 'findUnique').mockResolvedValue(mockSession);
      jest.spyOn(prisma.examSession, 'update').mockResolvedValue({
        ...mockSession,
        submittedAt: new Date(),
      });

      const result = await service.submitSession('session-uuid', 'candidate-uuid');

      expect(prisma.examSession.update).toHaveBeenCalledWith({
        where: { id: 'session-uuid' },
        data: { submittedAt: expect.any(Date) },
      });
      expect(result.submittedAt).toBeDefined();
    });
  });
});
