require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { put } = require('@vercel/blob');
const { pool, connectDB } = require('./config/db');
const Product = require('./models/product.model');
const ProductImage = require('./models/productImage.model');
const imageStorageService = require('./services/imageStorageService');

// Local demo images live in the Angular project. Override with PRODUCT_IMAGES_DIR if needed.
const IMAGES_DIR = process.env.PRODUCT_IMAGES_DIR
  || path.resolve(__dirname, '..', 'Ng_final_y2s2', 'public', 'images', 'products');

const MIME_BY_EXTENSION = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

const PRODUCT_IMAGE_SETS = [
  { title: 'Rockie Heavyweight Logo Hoodie', slug: '01-hoodie' },
  { title: 'Studio Boxy Graphic Tee', slug: '02-tee' },
  { title: 'Everyday Utility Overshirt', slug: '03-overshirt' },
  { title: 'Relaxed Cargo Trouser', slug: '04-trouser' },
  { title: 'After Hours Zip Jacket', slug: '05-jacket' },
  { title: 'Rockie Core Cap', slug: '06-cap' },
  { title: 'Wide Leg Denim', slug: '07-denim' },
  { title: 'Essential Rib Beanie', slug: '08-beanie' },
];

const force = process.argv.includes('--force');

const findLocalFile = (baseName) => {
  const candidates = Object.keys(MIME_BY_EXTENSION).map((ext) => `${baseName}${ext}`);
  return candidates
    .map((name) => path.join(IMAGES_DIR, name))
    .find((filePath) => fs.existsSync(filePath)) || null;
};

async function seedProductImages() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured in backend/.env');
  }
  if (!fs.existsSync(IMAGES_DIR)) {
    throw new Error(`Product image folder not found: ${IMAGES_DIR}`);
  }

  await connectDB();
  const products = await Product.findAll();
  const productsByTitle = new Map(products.map((product) => [product.title, product]));

  let uploadedCount = 0;
  let skippedProducts = 0;

  for (const set of PRODUCT_IMAGE_SETS) {
    const product = productsByTitle.get(set.title);
    if (!product) {
      console.warn(`- Skipping "${set.title}" (product not found; run "npm run seed:demo" first)`);
      continue;
    }

    const existingImages = product.images || [];
    if (existingImages.length && !force) {
      console.log(`- Skipping "${product.title}" (already has ${existingImages.length} image(s); use --force to replace)`);
      skippedProducts += 1;
      continue;
    }

    const localFiles = ['front', 'back'].map((side) => {
      const baseName = `${set.slug}-${side}`;
      const filePath = findLocalFile(baseName);
      if (!filePath) {
        throw new Error(`Missing local image for "${product.title}": ${baseName}.jpg/.png/.webp in ${IMAGES_DIR}`);
      }
      return { side, filePath, baseName };
    });

    // Remove previously stored images before re-uploading when --force is used.
    if (force && existingImages.length) {
      for (const image of existingImages) {
        try {
          await imageStorageService.deleteProductImage(image.imageUrl);
        } catch (error) {
          console.warn(`  Could not delete old blob ${image.imageUrl}: ${error.message}`);
        }
        await ProductImage.remove(image.id, Number(product.id));
      }
    }

    const uploadedUrls = [];
    for (const { side, filePath, baseName } of localFiles) {
      const extension = path.extname(filePath).toLowerCase();
      const contentType = MIME_BY_EXTENSION[extension];
      const buffer = fs.readFileSync(filePath);
      const pathname = `products/${product.id}/${baseName}${extension}`;

      const blob = await put(pathname, buffer, {
        access: 'public',
        contentType,
        addRandomSuffix: false,
        allowOverwrite: true,
      });

      const image = await ProductImage.addImage({
        productId: Number(product.id),
        imageUrl: blob.url,
        isPrimary: side === 'front',
      });

      uploadedUrls.push(blob.url);
      uploadedCount += 1;
      console.log(`  + ${product.title} [${side}] -> ${blob.url} (image row #${image.id})`);
    }

    // Keep the legacy products.image / hover_image columns in sync with Vercel Blob URLs.
    await pool.query(
      `UPDATE products
       SET image = $1, hover_image = $2, updated_at = NOW()
       WHERE id = $3`,
      [uploadedUrls[0], uploadedUrls[1] ?? null, Number(product.id)],
    );
  }

  console.log(`\nDone. Uploaded ${uploadedCount} image(s); skipped ${skippedProducts} product(s) with existing images.`);
}

seedProductImages()
  .catch((error) => {
    console.error('Product image seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });