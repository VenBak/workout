import nodemailer from 'nodemailer';

let transport = null;

export const mailReady = () => !!(process.env.SMTP_USER && process.env.SMTP_PASS);

export async function sendMail({ to, subject, text, html, headers }) {
  if (!mailReady()) throw new Error('Email is not set up on the server');
  if (!transport) {
    const port = Number(process.env.SMTP_PORT || 465);
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port,
      secure: port === 465,
      requireTLS: port !== 465 && process.env.SMTP_INSECURE !== '1',
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return transport.sendMail({ from: { name: 'Recomp', address: process.env.SMTP_FROM || process.env.SMTP_USER }, to, subject, text, html, headers });
}
