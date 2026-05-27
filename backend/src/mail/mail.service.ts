import { Injectable, Logger } from '@nestjs/common';
import { MailerService } from '@nestjs-modules/mailer';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import * as handlebars from 'handlebars';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(
    private readonly mailerService: MailerService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Helper to perform local Handlebars template compilation for Dry-run / Developer Logging.
   */
  private renderLocalTemplate(templateName: string, context: any): string {
    try {
      const templatePath = path.join(__dirname, 'templates', `${templateName}.hbs`);
      if (!fs.existsSync(templatePath)) {
        // Fallback to src directory if running under ts-node without compiler assets copied yet
        const srcTemplatePath = path.join(__dirname, '..', 'src', 'mail', 'templates', `${templateName}.hbs`);
        if (fs.existsSync(srcTemplatePath)) {
          const source = fs.readFileSync(srcTemplatePath, 'utf8');
          return handlebars.compile(source)(context);
        }
        return `[Template Content Fallback] Rendered template: ${templateName} with context ${JSON.stringify(context)}`;
      }
      const source = fs.readFileSync(templatePath, 'utf8');
      const template = handlebars.compile(source);
      return template(context);
    } catch (err) {
      this.logger.error(`Failed to compile template locally: ${templateName}`, err);
      return `Failed to compile template ${templateName}`;
    }
  }

  /**
   * Core send handler. Checks for AWS SES credentials and falls back to console logging if empty.
   */
  private async sendMail(options: {
    to: string;
    subject: string;
    template: string;
    context: any;
  }): Promise<{ success: boolean; messageId?: string; dryRun?: boolean; error?: string }> {
    const fromEmail = this.configService.get<string>('AWS_SES_FROM_EMAIL') || 'noreply@proctorpal.io';

    // Check if credentials exist or if we are executing on AWS Lambda (implicit role credentials)
    const accessKeyId = this.configService.get<string>('AWS_SES_ACCESS_KEY_ID');
    const secretAccessKey = this.configService.get<string>('AWS_SES_SECRET_ACCESS_KEY');
    const isAwsExecution = !!this.configService.get<string>('AWS_EXECUTION_ENV');

    const hasCredentials = (accessKeyId && secretAccessKey) || isAwsExecution;

    if (!hasCredentials) {
      const htmlOutput = this.renderLocalTemplate(options.template, options.context);

      this.logger.log('========================================================================');
      this.logger.log(`[MailService DRY-RUN] Rendered HBS Email for ${options.to}`);
      this.logger.log(`Subject: ${options.subject}`);
      this.logger.log(`From: ${fromEmail}`);
      this.logger.log('------------------------- RENDERED HTML BODY -------------------------');
      this.logger.log(htmlOutput);
      this.logger.log('========================================================================');

      return { success: true, dryRun: true };
    }

    try {
      const response = await this.mailerService.sendMail({
        to: options.to,
        subject: options.subject,
        template: options.template,
        context: options.context,
      });

      this.logger.log(`Email successfully dispatched via AWS SES to ${options.to}`);
      return { success: true, messageId: response.messageId };
    } catch (error) {
      this.logger.error(`Failed to dispatch email via AWS SES to ${options.to}:`, error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Dispatch a welcome email to a newly registered ProctorPal user.
   */
  async sendWelcome(to: string, fullName: string) {
    const loginLink = this.configService.get<string>('APP_URL') || 'http://localhost:3000/login';
    return this.sendMail({
      to,
      subject: 'Welcome to ProctorPal! 🎉',
      template: 'welcome',
      context: {
        fullName,
        loginLink,
      },
    });
  }

  /**
   * Dispatch a proctored exam invitation to a candidate.
   */
  async sendExamInvite(options: {
    to: string;
    candidateName: string;
    examTitle: string;
    examLink: string;
    duration: number;
    invitedBy?: string;
  }) {
    return this.sendMail({
      to: options.to,
      subject: `Exam Invitation: ${options.examTitle} on ProctorPal`,
      template: 'exam-invite',
      context: {
        candidateName: options.candidateName,
        examTitle: options.examTitle,
        examLink: options.examLink,
        duration: options.duration,
        invitedBy: options.invitedBy || 'your educator',
      },
    });
  }

  /**
   * Dispatch a proctoring compliance integrity scorecard to an educator.
   */
  async sendSessionReport(options: {
    to: string;
    educatorName?: string;
    candidateName: string;
    candidateEmail: string;
    examTitle: string;
    integrityScore: number;
    totalScans: number;
    violationsList?: Array<{ time: string; type: string; description: string }>;
  }) {
    const violationsList = options.violationsList || [];
    const violationsCount = violationsList.length;
    const isCritical = options.integrityScore < 70;
    const isWarning = options.integrityScore >= 70 && options.integrityScore < 85;
    const appUrl = this.configService.get<string>('APP_URL') || 'http://localhost:3000';
    const reportLink = `${appUrl}/educator/exams`;

    return this.sendMail({
      to: options.to,
      subject: `[ProctorPal Report] Integrity Scorecard - ${options.candidateName} (${options.integrityScore}%)`,
      template: 'session-report',
      context: {
        educatorName: options.educatorName || 'Educator',
        candidateName: options.candidateName,
        candidateEmail: options.candidateEmail,
        examTitle: options.examTitle,
        integrityScore: options.integrityScore,
        totalScans: options.totalScans,
        violationsCount,
        violationsList,
        isCritical,
        isWarning,
        reportLink,
      },
    });
  }
}
