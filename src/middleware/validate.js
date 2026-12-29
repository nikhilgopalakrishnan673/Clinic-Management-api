const { z } = require('zod');

// Parses req.body / req.query / req.params and puts the clean values on req.valid.
// Unknown fields are dropped, so clients cannot set columns we did not allow.
const validate = (schemas) => (req, res, next) => {
  req.valid = {};
  for (const [part, schema] of Object.entries(schemas)) {
    req.valid[part] = schema.parse(req[part] ?? {});
  }
  next();
};

const id = z.coerce.number().int().positive();
const idParams = z.object({ id });

module.exports = { validate, id, idParams };
