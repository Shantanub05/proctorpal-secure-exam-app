import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StartSessionDto, SubmitAnswerDto } from './dto/session.dto';

@Injectable()
export class SessionsService {
  constructor(private readonly prisma: PrismaService) {}

  async startSession(dto: StartSessionDto, candidateId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: dto.examId },
    });

    if (!exam) {
      throw new NotFoundException('Exam not found');
    }

    // Check if the candidate has an existing active session (resume support)
    const activeSession = await this.prisma.examSession.findFirst({
      where: {
        examId: dto.examId,
        candidateId,
        submittedAt: null,
        isDisqualified: false,
      },
    });

    if (activeSession) {
      return activeSession;
    }

    // Create a new session
    return this.prisma.examSession.create({
      data: {
        examId: dto.examId,
        candidateId,
      },
    });
  }

  async submitAnswer(sessionId: string, dto: SubmitAnswerDto, candidateId: string) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new NotFoundException('Exam session not found');
    }

    if (session.candidateId !== candidateId) {
      throw new ForbiddenException('You do not own this exam session');
    }

    if (session.submittedAt) {
      throw new ForbiddenException('Exam has already been submitted');
    }

    if (session.isDisqualified) {
      throw new ForbiddenException('You have been disqualified from this exam');
    }

    // Upsert answer: Find if an answer already exists for this question in the session
    const existingAnswer = await this.prisma.answer.findFirst({
      where: { sessionId, questionId: dto.questionId },
    });

    if (existingAnswer) {
      return this.prisma.answer.update({
        where: { id: existingAnswer.id },
        data: { selectedOption: dto.selectedOption },
      });
    } else {
      return this.prisma.answer.create({
        data: {
          sessionId,
          questionId: dto.questionId,
          selectedOption: dto.selectedOption,
        },
      });
    }
  }

  async submitSession(sessionId: string, candidateId: string) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
    });

    if (!session) {
      throw new NotFoundException('Exam session not found');
    }

    if (session.candidateId !== candidateId) {
      throw new ForbiddenException('You do not own this exam session');
    }

    if (session.submittedAt) {
      return session; // Already submitted
    }

    return this.prisma.examSession.update({
      where: { id: sessionId },
      data: { submittedAt: new Date() },
    });
  }

  async getSessionStatus(sessionId: string, candidateId: string) {
    const session = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        exam: {
          select: {
            title: true,
            duration: true,
          },
        },
        answers: {
          select: {
            questionId: true,
            selectedOption: true,
          },
        },
      },
    });

    if (!session) {
      throw new NotFoundException('Exam session not found');
    }

    if (session.candidateId !== candidateId) {
      throw new ForbiddenException('You do not own this exam session');
    }

    return session;
  }
}
