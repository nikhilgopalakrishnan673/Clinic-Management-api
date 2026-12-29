const { Router } = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate, id, idParams } = require('../middleware/validate');
const { notifyAppointment } = require('../services/email');
const { AppError } = require('../utils/errors');

const createSchema = z.object({
  doctorId: id,
  // ISO 8601 with a time zone, e.g. 2030-05-20T10:30:00+05:30
  appointmentDate: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .refine((date) => date > new Date(), 'Appointment date must be in the future'),
  reason: z.string().trim().min(3).max(500),
});

const statusSchema = z.object({ status: z.enum(['ACCEPTED', 'REJECTED', 'COMPLETED']) });

// Which status an appointment must be in before it can move to the new one
const requiredStatus = { ACCEPTED: 'REQUESTED', REJECTED: 'REQUESTED', COMPLETED: 'ACCEPTED' };

const select = `
  SELECT a.id, a.patient_id AS patientId, p.name AS patientName,
         a.doctor_id AS doctorId, d.name AS doctorName,
         a.appointment_date AS appointmentDate, a.reason, a.status
    FROM appointments a
    JOIN users p ON p.id = a.patient_id
    JOIN users d ON d.id = a.doctor_id`;

async function findAppointment(appointmentId) {
  const [[appointment]] = await pool.execute(`${select} WHERE a.id = ?`, [appointmentId]);
  return appointment;
}

const router = Router();
router.use(authenticate);

router.post('/', requireRole('PATIENT'), validate({ body: createSchema }), async (req, res) => {
  const { doctorId, appointmentDate, reason } = req.valid.body;
  const [[doctor]] = await pool.execute('SELECT user_id FROM doctor_profiles WHERE user_id = ?', [doctorId]);
  if (!doctor) throw new AppError(404, 'Doctor not found');

  const [result] = await pool.execute(
    'INSERT INTO appointments (patient_id, doctor_id, appointment_date, reason) VALUES (?, ?, ?, ?)',
    [req.user.id, doctorId, appointmentDate, reason],
  );
  // Not awaited: the client should not wait on the mail server.
  notifyAppointment(result.insertId, 'REQUESTED');
  res.status(201).json(await findAppointment(result.insertId));
});

router.get('/', async (req, res) => {
  // The column name comes from the verified role, never from user input.
  const column = req.user.role === 'DOCTOR' ? 'a.doctor_id' : 'a.patient_id';
  const [appointments] = await pool.execute(`${select} WHERE ${column} = ? ORDER BY a.appointment_date DESC`, [
    req.user.id,
  ]);
  res.json(appointments);
});

router.patch(
  '/:id/status',
  requireRole('DOCTOR'),
  validate({ params: idParams, body: statusSchema }),
  async (req, res) => {
    const appointmentId = req.valid.params.id;
    const { status } = req.valid.body;

    // Check and update in ONE statement, so two simultaneous requests cannot both succeed.
    let sql = 'UPDATE appointments SET status = ? WHERE id = ? AND doctor_id = ? AND status = ?';
    if (status === 'COMPLETED') {
      sql += ' AND EXISTS (SELECT 1 FROM doctor_notes n WHERE n.appointment_id = appointments.id)';
    }
    const [result] = await pool.execute(sql, [status, appointmentId, req.user.id, requiredStatus[status]]);

    const appointment = await findAppointment(appointmentId);
    if (result.affectedRows === 0) {
      // Nothing changed: work out why, to give a useful error.
      if (!appointment || appointment.doctorId !== req.user.id) throw new AppError(404, 'Appointment not found');
      if (appointment.status !== requiredStatus[status]) {
        throw new AppError(409, `Cannot change status from ${appointment.status} to ${status}`);
      }
      throw new AppError(409, 'Add doctor notes before marking the appointment completed');
    }

    notifyAppointment(appointmentId, status);
    res.json(appointment);
  },
);

module.exports = router;
