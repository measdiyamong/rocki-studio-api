const crypto = require('crypto');
const path = require('path');
const { put, del, BlobNotFoundError } = require('@vercel/blob');

const MIME_TO_EXTENSION = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const ensureBlobConfigured = () => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    const error = new Error('Image storage is not configured. Set BLOB_READ_WRITE_TOKEN in the backend environment.');
    error.status = 500;
    throw error;
  }
};

const buildSafeFilename = (file) => {
  const originalName = file.originalname || 'image';
  const baseName = path
    .basename(originalName, path.extname(originalName))
    .replace(/[^a-zA-Z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
  const extension = MIME_TO_EXTENSION[file.mimetype] || '.bin';
  return `${baseName || 'image'}${extension}`;
};

/**
 * Upload a product image buffer to Vercel Blob and return its public URL.
 * @param {{ buffer: Buffer, mimetype: string, originalname?: string }} file Multer memory file
 * @param {string|number} productId
 */
const uploadProductImage = async (file, productId) => {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    const error = new Error('No image file provided.');
    error.status = 400;
    throw error;
  }

  ensureBlobConfigured();

  const uniqueName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}-${buildSafeFilename(file)}`;
  const pathname = `products/${productId}/${uniqueName}`;

  const blob = await put(pathname, file.buffer, {
    access: 'public',
    contentType: file.mimetype,
  });

  return {
    url: blob.url,
    downloadUrl: blob.downloadUrl,
    pathname: blob.pathname,
    contentType: blob.contentType,
  };
};

/**
 * Upload an image buffer to an exact public pathname (used by seed scripts).
 * Overwrites when the same pathname already exists so re-runs are idempotent.
 * @param {string} pathname
 * @param {Buffer} buffer
 * @param {string} contentType
 */
const uploadImageAtPath = async (pathname, buffer, contentType = 'image/jpeg') => {
  ensureBlobConfigured();
  return put(pathname, buffer, {
    access: 'public',
    contentType,
    addRandomSuffix: false,
    allowOverwrite: true,
  });
};

/**
 * Delete an image previously stored in Vercel Blob.
 * Missing blobs are treated as already deleted so DB cleanup can continue.
 * @param {string} imageUrl
 */
const deleteProductImage = async (imageUrl) => {
  if (!imageUrl) return;
  ensureBlobConfigured();

  try {
    await del(imageUrl);
  } catch (error) {
    if (error instanceof BlobNotFoundError || error?.name === 'BlobNotFoundError') {
      return;
    }
    throw error;
  }
};

module.exports = {
  uploadProductImage,
  uploadImageAtPath,
  deleteProductImage,
};