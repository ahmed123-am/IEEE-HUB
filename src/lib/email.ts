import "server-only";
import nodemailer, { type Transporter } from "nodemailer";

type EmailPayload = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

let transporter: Transporter | undefined;

function getTransporter() {
  if (transporter) return transporter;

  const host = process.env.SMTP_HOST;
  const port = Number(process.env.SMTP_PORT ?? 587);
  const user = process.env.SMTP_USER;
  const password = process.env.SMTP_PASSWORD;

  if (!host) return null;

  transporter = nodemailer.createTransport({
    host,
    port,
    secure: process.env.SMTP_SECURE === "true",
    auth: user ? { user, pass: password } : undefined,
  });

  return transporter;
}

export async function sendEmail(payload: EmailPayload) {
  const transport = getTransporter();
  const from = process.env.SMTP_FROM ?? "IEEE Branch Hub <no-reply@example.com>";

  if (!transport) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Email is not configured. Set SMTP_HOST before deploying.");
    }

    console.info(`[DEV EMAIL] To: ${payload.to} | Subject: ${payload.subject}`);
    console.info(payload.text);
    return;
  }

  await transport.sendMail({ ...payload, from });
}

export function otpEmail(email: string, otp: string) {
  return sendEmail({
    to: email,
    subject: "Your IEEE Branch Hub sign-in code",
    text: `Your verification code is ${otp}. It expires in 10 minutes.`,
    html: `<div style="font-family:Arial,sans-serif;color:#143245"><p>Your IEEE Branch Hub sign-in code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${otp}</p><p>This code expires in 10 minutes.</p></div>`,
  });
}

