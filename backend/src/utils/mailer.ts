import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { env } from '../config/env';
import type { ApiError } from '../middleware/errorHandler';

let transporterPromise: Promise<Transporter> | null = null;

const createTransporter = async (): Promise<Transporter> => {
  if (env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.smtpPort) {
    return nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS
      }
    });
  }

  if (env.NODE_ENV === 'production') {
    throw new Error('Production SMTP configuration is required');
  }
  const account = await nodemailer.createTestAccount();
  return nodemailer.createTransport({
    host: account.smtp.host,
    port: account.smtp.port,
    secure: account.smtp.secure,
    auth: {
      user: account.user,
      pass: account.pass
    }
  });
};

const getTransporter = (): Promise<Transporter> => {
  if (!transporterPromise) {
    transporterPromise = createTransporter();
  }

  return transporterPromise;
};

interface SendMailInput {
  to?: string;
  subject: string;
  html: string;
  text?: string;
  attachments?: Array<{ filename: string; content: Buffer; contentType?: string }>;
}

export const sendMail = async ({ to, subject, html, text, attachments }: SendMailInput): Promise<void> => {
  try {
    if (env.BREVO_API_KEY?.trim()) {
      const recipients = (to || '').split(',').map((email) => email.trim()).filter(Boolean);
      if (!recipients.length) throw new Error('Email recipient is required');
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'api-key': env.BREVO_API_KEY.trim() },
        body: JSON.stringify({
          sender: { name: 'CapManage', email: env.MAIL_FROM },
          to: recipients.map((email) => ({ email })),
          subject,
          htmlContent: html,
          ...(text ? { textContent: text } : {}),
          ...(attachments?.length ? { attachment: attachments.map((item) => ({ name: item.filename, content: item.content.toString('base64') })) } : {})
        }),
        signal: AbortSignal.timeout(10000)
      });
      await response.body?.cancel();
      if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}`);
      return;
    }
    const transporter = await getTransporter();
    const info = await transporter.sendMail({
      from: { name: 'CapManage', address: env.MAIL_FROM },
      to,
      subject,
      html,
      text,
      attachments
    });

    const previewUrl = nodemailer.getTestMessageUrl(info);
    if (previewUrl) {
      console.log(`Preview email: ${previewUrl}`);
    }
  } catch {
    console.error('Failed to send transactional email');
    console.warn('Email delivery failed.');
    if (env.NODE_ENV === 'production') {
      const mailError = new Error('Unable to send email notification. Please try again later.') as ApiError;
      mailError.statusCode = 503;
      throw mailError;
    }
  }
};
