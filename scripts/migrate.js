const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const { db } = require('../src/config/env');

async function migrate() {
  const { database, ...server } = db;
  const connection = await mysql.createConnection({ ...server, multipleStatements: true });
  try {
    const name = connection.escapeId(database);
    await connection.query(`CREATE DATABASE IF NOT EXISTS ${name}; USE ${name};`);
    await connection.query(fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8'));
    console.log(`Database "${database}" is ready.`);
  } finally {
    await connection.end();
  }
}

migrate().catch((error) => {
  console.error('Migration failed:', error.message);
  process.exit(1);
});
