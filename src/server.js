const app = require('./app');
const pool = require('./config/db');
const { port } = require('./config/env');

async function start() {
  await pool.query('SELECT 1'); // fail fast if the database is unreachable
  app.listen(port, () => console.log(`Clinic API listening on http://localhost:${port}`));
}

start().catch((error) => {
  console.error('Could not start the server:', error.message || error.code);
  process.exit(1);
});
