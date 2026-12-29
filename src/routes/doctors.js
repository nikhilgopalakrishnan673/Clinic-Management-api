const { Router } = require('express');
const { z } = require('zod');
const pool = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const searchSchema = z.object({ specialization: z.string().trim().max(100).optional() });

const router = Router();
router.use(authenticate);

router.get('/', validate({ query: searchSchema }), async (req, res) => {
  const { specialization } = req.valid.query;
  let sql = `SELECT u.id, u.name, d.specialization
               FROM doctor_profiles d
               JOIN users u ON u.id = d.user_id`;
  const params = [];
  if (specialization) {
    // Escape LIKE wildcards so "%" is searched literally.
    sql += ' WHERE d.specialization LIKE ?';
    params.push(`%${specialization.replace(/[\\%_]/g, '\\$&')}%`);
  }
  sql += ' ORDER BY u.name';
  const [doctors] = await pool.execute(sql, params);
  res.json(doctors);
});

module.exports = router;
