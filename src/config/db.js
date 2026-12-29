const mysql = require('mysql2/promise');
const { db } = require('./env');

// All times are stored and returned in UTC.
const pool = mysql.createPool({
  ...db,
  connectionLimit: 10,
  timezone: 'Z',
  dateStrings: ['DATE'],
});

pool.pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

module.exports = pool;
