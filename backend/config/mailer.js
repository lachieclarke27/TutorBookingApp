// config/mailer.js
const nodemailer = require('nodemailer');

// Builds a nodemailer transporter from the SMTP settings in the environment.
// All the values come from .env, so nothing about a real mail server is hardcoded here.
const createTransporter = () => {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT),
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });
};

module.exports = { createTransporter };