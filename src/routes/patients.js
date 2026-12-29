const { Router } = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate, idParams } = require('../middleware/validate');
const { assertDoctorCanAccessPatient } = require('../services/access');
const { AppError } = require('../utils/errors');

// Request field -> database column. Only these can ever be updated.
const columns = { dateOfBirth: 'date_of_birth', bloodGroup: 'blood_group', allergies: 'allergies' };

const updateSchema = z
  .object({
    dateOfBirth: z.iso
      .date()
      .refine((value) => value >= '1900-01-01' && new Date(value) <= new Date(), 'Invalid date of birth')
      .nullable(),
    bloodGroup: z.enum(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']).nullable(),
    allergies: z.string().trim().max(1000).nullable(),
  })
  .partial()
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one field to update');

async function findProfile(patientId) {
  const [[profile]] = await pool.execute(
    `SELECT u.id, u.name, u.email, p.date_of_birth AS dateOfBirth,
            p.blood_group AS bloodGroup, p.allergies
       FROM patient_profiles p
       JOIN users u ON u.id = p.user_id
      WHERE p.user_id = ?`,
    [patientId],
  );
  if (!profile) throw new AppError(404, 'Patient not found');
  return profile;
}

const router = Router();
router.use(authenticate);

router.get('/me', requireRole('PATIENT'), async (req, res) => {
  res.json(await findProfile(req.user.id));
});

router.patch('/me', requireRole('PATIENT'), validate({ body: updateSchema }), async (req, res) => {
  const changes = Object.entries(req.valid.body);
  const assignments = changes.map(([field]) => `${columns[field]} = ?`).join(', ');
  await pool.execute(`UPDATE patient_profiles SET ${assignments} WHERE user_id = ?`, [
    ...changes.map(([, value]) => value),
    req.user.id,
  ]);
  res.json(await findProfile(req.user.id));
});

router.get('/:id', requireRole('DOCTOR'), validate({ params: idParams }), async (req, res) => {
  await assertDoctorCanAccessPatient(req.user.id, req.valid.params.id);
  res.json(await findProfile(req.valid.params.id));
});

module.exports = router;
