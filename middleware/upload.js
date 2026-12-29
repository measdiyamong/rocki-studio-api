const multer = require('multer');

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: 1,
  },
  fileFilter(req, file, cb) {
    if (!ALLOWED_IMAGE_MIME_TYPES.includes(file.mimetype)) {
      const error = new Error('Invalid image type. Only JPEG, PNG and WebP images are allowed.');
      error.status = 400;
      error.code = 'INVALID_IMAGE_TYPE';
      return cb(error);
    }
    return cb(null, true);
  },
});

// Accepts a single file in the "image" field and converts Multer errors into JSON responses.
const uploadProductImage = (req, res, next) => {
  upload.single('image')(req, res, (error) => {
    if (!error) return next();

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({ message: 'Image is too large. Maximum allowed size is 5 MB.' });
      }
      if (error.code === 'LIMIT_UNEXPECTED_FILE' || error.code === 'LIMIT_FILE_COUNT') {
        return res.status(400).json({ message: 'Upload a single image using the "image" field.' });
      }
      return res.status(400).json({ message: `Upload error: ${error.message}` });
    }

    return res.status(error.status || 400).json({ message: error.message || 'Invalid image upload.' });
  });
};

module.exports = {
  uploadProductImage,
  MAX_IMAGE_SIZE,
  ALLOWED_IMAGE_MIME_TYPES,
};