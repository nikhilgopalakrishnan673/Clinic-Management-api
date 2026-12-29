const { Router } = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate, idParams } = require('../middleware/validate');
const { AppError } = require('../utils/errors');

const noteSchema = z.object({ note: z.string().trim().min(1).max(5000) });

// Mounted under /appointments/:id/notes
const router = Router({ mergeParams: true });
router.use(authenticate);

// Only the two people on the appointment may know it exists.
async function findOwnAppointment(appointmentId, userId) {
  const [[appointment]] = await pool.execute(
    'SELECT patient_id, doctor_id, status FROM appointments WHERE id = ?',
    [appointmentId],
  );
  if (!appointment || (appointment.patient_id !== userId && appointment.doctor_id !== userId)) {
    throw new AppError(404, 'Appointment not found');
  }
  return appointment;
}

router.post('/', requireRole('DOCTOR'), validate({ params: idParams, body: noteSchema }), async (req, res) => {
  const appointmentId = req.valid.params.id;
  const appointment = await findOwnAppointment(appointmentId, req.user.id);
  if (appointment.status !== 'ACCEPTED') {
    throw new AppError(409, 'Notes can only be added to an accepted appointment');
  }
  const [result] = await pool.execute(
    'INSERT INTO doctor_notes (appointment_id, doctor_id, note) VALUES (?, ?, ?)',
    [appointmentId, req.user.id, req.valid.body.note],
  );
  res.status(201).json({ id: result.insertId, appointmentId, note: req.valid.body.note });
});

router.get('/', validate({ params: idParams }), async (req, res) => {
  const appointmentId = req.valid.params.id;
  const appointment = await findOwnAppointment(appointmentId, req.user.id);
  if (req.user.role === 'DOCTOR' && !['ACCEPTED', 'COMPLETED'].includes(appointment.status)) {
    throw new AppError(403, 'The appointment has not been accepted');
  }
  const [notes] = await pool.execute(
    `SELECT id, appointment_id AS appointmentId, note, created_at AS createdAt
       FROM doctor_notes WHERE appointment_id = ? ORDER BY id`,
    [appointmentId],
  );
  res.json(notes);
});

module.exports = router;
