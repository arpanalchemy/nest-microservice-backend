import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { PasswordResetLinkDto } from '../password-reset/password-reset.dto';
import * as ejs from 'ejs';

interface InvitationEmailData {
  to: string;
  invitationLink: string;
  userName: string;
  role?: string; // Keep if needed elsewhere
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private sesClient: SESClient | null = null;
  private s3Client: S3Client | null = null;
  private awsEnabled = false;

  constructor() {
    const hasAwsConfig =
      process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      process.env.AWS_REGION;

    if (hasAwsConfig) {
      const awsConfig = {
        region: process.env.AWS_REGION!,
        credentials: {
          accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
          secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
        },
      };

      // Initialize SES
      this.sesClient = new SESClient(awsConfig);

      // Initialize S3
      this.s3Client = new S3Client(awsConfig);
      this.awsEnabled = true;
      this.logger.log('AWS SES and S3 clients initialized');
    } else {
      const isDevelopment =
        process.env.NODE_ENV === 'development' ||
        process.env.NODE_ENV === 'local';
      if (isDevelopment) {
        this.logger.warn(
          'AWS configuration is missing - Email service will be disabled',
        );
        this.logger.warn(
          'Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_REGION to enable email functionality',
        );
      } else {
        this.logger.warn(
          'AWS configuration is missing - Email service is disabled',
        );
        this.logger.warn(
          'Email functionality will not work until AWS credentials are configured',
        );
      }
    }
  }

  async sendInvitationEmail(data: InvitationEmailData): Promise<void> {
    if (!this.awsEnabled || !this.sesClient || !this.s3Client) {
      const isDevelopment =
        process.env.NODE_ENV === 'development' ||
        process.env.NODE_ENV === 'local';
      if (isDevelopment) {
        this.logger.warn(
          'Email service is disabled - skipping invitation email (development mode)',
          { to: data.to },
        );
        return;
      }
      throw new BadRequestException(
        'Email service is not configured. Please configure AWS credentials.',
      );
    }

    this.logger.log('Sending invitation email', { to: data.to });
    const { to, invitationLink, userName } = data;

    const sourceEmail = process.env.EMAIL_FROM;
    if (!sourceEmail) {
      throw new BadRequestException(
        'EMAIL_FROM environment variable is not set',
      );
    }

    try {
      // Fetch the EJS template from S3
      const getObjectCommand = new GetObjectCommand({
        Bucket: 'ashva-bucket',
        Key: 'SSPM Email Templates/AccountActivationEmail.ejs',
      });

      const s3Response = await this.s3Client.send(getObjectCommand);
      const templateSource = (await s3Response.Body?.transformToString()) || '';

      // Only pass dynamic data - userName and invitationLink
      const templateData = {
        userName,
        invitationLink,
      };

      // Render the template with EJS
      const htmlContent = ejs.render(templateSource, templateData);

      this.logger.debug('Rendered email template');

      const sendEmailCommand = new SendEmailCommand({
        Source: sourceEmail,
        Destination: {
          ToAddresses: [to],
        },
        Message: {
          Subject: {
            Data: 'You have been invited to join Ashva',
            Charset: 'UTF-8',
          },
          Body: {
            Html: {
              Data: htmlContent,
              Charset: 'UTF-8',
            },
            // Optional: Add plain text version
            Text: {
              Data: `Dear ${userName},\n\nYou have been invited to join Ashva.\n\nClick this link to activate your account: ${invitationLink}\n\nThis link expires in 24 hours.\n\nBest regards,\nAshva Team`,
              Charset: 'UTF-8',
            },
          },
        },
      });

      const result = await this.sesClient.send(sendEmailCommand);
      this.logger.log('Invitation email sent successfully', {
        messageId: result.MessageId,
      });
    } catch (error) {
      this.logger.error('Error sending invitation email', error);
      throw new BadRequestException(
        'Failed to send invitation email. Please try again later.',
      );
    }
  }

  async sendPasswordResetEmail(data: PasswordResetLinkDto): Promise<void> {
    if (!this.awsEnabled || !this.sesClient || !this.s3Client) {
      const isDevelopment =
        process.env.NODE_ENV === 'development' ||
        process.env.NODE_ENV === 'local';
      if (isDevelopment) {
        this.logger.warn(
          'Email service is disabled - skipping password reset email (development mode)',
          { email: data.email },
        );
        return;
      }
      throw new BadRequestException(
        'Email service is not configured. Please configure AWS credentials.',
      );
    }

    this.logger.log('Sending password reset email', { email: data.email });
    const { email, passwordResetLink, userName } = data;

    const sourceEmail = process.env.EMAIL_FROM;
    if (!sourceEmail) {
      throw new BadRequestException(
        'EMAIL_FROM environment variable is not set',
      );
    }

    try {
      // Fetch the EJS template from S3
      const getObjectCommand = new GetObjectCommand({
        Bucket: 'ashva-bucket',
        Key: 'SSPM Email Templates/ResetPasswordEmail.ejs',
      });

      const s3Response = await this.s3Client.send(getObjectCommand);
      const templateSource = (await s3Response.Body?.transformToString()) || '';

      // Only pass dynamic data - userName and passwordResetLink
      const templateData = {
        userName,
        passwordResetLink,
      };

      // Render the template with EJS
      const htmlContent = ejs.render(templateSource, templateData);

      this.logger.debug('Rendered password reset email template');

      const sendEmailCommand = new SendEmailCommand({
        Source: sourceEmail,
        Destination: {
          ToAddresses: [email],
        },
        Message: {
          Subject: {
            Data: 'Reset Your Password - Ashva',
            Charset: 'UTF-8',
          },
          Body: {
            Html: {
              Data: htmlContent,
              Charset: 'UTF-8',
            },
            // Optional: Add plain text version
            Text: {
              Data: `Dear ${userName},\n\nWe received a request to reset your password.\n\nClick this link to reset your password: ${passwordResetLink}\n\nThis link expires in 1 hour.\n\nIf you didn't request this, please review your account activity and update your password immediately for security.\n\nBest regards,\nAshva Team`,
              Charset: 'UTF-8',
            },
          },
        },
      });

      const result = await this.sesClient.send(sendEmailCommand);
      this.logger.log('Password reset email sent successfully', {
        messageId: result.MessageId,
      });
    } catch (error) {
      this.logger.error('Error sending password reset email', error);
      throw new BadRequestException(
        'Failed to send password reset email. Please try again later.',
      );
    }
  }
}
