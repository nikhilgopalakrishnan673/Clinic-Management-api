const { Router } = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const pool = require('../config/db');
const { jwt: config } = require('../config/env');
const { validate } = require('../middleware/validate');
const { AppError } = require('../utils/errors');

const email = z.string().trim().toLowerCase().pipe(z.email().max(255));

const account = {
  name: z.string().trim().min(2).max(100),
  email,
  // bcrypt only reads the first 72 bytes of a password
  password: z.string().min(8).refine((value) => Buffer.byteLength(value) <= 72, 'Password is too long'),
};

const registerSchema = z.discriminatedUnion('role', [
  z.object({ ...account, role: z.literal('PATIENT') }),
  z.object({ ...account, role: z.literal('DOCTOR'), specialization: z.string().trim().min(2).max(100) }),
]);

const loginSchema = z.object({ email, password: z.string().min(1) });

const router = Router();

router.post('/register', validate({ body: registerSchema }), async (req, res) => {
  const { name, email, password, role, specialization } = req.valid.body;
  const passwordHash = await bcrypt.hash(password, 10);

  // The user and the profile must be created together or not at all.
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [result] = await connection.execute(
      'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)',
      [name, email, passwordHash, role],
    );
    if (role === 'DOCTOR') {
      await connection.execute('INSERT INTO doctor_profiles (user_id, specialization) VALUES (?, ?)', [
        result.insertId,
        specialization,
      ]);
    } else {
      await connection.execute('INSERT INTO patient_profiles (user_id) VALUES (?)', [result.insertId]);
    }
    await connection.commit();
    res.status(201).json({ id: result.insertId, name, email, role, specialization });
  } catch (error) {
    await connection.rollback();
    if (error.code === 'ER_DUP_ENTRY') throw new AppError(409, 'Email is already registered');
    throw error;
  } finally {
    connection.release();
  }
});

router.post('/login', validate({ body: loginSchema }), async (req, res) => {
  const { email, password } = req.valid.body;
  const [[user]] = await pool.execute('SELECT id, name, email, role, password_hash FROM users WHERE email = ?', [email]);

  // Same message for unknown email and wrong password, so accounts cannot be probed.
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new AppError(401, 'Invalid email or password');
  }

  const token = jwt.sign({ role: user.role }, config.secret, {
    subject: String(user.id),
    expiresIn: config.expiresIn,
  });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

module.exports = router;
