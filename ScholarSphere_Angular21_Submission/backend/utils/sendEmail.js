const nodemailer = require("nodemailer");

let transporter = null;

/**
 * Lazily builds the transporter on first use. If SMTP env vars aren't set
 * (e.g. in local dev without email configured), this stays null and every
 * send attempt is skipped with a warning instead of throwing - email is a
 * nice-to-have here, not something that should block core app flows like
 * application status updates.
 */
const getTransporter = () => {
  if (transporter) return transporter;

  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return null;
  }

  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_PORT === "465",
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter;
};

/**
 * Sends an email. Best-effort: logs and returns false on any failure or
 * missing config, rather than throwing - callers should never let an email
 * failure break the request that triggered it (e.g. an approval).
 */
const sendEmail = async ({ to, subject, text, html }) => {
  const client = getTransporter();

  if (!client) {
    console.warn(
      `Email not sent (SMTP not configured): "${subject}" to ${to}`
    );
    return false;
  }

  try {
    await client.sendMail({
      from: process.env.EMAIL_FROM || '"Smart Scholarship Portal" <no-reply@scholarshipportal.com>',
      to,
      subject,
      text,
      html,
    });
    return true;
  } catch (err) {
    console.error(`Failed to send email to ${to}:`, err.message);
    return false;
  }
};

module.exports = { sendEmail };
