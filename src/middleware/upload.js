const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const multer = require('multer');
const { uploadDir } = require('../config/env');
const { AppError } = require('../utils/errors');

fs.mkdirSync(uploadDir, { recursive: true });

// Allowed types, their extensions, and the bytes every such file starts with
const types = {
  'application/pdf': { extensions: ['.pdf'], signature: Buffer.from('%PDF-') },
  'image/jpeg': { extensions: ['.jpg', '.jpeg'], signature: Buffer.from([0xff, 0xd8, 0xff]) },
  'image/png': { extensions: ['.png'], signature: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) },
};

const upload = multer({
  storage: multer.diskStorage({
    destination: uploadDir,
    // Never use the client's file name on disk: it could overwrite files or escape the folder.
    filename: (req, file, done) => done(null, randomUUID() + types[file.mimetype].extensions[0]),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5 },
  fileFilter: (req, file, done) => {
    const type = types[file.mimetype];
    const extension = path.extname(file.originalname).toLowerCase();
    if (!type || !type.extensions.includes(extension)) {
      return done(new AppError(400, 'Only PDF, JPG/JPEG and PNG files are allowed'));
    }
    done(null, true);
  },
});

// The client chooses the MIME type, so also check what the file really contains.
async function hasValidSignature(file) {
  const { signature } = types[file.mimetype];
  const handle = await fsp.open(file.path, 'r');
  try {
    const { buffer } = await handle.read(Buffer.alloc(signature.length), 0, signature.length, 0);
    return buffer.equals(signature);
  } finally {
    await handle.close();
  }
}

const removeFile = (filePath) => fsp.rm(filePath, { force: true });

module.exports = { singleReport: upload.single('file'), hasValidSignature, removeFile };
