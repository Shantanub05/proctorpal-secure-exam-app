import { Controller, Get, Post, Body } from '@nestjs/common';
import { AppService } from './app.service';
import { MailService } from './mail/mail.service';

@Controller()
export class AppController {
  constructor(
    private readonly appService: AppService,
    private readonly mailService: MailService,
  ) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Post('test-email')
  async testEmail(
    @Body() body: {
      to: string;
      emailType: 'welcome' | 'invite' | 'report';
      context?: any;
    },
  ) {
    const { to, emailType, context = {} } = body;

    if (!to || !emailType) {
      return { success: false, error: 'Parameters "to" and "emailType" are required' };
    }

    let result;
    switch (emailType) {
      case 'welcome':
        result = await this.mailService.sendWelcome(to, context.fullName || 'Test User');
        break;
      case 'invite':
        result = await this.mailService.sendExamInvite({
          to,
          candidateName: context.candidateName || 'Candidate Jane',
          examTitle: context.examTitle || 'Final Algorithms Examination',
          examLink: context.examLink || 'http://localhost:3000/candidate/exam/setup?examId=algo-101',
          duration: context.duration || 90,
          invitedBy: context.invitedBy || 'Professor Charles',
        });
        break;
      case 'report':
        result = await this.mailService.sendSessionReport({
          to,
          educatorName: context.educatorName || 'Educator Smith',
          candidateName: context.candidateName || 'Candidate John',
          candidateEmail: context.candidateEmail || 'john.candidate@ritindia.edu',
          examTitle: context.examTitle || 'Final Algorithms Examination',
          integrityScore: typeof context.integrityScore === 'number' ? context.integrityScore : 88,
          totalScans: context.totalScans || 20,
          violationsList: context.violationsList || [
            { time: '14:23:10', type: 'LOOKING_AWAY', description: 'Candidate looked away from the monitor' },
            { time: '14:31:05', type: 'PHONE_DETECTED', description: 'Mobile Phone Detected' },
          ],
        });
        break;
      default:
        return { success: false, error: `Invalid emailType: "${emailType}". Valid types are "welcome", "invite", "report"` };
    }

    return {
      success: true,
      message: 'Email operation processed successfully',
      ...result,
    };
  }
}
