const jwt = require('jsonwebtoken');
const { jwt: config } = require('../config/env');
const { AppError } = require('../utils/errors');

function authenticate(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) {
    throw new AppError(401, 'Authentication required');
  }
  try {
    const payload = jwt.verify(token, config.secret, { algorithms: ['HS256'] });
    req.user = { id: Number(payload.sub), role: payload.role };
  } catch {
    throw new AppError(401, 'Invalid or expired token');
  }
  next();
}

const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    throw new AppError(403, 'You do not have permission to perform this action');
  }
  next();
};

module.exports = { authenticate, requireRole };
