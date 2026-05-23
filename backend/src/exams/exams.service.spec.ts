import { Test, TestingModule } from '@nestjs/testing';
import { ExamsService } from './exams.service';
import { PrismaService } from '../prisma/prisma.service';
import { NotFoundException } from '@nestjs/common';
import { ProctorService } from '../proctor/proctor.service';

describe('ExamsService', () => {
  let service: ExamsService;
  let prisma: PrismaService;

  const mockExam = {
    id: 'exam-uuid',
    title: 'Advanced Mathematics',
    description: 'Calculus and Linear Algebra midterm',
    duration: 60,
    educatorId: 'educator-uuid',
    createdAt: new Date(),
    updatedAt: new Date(),
    questions: [
      {
        id: 'question-uuid-1',
        examId: 'exam-uuid',
        questionText: 'What is 2 + 2?',
        options: ['3', '4', '5'],
        correctOption: 1,
      },
    ],
  };

  const mockPrismaService = {
    exam: {
      create: jest.fn(),
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    examSession: {
      findMany: jest.fn(),
    },
  };
  const mockProctorService = {
    generatePresignedUrl: jest.fn().mockImplementation((key) => Promise.resolve('https://signed-url.com/' + key)),
  };
  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ExamsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: ProctorService, useValue: mockProctorService },
      ],
    }).compile();

    service = module.get<ExamsService>(ExamsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('createExam', () => {
    it('should successfully create an exam with nested questions', async () => {
      const dto = {
        title: 'Advanced Mathematics',
        description: 'Calculus and Linear Algebra midterm',
        duration: 60,
        questions: [
          {
            questionText: 'What is 2 + 2?',
            options: ['3', '4', '5'],
            correctOption: 1,
          },
        ],
      };

      jest.spyOn(prisma.exam, 'create').mockResolvedValue(mockExam);

      const result = await service.createExam(dto, 'educator-uuid');

      expect(prisma.exam.create).toHaveBeenCalledWith({
        data: {
          title: dto.title,
          description: dto.description,
          duration: dto.duration,
          educatorId: 'educator-uuid',
          questions: {
            create: [
              {
                questionText: 'What is 2 + 2?',
                options: ['3', '4', '5'],
                correctOption: 1,
              },
            ],
          },
        },
        include: {
          questions: true,
        },
      });
      expect(result.id).toEqual(mockExam.id);
    });
  });

  describe('getExams', () => {
    it('should list all exams for an educator', async () => {
      jest.spyOn(prisma.exam, 'findMany').mockResolvedValue([mockExam]);

      const result = await service.getExams('educator-uuid');

      expect(prisma.exam.findMany).toHaveBeenCalledWith({
        where: { educatorId: 'educator-uuid' },
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: { questions: true },
          },
        },
      });
      expect(result).toHaveLength(1);
      expect(result[0].title).toEqual(mockExam.title);
    });
  });

  describe('getExamById', () => {
    it('should return exam details with questions for candidates (correctOption hidden)', async () => {
      const mockCandidateExam = {
        ...mockExam,
        questions: mockExam.questions.map(({ correctOption, ...q }) => q),
      };

      jest.spyOn(prisma.exam, 'findUnique').mockResolvedValue(mockCandidateExam);

      const result = await service.getExamById('exam-uuid');

      expect(prisma.exam.findUnique).toHaveBeenCalledWith({
        where: { id: 'exam-uuid' },
        include: {
          questions: {
            select: {
              id: true,
              questionText: true,
              options: true,
            },
          },
        },
      });
      expect(result.questions[0]).not.toHaveProperty('correctOption');
      expect(result.id).toEqual(mockExam.id);
    });

    it('should throw NotFoundException if exam does not exist', async () => {
      jest.spyOn(prisma.exam, 'findUnique').mockResolvedValue(null);

      await expect(service.getExamById('missing-uuid')).rejects.toThrow(NotFoundException);
    });
  });

  describe('getExamDetailsForEducator', () => {
    it('should return complete exam details with correct options for the creator educator', async () => {
      jest.spyOn(prisma.exam, 'findFirst').mockResolvedValue(mockExam);

      const result = await service.getExamDetailsForEducator('exam-uuid', 'educator-uuid');

      expect(prisma.exam.findFirst).toHaveBeenCalledWith({
        where: { id: 'exam-uuid', educatorId: 'educator-uuid' },
        include: { questions: true },
      });
      expect(result.questions[0]).toHaveProperty('correctOption');
      expect(result.questions[0].correctOption).toEqual(1);
    });

    it('should throw NotFoundException if exam is not found or not owned by educator', async () => {
      jest.spyOn(prisma.exam, 'findFirst').mockResolvedValue(null);

      await expect(
        service.getExamDetailsForEducator('exam-uuid', 'wrong-educator-uuid'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('getExamSessions', () => {
    it('should list all sessions and violation logs for an exam owned by the educator', async () => {
      const mockSession = {
        id: 'session-uuid',
        examId: 'exam-uuid',
        candidateId: 'candidate-uuid',
        candidate: { id: 'cand-1', fullName: 'John Doe', email: 'john@example.com' },
        violationLogs: [{ id: 'log-uuid', reason: 'Mobile Phone Detected' }],
      };

      jest.spyOn(prisma.exam, 'findFirst').mockResolvedValue(mockExam);
      const spySessionsFindMany = jest.spyOn(prisma.examSession, 'findMany').mockResolvedValue([mockSession] as any);

      const result = await service.getExamSessions('exam-uuid', 'educator-uuid');

      expect(prisma.exam.findFirst).toHaveBeenCalledWith({
        where: { id: 'exam-uuid', educatorId: 'educator-uuid' },
      });
      expect(spySessionsFindMany).toHaveBeenCalledWith({
        where: { examId: 'exam-uuid' },
        include: {
          candidate: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
          violationLogs: {
            orderBy: {
              timestamp: 'desc',
            },
          },
        },
        orderBy: {
          startedAt: 'desc',
        },
      });
      expect(result).toHaveLength(1);
      expect(result[0].id).toEqual('session-uuid');
    });

    it('should throw NotFoundException if exam is not owned by the educator', async () => {
      jest.spyOn(prisma.exam, 'findFirst').mockResolvedValue(null);

      await expect(
        service.getExamSessions('exam-uuid', 'wrong-educator-uuid'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
