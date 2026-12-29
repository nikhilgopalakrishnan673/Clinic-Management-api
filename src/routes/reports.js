const path = require('node:path');
const { Router } = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const { uploadDir } = require('../config/env');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate, id, idParams } = require('../middleware/validate');
const { singleReport, hasValidSignature, removeFile } = require('../middleware/upload');
const { assertDoctorCanAccessPatient } = require('../services/access');
const { AppError } = require('../utils/errors');

const uploadSchema = z.object({ title: z.string().trim().min(1, 'Title is required').max(150) });
const listSchema = z.object({ patientId: id.optional() });

const select = `
  SELECT id, patient_id AS patientId, title, original_name AS fileName,
         mime_type AS mimeType, size_bytes AS size, created_at AS uploadedAt
    FROM medical_reports`;

// Returns the report only if this user may read it.
async function findReadableReport(reportId, user) {
  const [[report]] = await pool.execute('SELECT * FROM medical_reports WHERE id = ?', [reportId]);
  if (!report) throw new AppError(404, 'Report not found');
  if (user.role === 'DOCTOR') {
    await assertDoctorCanAccessPatient(user.id, report.patient_id);
  } else if (report.patient_id !== user.id) {
    throw new AppError(404, 'Report not found');
  }
  return report;
}

const router = Router();
router.use(authenticate);

// The role check runs before multer, so nobody else can write files to disk.
router.post('/', requireRole('PATIENT'), singleReport, async (req, res) => {
  const { file } = req;
  if (!file) throw new AppError(400, 'Attach a file in the "file" field');
  try {
    const { title } = uploadSchema.parse(req.body ?? {});
    if (!(await hasValidSignature(file))) throw new AppError(400, 'File content does not match its type');

    const [result] = await pool.execute(
      `INSERT INTO medical_reports (patient_id, title, original_name, stored_name, mime_type, size_bytes)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.user.id, title, file.originalname.slice(-255), file.filename, file.mimetype, file.size],
    );
    const [[report]] = await pool.execute(`${select} WHERE id = ?`, [result.insertId]);
    res.status(201).json(report);
  } catch (error) {
    await removeFile(file.path); // do not leave orphaned files behind
    throw error;
  }
});

// Patients list their own reports. Doctors pass ?patientId= for a patient they may access.
router.get('/', validate({ query: listSchema }), async (req, res) => {
  let patientId = req.user.id;
  if (req.user.role === 'DOCTOR') {
    patientId = req.valid.query.patientId;
    if (!patientId) throw new AppError(400, 'patientId is required');
    await assertDoctorCanAccessPatient(req.user.id, patientId);
  }
  const [reports] = await pool.execute(`${select} WHERE patient_id = ? ORDER BY id DESC`, [patientId]);
  res.json(reports);
});

router.get('/:id/download', validate({ params: idParams }), async (req, res, next) => {
  const report = await findReadableReport(req.valid.params.id, req.user);
  res.download(path.join(uploadDir, report.stored_name), report.original_name, (error) => {
    if (error && !res.headersSent) next(new AppError(404, 'File not found'));
  });
});

router.delete('/:id', requireRole('PATIENT'), validate({ params: idParams }), async (req, res) => {
  const report = await findReadableReport(req.valid.params.id, req.user);
  await pool.execute('DELETE FROM medical_reports WHERE id = ?', [report.id]);
  await removeFile(path.join(uploadDir, report.stored_name));
  res.status(204).end();
});

module.exports = router;
