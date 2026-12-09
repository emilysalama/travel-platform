import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

export interface SendMailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export interface SendMailResult {
  sent: boolean;
  skipped?: boolean;
  messageId?: string;
  previewUrl?: string | false;
  error?: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly fromAddress: string;
  private readonly frontendUrl: string;

  constructor(@Optional() private readonly config?: ConfigService) {
    const host = this.getConfig('SMTP_HOST')?.trim();
    const portRaw = this.getConfig('SMTP_PORT');
    const port = portRaw ? Number(portRaw) : 587;
    const secure = this.getConfig('SMTP_SECURE')?.trim().toLowerCase() === 'true';
    const user = this.getConfig('SMTP_USER')?.trim();
    const pass = this.getConfig('SMTP_PASS');

    this.fromAddress =
      this.getConfig('SMTP_FROM')?.trim() ||
      'Travel Platform <no-reply@travel-platform.local>';
    this.frontendUrl = (
      this.getConfig('FRONTEND_URL')?.trim() || 'http://localhost:3001'
    ).replace(/\/+$/, '');

    if (!host) {
      this.transporter = null;
      return;
    }

    this.transporter = nodemailer.createTransport({
      host,
      port: Number.isFinite(port) && port > 0 ? port : 587,
      secure,
      ...(user ? { auth: { user, pass: pass ?? '' } } : {}),
    });
  }

  private getConfig(key: string): string | undefined {
    return this.config?.get<string>(key) ?? process.env[key];
  }

  isEnabled(): boolean {
    return this.transporter !== null;
  }

  getFrontendUrl(): string {
    return this.frontendUrl;
  }

  async sendMail(options: SendMailOptions): Promise<SendMailResult> {
    if (!this.transporter) {
      return { sent: false, skipped: true };
    }

    try {
      const info = await this.transporter.sendMail({
        from: this.fromAddress,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      });

      const previewUrl = nodemailer.getTestMessageUrl(info);
      if (previewUrl) {
        this.logger.log(`Email sent to ${options.to} — Ethereal preview: ${previewUrl}`);
      }

      return {
        sent: true,
        messageId: info.messageId,
        previewUrl,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to send email "${options.subject}" to ${options.to}: ${message}`);
      return { sent: false, error: message };
    }
  }

  sendMailFireAndForget(options: SendMailOptions): void {
    if (!this.transporter) return;
    try {
      void this.sendMail(options).catch((error) => {
        const message = error instanceof Error ? error.message : String(error);
        this.logger.warn(`Unhandled mail error for ${options.to}: ${message}`);
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Failed to schedule email for ${options.to}: ${message}`);
    }
  }

  sendNotificationEmail(params: {
    to: string;
    recipientName?: string;
    title: string;
    message: string;
  }): void {
    const greeting = params.recipientName ? `Hi ${params.recipientName},` : 'Hello,';
    const text = `${greeting}\n\n${params.message}\n\nView your notifications: ${this.frontendUrl}/notifications`;
    const html = `<p>${escapeHtml(greeting)}</p><p>${escapeHtml(params.message)}</p><p><a href="${escapeHtml(this.frontendUrl)}/notifications">View notifications</a></p>`;

    this.sendMailFireAndForget({
      to: params.to,
      subject: `[Travel Platform] ${params.title}`,
      text,
      html,
    });
  }

  sendModeratorInvitationEmail(params: {
    to: string;
    name: string;
    providerType: string;
    temporaryPassword: string;
  }): void {
    const loginUrl = `${this.frontendUrl}/login`;
    const providerLabel = params.providerType.toLowerCase();
    const text = [
      `Hi ${params.name},`,
      '',
      `You have been invited as a ${providerLabel} moderator on Travel Platform.`,
      '',
      `Email: ${params.to}`,
      `Temporary password: ${params.temporaryPassword}`,
      '',
      `Sign in at ${loginUrl}. You will be asked to change your password on first login.`,
    ].join('\n');

    const html = [
      `<p>Hi ${escapeHtml(params.name)},</p>`,
      `<p>You have been invited as a <strong>${escapeHtml(providerLabel)} moderator</strong> on Travel Platform.</p>`,
      `<p><strong>Email:</strong> ${escapeHtml(params.to)}<br/><strong>Temporary password:</strong> <code>${escapeHtml(params.temporaryPassword)}</code></p>`,
      `<p><a href="${escapeHtml(loginUrl)}">Sign in to Travel Platform</a>. You will be asked to change your password on first login.</p>`,
    ].join('');

    this.sendMailFireAndForget({
      to: params.to,
      subject: '[Travel Platform] Moderator Account Invitation',
      text,
      html,
    });
  }

  sendVerificationEmail(params: {
    to: string;
    name?: string;
    verifyUrl: string;
  }): void {
    const greeting = params.name ? `Hi ${params.name},` : 'Hello,';
    const text = [
      greeting,
      '',
      'Please verify your email address to complete your Travel Platform registration and enable bookings:',
      params.verifyUrl,
      '',
      'This link expires in 24 hours.',
    ].join('\n');

    const html = [
      `<p>${escapeHtml(greeting)}</p>`,
      '<p>Please verify your email address to complete your Travel Platform registration and enable bookings:</p>',
      `<p><a href="${escapeHtml(params.verifyUrl)}">Verify email address</a></p>`,
      '<p>This link expires in 24 hours.</p>',
    ].join('');

    this.sendMailFireAndForget({
      to: params.to,
      subject: '[Travel Platform] Verify your email address',
      text,
      html,
    });
  }

  sendPasswordResetEmail(params: {
    to: string;
    name?: string;
    resetUrl: string;
  }): void {
    const greeting = params.name ? `Hi ${params.name},` : 'Hello,';
    const text = [
      greeting,
      '',
      'We received a request to reset your Travel Platform password. Open the link below to choose a new password:',
      params.resetUrl,
      '',
      'If you did not request this, you can safely ignore this email.',
    ].join('\n');

    const html = [
      `<p>${escapeHtml(greeting)}</p>`,
      '<p>We received a request to reset your Travel Platform password. Click below to choose a new password:</p>',
      `<p><a href="${escapeHtml(params.resetUrl)}">Reset password</a></p>`,
      '<p>If you did not request this, you can safely ignore this email.</p>',
    ].join('');

    this.sendMailFireAndForget({
      to: params.to,
      subject: '[Travel Platform] Reset your password',
      text,
      html,
    });
  }
}
