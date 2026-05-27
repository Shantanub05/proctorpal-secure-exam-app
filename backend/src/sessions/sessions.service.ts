import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { StartSessionDto, SubmitAnswerDto } from './dto/session.dto';
import { MailService } from '../mail/mail.service';

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
  ) {}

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

    const updatedSession = await this.prisma.examSession.update({
      where: { id: sessionId },
      data: { submittedAt: new Date() },
    });

    // Asynchronously retrieve relations and trigger compliance report email to the educator
    this.sendSessionReportEmailAsync(sessionId)
      .catch((err) => console.error(`[SessionsService] Failed to dispatch session scorecard report:`, err));

    return updatedSession;
  }

  private async sendSessionReportEmailAsync(sessionId: string) {
    const fullSession = await this.prisma.examSession.findUnique({
      where: { id: sessionId },
      include: {
        candidate: {
          select: {
            fullName: true,
            email: true,
          },
        },
        exam: {
          include: {
            educator: {
              select: {
                fullName: true,
                email: true,
              },
            },
          },
        },
        violationLogs: {
          orderBy: {
            timestamp: 'desc',
          },
        },
      },
    });

    if (!fullSession || !fullSession.exam.educator.email) {
      return;
    }

    // Calculate integrity score: base of 100%, deduct 15% per violation log down to a floor of 0%
    const integrityScore = Math.max(0, 100 - fullSession.violationLogs.length * 15);

    const violationsList = fullSession.violationLogs.map((log) => ({
      time: new Date(log.timestamp).toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      type: log.reason,
      description: log.reason,
    }));

    await this.mailService.sendSessionReport({
      to: fullSession.exam.educator.email,
      educatorName: fullSession.exam.educator.fullName,
      candidateName: fullSession.candidate.fullName,
      candidateEmail: fullSession.candidate.email,
      examTitle: fullSession.exam.title,
      integrityScore,
      totalScans: fullSession.violationLogs.length + 15, // Total scans estimate (active session calls)
      violationsList,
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
