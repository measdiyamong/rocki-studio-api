require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { pool, connectDB } = require('../config/db');
const imageStorageService = require('../services/imageStorageService');

// Folder with the 5 organized product image sets.
const IMAGES_ROOT =
  process.env.LOCAL_PRODUCT_IMAGES_DIR || path.resolve('D:\\pic\\clothes_shop images');

// Folder slug -> product metadata. The slug is used as the product name/slug.
const PRODUCTS = [
  {
    slug: 'camel-wool-overcoat',
    title: 'Camel Wool Overcoat',
    price: 189,
    category: 'Coats',
    gender: 'men',
    popularity: 86,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Camel'],
    material: '70% wool, 30% recycled polyester, brushed melton finish',
    care: 'Dry clean only. Steam lightly to remove creases.',
    description: 'A tailored single-breasted overcoat in warm camel wool with a relaxed shoulder and clean notch lapel.',
  },
  {
    slug: 'taupe-wool-overshirt',
    title: 'Taupe Wool Overshirt',
    price: 129,
    category: 'Jackets',
    gender: 'men',
    popularity: 82,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Taupe'],
    material: '60% wool, 40% recycled cotton brushed twill',
    care: 'Dry clean or hand wash cold. Dry flat away from direct heat.',
    description: 'A soft brushed-wool overshirt cut for layering, with patch pockets and a boxy everyday fit.',
  },
  {
    slug: 'taupe-knit-polo-sweater',
    title: 'Taupe Knit Polo Sweater',
    price: 98,
    category: 'Knitwear',
    gender: 'men',
    popularity: 78,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Taupe'],
    material: '55% cotton, 45% merino wool fine gauge knit',
    care: 'Hand wash cold. Do not wring. Dry flat.',
    description: 'A relaxed knitted polo in taupe with a soft open collar and textured stitch detail.',
  },
  {
    slug: 'beige-linen-shirt',
    title: 'Beige Linen Shirt',
    price: 79,
    category: 'Shirts',
    gender: 'men',
    popularity: 74,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Beige'],
    material: '100% European linen, garment washed',
    care: 'Machine wash cold on gentle cycle. Line dry. Warm iron while slightly damp.',
    description: 'An airy beige linen shirt with a casual camp collar, chest pocket and relaxed drape.',
  },
  {
    slug: 'black-denim-jacket',
    title: 'Black Denim Jacket',
    price: 139,
    category: 'Jackets',
    gender: 'men',
    popularity: 88,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Black'],
    material: '100% cotton rigid denim, 13 oz, washed black',
    care: 'Machine wash cold inside out. Do not tumble dry. Wash separately.',
    description: 'A classic trucker-style denim jacket in washed black with chest flap pockets and metal shank buttons.',
  },
];

// Canonical gallery order requested: primary front, flat-lay, walking, back,
// extra model shots (e.g. model-front-2 / model-full), then detail-* alphabetically.
const CORE_ORDER = ['model-front.jpeg', 'flat-lay.jpeg', 'model-walking.jpeg', 'model-back.jpeg'];

const orderFolderFiles = (files) => {
  const jpegs = files.filter((name) => /\.jpe?g$/i.test(name));
  const byName = new Map(jpegs.map((name) => [name, name]));
  const ordered = [];
  const push = (name) => {
    if (byName.has(name)) {
      ordered.push(name);
      byName.delete(name);
    }
  };

  for (const name of CORE_ORDER) push(name);

  // Extra model shots (model-front-2.jpeg, model-full.jpeg, ...) before details.
  const extras = [...byName.keys()]
    .filter((name) => !name.toLowerCase().startsWith('detail-'))
    .sort((a, b) => a.localeCompare(b));
  for (const name of extras) push(name);

  // detail-*.jpeg sorted alphabetically.
  const details = [...byName.keys()]
    .filter((name) => name.toLowerCase().startsWith('detail-'))
    .sort((a, b) => a.localeCompare(b));
  for (const name of details) push(name);

  if (!ordered.includes('model-front.jpeg')) {
    throw new Error('model-front.jpeg is required to set the primary image.');
  }
  return ordered;
};

const upsertProduct = async (client, meta, primaryUrl, hoverUrl) => {
  const existing = await client.query(
    `SELECT id FROM products
     WHERE slug = $1 OR title = $2
     ORDER BY (slug = $1) DESC
     LIMIT 1`,
    [meta.slug, meta.title],
  );

  const values = [
    meta.slug,
    meta.title,
    meta.price,
    meta.description,
    meta.category,
    primaryUrl,
    hoverUrl,
    meta.sizes,
    meta.colors,
    meta.gender,
    meta.popularity,
    meta.material,
    meta.care,
  ];

  if (existing.rowCount) {
    const productId = existing.rows[0].id;
    await client.query(
      `UPDATE products
       SET slug = $1, title = $2, price = $3, description = $4, category = $5,
           image = $6, hover_image = $7, sizes = $8, colors = $9, gender = $10,
           popularity = $11, material = $12, care = $13, updated_at = NOW()
       WHERE id = $14`,
      [...values, productId],
    );
    return { productId, created: false };
  }

  const inserted = await client.query(
    `INSERT INTO products
       (slug, title, price, description, category, image, hover_image, sizes, colors, gender, popularity, material, care)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id`,
    values,
  );
  return { productId: inserted.rows[0].id, created: true };
};

async function seedImages() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured in backend/.env');
  }
  if (!fs.existsSync(IMAGES_ROOT)) {
    throw new Error(`Local product images folder not found: ${IMAGES_ROOT}`);
  }

  await connectDB();

  let totalUploaded = 0;
  const summary = [];

  for (const meta of PRODUCTS) {
    const folderPath = path.join(IMAGES_ROOT, meta.slug);
    if (!fs.existsSync(folderPath)) {
      throw new Error(`Product folder not found: ${folderPath}`);
    }

    const files = orderFolderFiles(fs.readdirSync(folderPath));
    console.log(`\n${meta.title} (${meta.slug}) — ${files.length} image(s)`);

    // 1. Upload every image to Vercel Blob at products/<slug>/<filename>.
    const uploaded = [];
    for (const filename of files) {
      const filePath = path.join(folderPath, filename);
      const buffer = fs.readFileSync(filePath);
      const pathname = `products/${meta.slug}/${filename}`;
      const blob = await imageStorageService.uploadImageAtPath(pathname, buffer, 'image/jpeg');
      uploaded.push({ filename, url: blob.url });
      console.log(`  ↑ ${pathname}`);
    }

    const primaryUrl = uploaded.find((item) => item.filename === 'model-front.jpeg').url;
    const hoverUrl = uploaded[1]?.url ?? null;

    // 2. Upsert product + replace product_images rows with ordered gallery.
    const client = await pool.connect();
    let productId;
    let created;
    let oldImages = [];
    try {
      await client.query('BEGIN');
      ({ productId, created } = await upsertProduct(client, meta, primaryUrl, hoverUrl));

      const oldResult = await client.query(
        'SELECT image_url FROM product_images WHERE product_id = $1',
        [productId],
      );
      oldImages = oldResult.rows.map((row) => row.image_url);

      await client.query('DELETE FROM product_images WHERE product_id = $1', [productId]);

      for (let index = 0; index < uploaded.length; index += 1) {
        const item = uploaded[index];
        await client.query(
          `INSERT INTO product_images (product_id, image_url, is_primary, display_order)
           VALUES ($1, $2, $3, $4)`,
          [productId, item.url, item.filename === 'model-front.jpeg', index + 1],
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    // 3. Remove stale blobs from a previous run that are no longer part of the gallery.
    const newUrls = new Set(uploaded.map((item) => item.url));
    for (const oldUrl of oldImages) {
      if (!newUrls.has(oldUrl)) {
        await imageStorageService.deleteProductImage(oldUrl).catch((error) => {
          console.warn(`  Could not delete stale blob ${oldUrl}: ${error.message}`);
        });
      }
    }

    totalUploaded += uploaded.length;
    summary.push({
      id: productId,
      created,
      slug: meta.slug,
      title: meta.title,
      images: uploaded.length,
      primary: primaryUrl,
    });
  }

  console.log(`\nDone. ${summary.length} product(s) seeded, ${totalUploaded} image(s) live in Vercel Blob + PostgreSQL.`);
  console.table(summary.map((item) => ({
    id: item.id,
    slug: item.slug,
    title: item.title,
    images: item.images,
    action: item.created ? 'created' : 'updated',
  })));
}

seedImages()
  .catch((error) => {
    console.error('Image seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
