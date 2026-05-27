import { Module } from '@nestjs/common';
import { MailerModule } from '@nestjs-modules/mailer';
import { HandlebarsAdapter } from '@nestjs-modules/mailer/adapters/handlebars.adapter';
import { MailService } from './mail.service';
import { join } from 'path';
import { ConfigService } from '@nestjs/config';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

@Module({
  imports: [
    MailerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const sesRegion = config.get<string>('AWS_SES_REGION') || config.get<string>('REGION') || 'us-east-1';
        const fromEmail = config.get<string>('AWS_SES_FROM_EMAIL') || 'noreply@proctorpal.io';

        // Check if manual AWS credentials are provided
        const credentials: any = {};
        const accessKeyId = config.get<string>('AWS_SES_ACCESS_KEY_ID');
        const secretAccessKey = config.get<string>('AWS_SES_SECRET_ACCESS_KEY');

        if (accessKeyId && secretAccessKey) {
          credentials.accessKeyId = accessKeyId;
          credentials.secretAccessKey = secretAccessKey;
        }

        // Initialize AWS SES v2 Client
        const sesClient = new SESv2Client({
          region: sesRegion,
          ...(Object.keys(credentials).length > 0 ? { credentials } : {}),
        });

        return {
          transport: {
            SES: {
              sesClient,
              SendEmailCommand,
            },
          },
          defaults: {
            from: `"ProctorPal" <${fromEmail}>`,
          },
          template: {
            dir: join(__dirname, 'templates'),
            adapter: new HandlebarsAdapter(),
            options: {
              strict: true,
            },
          },
        };
      },
    }),
  ],
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
