import nodemailer from 'nodemailer';
import { prisma } from '../db.js';
import { env } from '../env.js';

const MAX_EMAILS_PER_USER_PER_DAY = 10;
const RETRY_DELAYS_MS = [1000, 3000, 9000];

let cachedTransport: nodemailer.Transporter | null | undefined;

function getTransport(): nodemailer.Transporter | null {
  if (cachedTransport !== undefined) return cachedTransport;
  if (!env.smtpHost) {
    cachedTransport = null;
    return null;
  }
  cachedTransport = nodemailer.createTransport({
    host: env.smtpHost,
    port: env.smtpPort,
    secure: env.smtpSecure,
    auth: env.smtpUser
      ? {
          user: env.smtpUser,
          pass: env.smtpPass,
        }
      : undefined,
  });
  return cachedTransport;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function sendAlertEmail(params: {
  userId: string;
  toEmail: string;
  subject: string;
  text: string;
}): Promise<{ sent: boolean; mode: 'smtp' | 'console' | 'rate_limited' | 'failed' }> {
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);

  const sentToday = await prisma.emailLog.count({
    where: {
      userId: params.userId,
      createdAt: { gte: startOfDay },
      status: { in: ['sent', 'console'] },
    },
  });

  if (sentToday >= MAX_EMAILS_PER_USER_PER_DAY) {
    console.warn(
      `[PulseCheck Mailer] Daily limit (${MAX_EMAILS_PER_USER_PER_DAY}) reached for user ${params.userId}; skipping "${params.subject}"`
    );
    await prisma.emailLog.create({
      data: {
        userId: params.userId,
        toEmail: params.toEmail,
        subject: params.subject,
        status: 'rate_limited',
      },
    });
    return { sent: false, mode: 'rate_limited' };
  }

  const transport = getTransport();
  if (!transport) {
    console.log('\n========================================');
    console.log('[PulseCheck Email (Console Mode)]');
    console.log(`To:      ${params.toEmail}`);
    console.log(`From:    ${env.smtpFrom}`);
    console.log(`Subject: ${params.subject}`);
    console.log('----------------------------------------');
    console.log(params.text);
    console.log('========================================\n');

    await prisma.emailLog.create({
      data: {
        userId: params.userId,
        toEmail: params.toEmail,
        subject: params.subject,
        status: 'console',
      },
    });
    return { sent: true, mode: 'console' };
  }

  let lastErr: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      await transport.sendMail({
        from: env.smtpFrom,
        to: params.toEmail,
        subject: params.subject,
        text: params.text,
      });
      await prisma.emailLog.create({
        data: {
          userId: params.userId,
          toEmail: params.toEmail,
          subject: params.subject,
          status: 'sent',
        },
      });
      return { sent: true, mode: 'smtp' };
    } catch (err) {
      lastErr = err;
      if (attempt < RETRY_DELAYS_MS.length) {
        const delay = RETRY_DELAYS_MS[attempt];
        console.warn(
          `[PulseCheck Mailer] Attempt ${attempt + 1} failed, retrying in ${delay}ms...`,
          err instanceof Error ? err.message : err
        );
        await sleep(delay);
      }
    }
  }

  console.error(
    `[PulseCheck Mailer] Failed to send email after retries:`,
    lastErr instanceof Error ? lastErr.message : lastErr
  );
  await prisma.emailLog.create({
    data: {
      userId: params.userId,
      toEmail: params.toEmail,
      subject: params.subject,
      status: 'failed',
    },
  });
  return { sent: false, mode: 'failed' };
}

export async function sendIncidentOpenedEmail(params: {
  userId: string;
  toEmail: string;
  monitorName: string;
  monitorUrl: string;
  error: string | null;
  startedAt: Date;
  monitorId: string;
}): Promise<void> {
  const link = `${env.appUrl}/app/monitors/${params.monitorId}`;
  await sendAlertEmail({
    userId: params.userId,
    toEmail: params.toEmail,
    subject: `[PulseCheck] DOWN: ${params.monitorName}`,
    text: [
      `Your monitor "${params.monitorName}" is down.`,
      '',
      `URL:     ${params.monitorUrl}`,
      `Started: ${params.startedAt.toISOString()}`,
      `Reason:  ${params.error || 'Check failed'}`,
      '',
      `View details: ${link}`,
    ].join('\n'),
  });
}

export async function sendIncidentResolvedEmail(params: {
  userId: string;
  toEmail: string;
  monitorName: string;
  monitorUrl: string;
  startedAt: Date;
  resolvedAt: Date;
  monitorId: string;
}): Promise<void> {
  const durationSeconds = Math.max(
    1,
    Math.round((params.resolvedAt.getTime() - params.startedAt.getTime()) / 1000)
  );
  const mins = Math.floor(durationSeconds / 60);
  const secs = durationSeconds % 60;
  const durationLabel = mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
  const link = `${env.appUrl}/app/monitors/${params.monitorId}`;

  await sendAlertEmail({
    userId: params.userId,
    toEmail: params.toEmail,
    subject: `[PulseCheck] RECOVERED: ${params.monitorName}`,
    text: [
      `Your monitor "${params.monitorName}" is back up.`,
      '',
      `URL:      ${params.monitorUrl}`,
      `Started:  ${params.startedAt.toISOString()}`,
      `Resolved: ${params.resolvedAt.toISOString()}`,
      `Duration: ${durationLabel}`,
      '',
      `View details: ${link}`,
    ].join('\n'),
  });
}
