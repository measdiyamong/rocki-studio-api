require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { put } = require('@vercel/blob');
const { pool, connectDB } = require('./config/db');
const Product = require('./models/product.model');
const ProductImage = require('./models/productImage.model');
const imageStorageService = require('./services/imageStorageService');

// Gemini-generated images (numbered by download time, mapped per user's answer).
const GEMINI_DIR = path.resolve(__dirname, '..', 'gemini-product-images');
const MAPPING = [
  { title: 'Rockie Heavyweight Logo Hoodie', file: '01.jpeg' },
  { title: 'Studio Boxy Graphic Tee', file: '02.jpeg' },
  { title: 'Everyday Utility Overshirt', file: '03.jpeg' },
  { title: 'Relaxed Cargo Trouser', file: '04.jpeg' },
  { title: 'After Hours Zip Jacket', file: '05.jpeg' },
  { title: 'Rockie Core Cap', file: '06.jpeg' },
  { title: 'Wide Leg Denim', file: '07.jpeg' },
  // 'Essential Rib Beanie' keeps its current placeholder images.
];

async function seedGeminiImages() {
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

    // 1. Delete old placeholder blobs + database rows.
    for (const image of product.images || []) {
      try {
        await imageStorageService.deleteProductImage(image.imageUrl);
      } catch (error) {
        console.warn(`  ! Could not delete old blob ${image.imageUrl}: ${error.message}`);
      }
    }
    await pool.query('DELETE FROM product_images WHERE product_id = $1', [productId]);

    // 2. Upload the Gemini image to Vercel Blob.
    const buffer = fs.readFileSync(filePath);
    const blob = await put(`products/${productId}/gemini-${file}`, buffer, {
      access: 'public',
      contentType: 'image/jpeg',
      addRandomSuffix: false,
      allowOverwrite: true,
    });

    // 3. Save the URL in product_images (becomes primary automatically).
    const image = await ProductImage.addImage({
      productId,
      imageUrl: blob.url,
      isPrimary: true,
    });

    // 4. Point the legacy columns at the new image (no separate hover shot anymore).
    await pool.query(
      `UPDATE products SET image = $1, hover_image = NULL, updated_at = NOW() WHERE id = $2`,
      [blob.url, productId],
    );

    console.log(`✓ ${title}: ${blob.url} (image row #${image.id})`);
  }

  console.log('\nDone. Gemini images are now live for the mapped products.');
}

seedGeminiImages()
  .catch((error) => {
    console.error('Gemini image seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });