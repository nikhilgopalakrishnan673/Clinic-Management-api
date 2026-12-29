const pool = require('../config/db');
const { AppError } = require('../utils/errors');

// The one rule for "may this doctor see this patient's data?"
async function assertDoctorCanAccessPatient(doctorId, patientId) {
  const [rows] = await pool.execute(
    `SELECT 1 FROM appointments
      WHERE doctor_id = ? AND patient_id = ? AND status IN ('ACCEPTED', 'COMPLETED')
      LIMIT 1`,
    [doctorId, patientId],
  );
  if (!rows.length) {
    throw new AppError(403, 'You need an accepted or completed appointment with this patient');
  }
}

module.exports = { assertDoctorCanAccessPatient };
