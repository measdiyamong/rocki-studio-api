const nodemailer = require('nodemailer');

const isEmailConfigured = () => {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) return false;
  if (/your[_-]|example|changeme|placeholder/i.test(user) || /your[_-]|changeme|placeholder/i.test(pass)) return false;
  return true;
};

let transporter = null;
const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT || 587,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
  }
  return transporter;
};

const sendEmail = async ({ to, subject, html, devLink }) => {
  if (!isEmailConfigured()) {
    console.log('\n[email:dev] SMTP is not configured - email was NOT sent.');
    console.log(`[email:dev] To: ${to}`);
    console.log(`[email:dev] Subject: ${subject}`);
    if (devLink) console.log(`[email:dev] Link: ${devLink}`);
    console.log('');
    return { delivered: false, preview: true, link: devLink };
  }

  const mailOptions = {
    from: `"${process.env.APP_NAME || 'App'}" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  };
  await getTransporter().sendMail(mailOptions);
  return { delivered: true, preview: false };
};

const sendVerificationEmail = async (email, token) => {
  const url = `${process.env.CLIENT_URL}/verify-email?token=${token}`;
  return sendEmail({
    to: email,
    subject: 'Verify Your Email',
    devLink: url,
    html: `
      <h2>Email Verification</h2>
      <p>Click the link below to verify your email. This link expires in 24 hours.</p>
      <a href="${url}" style="padding:10px 20px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:5px;">Verify Email</a>
      <p>Or copy this link: ${url}</p>
    `,
  });
};

const sendPasswordResetEmail = async (email, token) => {
  const url = `${process.env.CLIENT_URL}/reset-password?token=${token}`;
  return sendEmail({
    to: email,
    subject: 'Reset Your Password',
    devLink: url,
    html: `
      <h2>Password Reset</h2>
      <p>Click the link below to reset your password. This link expires in 1 hour.</p>
      <a href="${url}" style="padding:10px 20px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:5px;">Reset Password</a>
      <p>If you did not request this, please ignore this email.</p>
    `,
  });
};

module.exports = { isEmailConfigured, sendEmail, sendVerificationEmail, sendPasswordResetEmail };
