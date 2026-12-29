require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { put } = require('@vercel/blob');
const { pool, connectDB } = require('./config/db');
const Product = require('./models/product.model');
const ProductImage = require('./models/productImage.model');

// Gemini detail shots (numbered by download time, mapped per user's answer).
// One extra gallery image for each of the first 6 products.
const GEMINI_DIR = path.resolve(__dirname, '..', 'gemini-product-images');
const MAPPING = [
  { title: 'Rockie Heavyweight Logo Hoodie', file: '08.jpeg' },
  { title: 'Studio Boxy Graphic Tee', file: '09.jpeg' },
  { title: 'Everyday Utility Overshirt', file: '10.jpeg' },
  { title: 'Relaxed Cargo Trouser', file: '11.jpeg' },
  { title: 'After Hours Zip Jacket', file: '12.jpeg' },
  { title: 'Rockie Core Cap', file: '13.jpeg' },
];

async function seedGeminiDetailImages() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured in backend/.env');
  }
  if (!fs.existsSync(GEMINI_DIR)) {
    throw new Error(`Gemini image folder not found: ${GEMINI_DIR}`);
  }

  await connectDB();
  const products = await Product.findAll();
  const productsByTitle = new Map(products.map((product) => [product.title, product]));

  for (const { title, file } of MAPPING) {
    const product = productsByTitle.get(title);
    if (!product) {
      console.warn(`- Skipping "${title}" (product not found in database)`);
      continue;
    }
    const filePath = path.join(GEMINI_DIR, file);
    if (!fs.existsSync(filePath)) {
      console.warn(`- Skipping "${title}" (missing file: ${filePath})`);
      continue;
    }

    const productId = Number(product.id);
    const expectedSuffix = `/products/${productId}/gemini-${file}`;

    // Idempotency: don't upload or insert twice on re-runs.
    if ((product.images || []).some((image) => image.imageUrl.endsWith(expectedSuffix))) {
      console.log(`= ${title}: detail image already present, skipping.`);
      continue;
    }

    // Upload to Vercel Blob as a non-primary gallery shot.
    const buffer = fs.readFileSync(filePath);
    const blob = await put(`products/${productId}/gemini-${file}`, buffer, {
      access: 'public',
      contentType: 'image/jpeg',
      addRandomSuffix: false,
      allowOverwrite: true,
    });

    // addImage appends after existing images (display_order = max + 1) and
    // keeps the current primary untouched when isPrimary is false.
    const image = await ProductImage.addImage({
      productId,
      imageUrl: blob.url,
      isPrimary: false,
    });

    console.log(`✓ ${title}: added detail shot ${blob.url} (image row #${image.id}, order ${image.displayOrder})`);
  }

  console.log('\nDone. Detail images added to the product galleries.');
}

seedGeminiDetailImages()
  .catch((error) => {
    console.error('Gemini detail image seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });