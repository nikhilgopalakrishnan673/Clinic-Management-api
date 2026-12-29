const nodemailer = require('nodemailer');
const pool = require('../config/db');
const { smtp } = require('../config/env');

// Without SMTP settings, emails are printed to the console so the app still works locally.
const transport = smtp.host
  ? nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: smtp.user ? { user: smtp.user, pass: smtp.password } : undefined,
    })
  : nodemailer.createTransport({ jsonTransport: true });

const templates = {
  REQUESTED: (a) => ({
    to: a.doctorEmail,
    subject: 'New appointment request',
    text: `Dr. ${a.doctorName}, ${a.patientName} requested an appointment on ${a.date}.\nReason: ${a.reason}`,
  }),
  ACCEPTED: (a) => ({
    to: a.patientEmail,
    subject: 'Your appointment was accepted',
    text: `Hi ${a.patientName}, Dr. ${a.doctorName} accepted your appointment on ${a.date}.`,
  }),
  REJECTED: (a) => ({
    to: a.patientEmail,
    subject: 'Your appointment was rejected',
    text: `Hi ${a.patientName}, Dr. ${a.doctorName} could not accept your appointment on ${a.date}.`,
  }),
};

// Never throws: a mail problem must not undo or fail the appointment change that already happened.
async function notifyAppointment(appointmentId, event) {
  try {
    if (!templates[event]) return;
    const [[appointment]] = await pool.execute(
      `SELECT p.name AS patientName, p.email AS patientEmail,
              d.name AS doctorName, d.email AS doctorEmail,
              a.appointment_date AS appointmentDate, a.reason
         FROM appointments a
         JOIN users p ON p.id = a.patient_id
         JOIN users d ON d.id = a.doctor_id
        WHERE a.id = ?`,
      [appointmentId],
    );
    const message = templates[event]({ ...appointment, date: appointment.appointmentDate.toUTCString() });
    const info = await transport.sendMail({ from: smtp.from, ...message });
    if (!smtp.host) console.log('Email (not sent, no SMTP_HOST):', info.message);
  } catch (error) {
    console.error(`Email for appointment ${appointmentId} (${event}) failed:`, error.message);
  }
}

module.exports = { notifyAppointment };
