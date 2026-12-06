import nodemailer from 'nodemailer';

let cachedTransporter = null;

function getTransporter() {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || 587);
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: { user, pass }
    });
  }

  return cachedTransporter;
}

export async function sendRegistrationSlip({ student, course, enrollment }) {
  const recipient = student?.email?.trim();

  if (!recipient) {
    console.warn('[mailerService] Skipped registration slip: student email is missing.');
    return { dispatched: false, reason: 'missing_recipient' };
  }

  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[mailerService] Skipped registration slip: SMTP environment variables are incomplete.');
    return { dispatched: false, reason: 'smtp_not_configured' };
  }

  const from =
    process.env.MAIL_FROM?.trim() ||
    `"Smart University Course Registration" <${process.env.SMTP_USER.trim()}>`;

  const studentName = student?.fullName || 'Student';
  const matricNo = student?.matricNo || 'N/A';
  const courseCode = course?.courseCode || 'N/A';
  const courseTitle = course?.title || 'Course';
  const creditUnits = course?.creditUnits ?? 'N/A';
  const semester = enrollment?.semester || 'N/A';
  const status = enrollment?.status || 'REGISTERED';
  const enrollmentId = enrollment?.id ?? 'N/A';
  const issuedAt = new Date().toISOString();

  const subject = `Course Registration Slip — ${courseCode} (${semester})`;

  const text = [
    'SMART UNIVERSITY COURSE REGISTRATION SLIP',
    '-----------------------------------------',
    `Student Name : ${studentName}`,
    `Matric Number: ${matricNo}`,
    `Student Email: ${recipient}`,
    `Enrollment ID: ${enrollmentId}`,
    `Course       : ${courseCode} - ${courseTitle}`,
    `Credit Units : ${creditUnits}`,
    `Semester     : ${semester}`,
    `Status       : ${status}`,
    `Issued At    : ${issuedAt}`
  ].join('\n');

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #1f2937;">
      <h2>Smart University Course Registration Slip</h2>
      <p>Your course registration has been recorded with the following details:</p>
      <table cellpadding="6" cellspacing="0" border="1" style="border-collapse: collapse; border-color: #d1d5db;">
        <tr><td><strong>Student Name</strong></td><td>${studentName}</td></tr>
        <tr><td><strong>Matric Number</strong></td><td>${matricNo}</td></tr>
        <tr><td><strong>Student Email</strong></td><td>${recipient}</td></tr>
        <tr><td><strong>Enrollment ID</strong></td><td>${enrollmentId}</td></tr>
        <tr><td><strong>Course</strong></td><td>${courseCode} — ${courseTitle}</td></tr>
        <tr><td><strong>Credit Units</strong></td><td>${creditUnits}</td></tr>
        <tr><td><strong>Semester</strong></td><td>${semester}</td></tr>
        <tr><td><strong>Status</strong></td><td>${status}</td></tr>
        <tr><td><strong>Issued At</strong></td><td>${issuedAt}</td></tr>
      </table>
    </div>
  `;

  try {
    const info = await transporter.sendMail({
      from,
      to: recipient,
      subject,
      text,
      html
    });

    return {
      dispatched: true,
      messageId: info.messageId,
      recipient
    };
  } catch (error) {
    console.warn(`[mailerService] Failed to send registration slip to ${recipient}: ${error.message}`);
    return {
      dispatched: false,
      reason: error.message
    };
  }
}