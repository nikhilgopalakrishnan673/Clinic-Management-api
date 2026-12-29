const multer = require('multer');
const { ZodError } = require('zod');
const { AppError } = require('../utils/errors');

function notFound(req, res) {
  res.status(404).json({ error: 'Route not found' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, next) {
  if (error instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
    });
  }
  if (error instanceof AppError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error instanceof multer.MulterError) {
    const tooLarge = error.code === 'LIMIT_FILE_SIZE';
    return res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? 'File must be 5 MB or smaller' : error.message });
  }
  // Errors raised by Express itself, such as malformed JSON
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'Invalid request' });
  }
  console.error(error);
  res.status(500).json({ error: 'Something went wrong' });
}

module.exports = { notFound, errorHandler };
