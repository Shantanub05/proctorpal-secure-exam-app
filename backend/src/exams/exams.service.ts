import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateExamDto } from './dto/exam.dto';
import { ProctorService } from '../proctor/proctor.service';

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly proctorService: ProctorService,
  ) {}

  async createExam(dto: CreateExamDto, educatorId: string) {
    return this.prisma.exam.create({
      data: {
        title: dto.title,
        description: dto.description,
        duration: dto.duration,
        educatorId,
        questions: {
          create: dto.questions.map((q) => ({
            questionText: q.questionText,
            options: q.options,
            correctOption: q.correctOption,
          })),
        },
      },
      include: {
        questions: true,
      },
    });
  }

  async getExams(educatorId: string) {
    return this.prisma.exam.findMany({
      where: { educatorId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: { questions: true },
        },
      },
    });
  }

  async getExamById(examId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: {
        questions: {
          select: {
            id: true,
            questionText: true,
            options: true,
            // Exclude correctOption when candidate retrieves exam questions (to prevent inspection cheating)
          },
        },
      },
    });

    if (!exam) {
      throw new NotFoundException('Exam not found');
    }
    return exam;
  }

  // An educator specific endpoint to get complete details including correct answers
  async getExamDetailsForEducator(examId: string, educatorId: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, educatorId },
      include: { questions: true },
    });

    if (!exam) {
      throw new NotFoundException('Exam not found or you are not authorized to view it');
    }
    return exam;
  }

  async getExamSessions(examId: string, educatorId: string) {
    const exam = await this.prisma.exam.findFirst({
      where: { id: examId, educatorId },
    });

    if (!exam) {
      throw new NotFoundException('Exam not found or you are not authorized to view its sessions');
    }

    const sessions = await this.prisma.examSession.findMany({
      where: { examId },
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

    // Resolve pre-signed S3 URLs for all violation logs in parallel
    return Promise.all(
      sessions.map(async (session) => {
        const violationLogsWithPresigned = await Promise.all(
          session.violationLogs.map(async (log) => {
            const presignedUrl = await this.proctorService.generatePresignedUrl(log.imageUrl);
            return {
              ...log,
              imageUrl: presignedUrl,
            };
          }),
        );
        return {
          ...session,
          violationLogs: violationLogsWithPresigned,
        };
      }),
    );
  }
}
