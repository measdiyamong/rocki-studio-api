require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { put, list } = require('@vercel/blob');
const { pool, connectDB } = require('../config/db');
const { syncHomepageMedia } = require('./syncHomepageMedia');

// Folder with the organized product image sets.
const IMAGES_ROOT =
  process.env.LOCAL_PRODUCT_IMAGES_DIR || path.resolve('D:\\pic\\clothes_shop images');

// Homepage-only folders that are synced separately (not product folders).
const HOMEPAGE_MEDIA_FOLDERS = new Set(['category-homepage-pic', 'banner']);

// Optional metadata overrides for known products. Other folders get sensible defaults.
const PRODUCT_DETAILS = {
  'camel-wool-overcoat': {
    price: 189,
    colors: ['Camel'],
    material: '70% wool, 30% recycled polyester, brushed melton finish',
    care: 'Dry clean only. Steam lightly to remove creases.',
    description: 'A tailored single-breasted overcoat in warm camel wool with a relaxed shoulder and clean notch lapel.',
  },
  'taupe-wool-overshirt': {
    price: 129,
    colors: ['Taupe'],
    material: '60% wool, 40% recycled cotton brushed twill',
    care: 'Dry clean or hand wash cold. Dry flat away from direct heat.',
    description: 'A soft brushed-wool overshirt cut for layering, with patch pockets and a boxy everyday fit.',
  },
  'taupe-knit-polo-sweater': {
    price: 98,
    colors: ['Taupe'],
    material: '55% cotton, 45% merino wool fine gauge knit',
    care: 'Hand wash cold. Do not wring. Dry flat.',
    description: 'A relaxed knitted polo in taupe with a soft open collar and textured stitch detail.',
  },
  'beige-linen-shirt': {
    price: 79,
    colors: ['Beige'],
    material: '100% European linen, garment washed',
    care: 'Machine wash cold on gentle cycle. Line dry. Warm iron while slightly damp.',
    description: 'An airy beige linen shirt with a casual camp collar, chest pocket and relaxed drape.',
  },
  'black-denim-jacket': {
    price: 139,
    colors: ['Black'],
    material: '100% cotton rigid denim, 13 oz, washed black',
    care: 'Machine wash cold inside out. Do not tumble dry. Wash separately.',
    description: 'A classic trucker-style denim jacket in washed black with chest flap pockets and metal shank buttons.',
  },
  'espresso-double-breasted-blazer': {
    price: 199,
    colors: ['Espresso'],
    material: '68% wool, 30% recycled polyester, 2% elastane',
    care: 'Dry clean only. Steam lightly between wears.',
    description: 'A sharp double-breasted blazer in deep espresso with structured shoulders and a tailored waist.',
  },
  'forest-green-ribbed-polo': {
    price: 92,
    colors: ['Forest Green'],
    material: '70% cotton, 30% recycled wool rib knit',
    care: 'Hand wash cold. Dry flat away from direct heat.',
    description: 'A textured ribbed-knit polo in forest green with a clean open collar and relaxed fit.',
  },
  'grey-cable-knit-polo': {
    price: 108,
    colors: ['Grey'],
    material: '60% wool, 40% cotton cable knit',
    care: 'Hand wash cold. Dry flat. Do not tumble dry.',
    description: 'A soft grey cable-knit polo with a relaxed silhouette and classic textured detailing.',
  },
  'women-black-poplin-shirt': {
    price: 72,
    colors: ['Black'],
    material: '100% organic cotton poplin',
    care: 'Machine wash cold. Hang dry. Cool iron if needed.',
    description: 'A crisp black poplin shirt with a relaxed cut, curved hem and considered proportions.',
  },
  'women-gingham-midi-dress': {
    price: 118,
    colors: ['Gingham'],
    material: '100% cotton gingham seersucker',
    care: 'Machine wash cold on gentle cycle. Line dry.',
    description: 'A lightweight gingham midi dress with a fitted waist and softly gathered skirt.',
  },
  'women-navy-midi-skirt': {
    price: 89,
    colors: ['Navy'],
    material: '100% cotton twill',
    care: 'Machine wash cold. Do not tumble dry. Warm iron if needed.',
    description: 'A navy midi skirt with a clean waistband and fluid, easy drape for everyday wear.',
  },
  'women-taupe-crewneck-sweater': {
    price: 96,
    colors: ['Taupe'],
    material: '55% cotton, 45% merino wool knit',
    care: 'Hand wash cold. Dry flat.',
    description: 'A relaxed taupe crewneck sweater with a soft hand-feel and timeless everyday shape.',
  },
};

const slugToTitle = (slug) =>
  slug
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

// Canonical gallery order: model-front (primary) -> flat-lay -> walking -> back ->
// extra model shots (model-front-2, model-full, model-portrait, ...) -> detail-* sorted.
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

  const extras = [...byName.keys()]
    .filter((name) => !name.toLowerCase().startsWith('detail-'))
    .sort((a, b) => a.localeCompare(b));
  for (const name of extras) push(name);

  const details = [...byName.keys()]
    .filter((name) => name.toLowerCase().startsWith('detail-'))
    .sort((a, b) => a.localeCompare(b));
  for (const name of details) push(name);

  if (!ordered.includes('model-front.jpeg')) {
    throw new Error('model-front.jpeg is required to set the primary image.');
  }
  return ordered;
};

// Get every existing blob pathname in the store (paginated).
const listExistingBlobs = async () => {
  const byPathname = new Map();
  let cursor;
  do {
    const response = await list({ cursor, limit: 1000 });
    for (const blob of response.blobs) {
      byPathname.set(blob.pathname, blob.url);
    }
    cursor = response.cursor;
  } while (cursor);
  return byPathname;
};

const upsertProduct = async (client, meta, primaryUrl, hoverUrl) => {
  const existing = await client.query(
    `SELECT id, price, description, category, sizes, colors, material, care, popularity
     FROM products
     WHERE slug = $1 OR title = $2
     ORDER BY (slug = $1) DESC
     LIMIT 1`,
    [meta.slug, meta.title],
  );

  if (existing.rowCount) {
    const productId = existing.rows[0].id;
    await client.query(
      `UPDATE products
       SET slug = $1, title = $2, gender = $3, category = $4,
           image = $5, hover_image = $6, updated_at = NOW()
       WHERE id = $7`,
      [meta.slug, meta.title, meta.gender, meta.category, primaryUrl, hoverUrl, productId],
    );
    return { productId, created: false };
  }

  const inserted = await client.query(
    `INSERT INTO products
       (slug, title, price, description, category, image, hover_image, sizes, colors, gender, popularity, material, care)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id`,
    [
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
    ],
  );
  return { productId: inserted.rows[0].id, created: true };
};

// Insert missing image rows / update order & primary flags / remove stale rows,
// keeping one row per image_url and never duplicating on re-runs.
const upsertProductImages = async (client, productId, uploaded) => {
  const existingResult = await client.query(
    `SELECT id, image_url FROM product_images
     WHERE product_id = $1
     ORDER BY display_order ASC, id ASC`,
    [productId],
  );
  const existingRows = existingResult.rows;
  const usedIds = new Set();
  let inserted = 0;
  let updated = 0;

  // Clear primary flags first to avoid violating the one-primary-per-product index
  // while the desired rows are re-ordered.
  await client.query(
    'UPDATE product_images SET is_primary = FALSE WHERE product_id = $1 AND is_primary = TRUE',
    [productId],
  );

  for (let index = 0; index < uploaded.length; index += 1) {
    const item = uploaded[index];
    const displayOrder = index + 1;
    const isPrimary = item.filename === 'model-front.jpeg';

    const match = existingRows.find(
      (row) => row.image_url === item.url && !usedIds.has(row.id),
    );

    if (match) {
      usedIds.add(match.id);
      await client.query(
        `UPDATE product_images
         SET is_primary = $1, display_order = $2
         WHERE id = $3`,
        [isPrimary, displayOrder, match.id],
      );
      updated += 1;
    } else {
      const result = await client.query(
        `INSERT INTO product_images (product_id, image_url, is_primary, display_order)
         VALUES ($1, $2, $3, $4)
         RETURNING id`,
        [productId, item.url, isPrimary, displayOrder],
      );
      usedIds.add(result.rows[0].id);
      inserted += 1;
    }
  }

  // Remove stale or duplicate rows that are no longer part of this folder's gallery.
  const staleIds = existingRows
    .map((row) => row.id)
    .filter((id) => !usedIds.has(id));
  if (staleIds.length) {
    await client.query('DELETE FROM product_images WHERE id = ANY($1::int[])', [staleIds]);
  }

  return { inserted, updated, removed: staleIds.length };
};

async function seedImages() {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured in backend/.env');
  }
  if (!fs.existsSync(IMAGES_ROOT)) {
    throw new Error(`Local product images folder not found: ${IMAGES_ROOT}`);
  }

  await connectDB();

  console.log('Listing existing Vercel Blob pathnames...');
  const existingBlobs = await listExistingBlobs();
  console.log(`Found ${existingBlobs.size} existing blob(s) in the store.\n`);

  const folderNames = fs
    .readdirSync(IMAGES_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !HOMEPAGE_MEDIA_FOLDERS.has(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b));

  let totalFiles = 0;
  let totalUploaded = 0;
  let totalSkipped = 0;
  const summary = [];

  for (const slug of folderNames) {
    const folderPath = path.join(IMAGES_ROOT, slug);
    const files = orderFolderFiles(fs.readdirSync(folderPath));
    const isWomen = slug.startsWith('women-');
    const details = PRODUCT_DETAILS[slug] || {};
    const meta = {
      slug,
      title: slugToTitle(slug),
      gender: isWomen ? 'women' : 'men',
      category: isWomen ? 'Women' : 'Men',
      price: details.price ?? 89,
      description: details.description ?? `${slugToTitle(slug)} — part of the ROCKIE collection.`,
      sizes: ['S', 'M', 'L', 'XL'],
      colors: details.colors ?? ['Neutral'],
      popularity: details.popularity ?? 60,
      material: details.material ?? 'Premium cloth selected for everyday wear.',
      care: details.care ?? 'Follow the care label inside the garment.',
    };

    console.log(`${meta.title} (${slug}) — ${files.length} file(s), category: ${meta.category}`);

    // 1. Upload only images whose pathname is not already in Vercel Blob.
    const uploaded = [];
    let uploadedHere = 0;
    let skippedHere = 0;

    for (const filename of files) {
      const pathname = `products/${slug}/${filename}`;
      let url = existingBlobs.get(pathname);

      if (url) {
        skippedHere += 1;
      } else {
        const filePath = path.join(folderPath, filename);
        const buffer = fs.readFileSync(filePath);
        const blob = await put(pathname, buffer, {
          access: 'public',
          contentType: 'image/jpeg',
          addRandomSuffix: false,
        });
        url = blob.url;
        existingBlobs.set(pathname, url);
        uploadedHere += 1;
        console.log(`  ↑ uploaded ${pathname}`);
      }

      uploaded.push({ filename, url });
    }

    const primaryUrl = uploaded.find((item) => item.filename === 'model-front.jpeg').url;
    const hoverUrl = uploaded[1]?.url ?? null;

    // 2. Upsert product + upsert its ordered product_images without duplicates.
    const client = await pool.connect();
    let productId;
    let created;
    let imageStats;
    try {
      await client.query('BEGIN');
      ({ productId, created } = await upsertProduct(client, meta, primaryUrl, hoverUrl));
      imageStats = await upsertProductImages(client, productId, uploaded);
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    totalFiles += files.length;
    totalUploaded += uploadedHere;
    totalSkipped += skippedHere;

    console.log(
      `  ${created ? 'created' : 'updated'} #${productId}; blobs: ${uploadedHere} uploaded, ${skippedHere} already existed; ` +
      `images: ${imageStats.inserted} inserted, ${imageStats.updated} updated, ${imageStats.removed} removed`,
    );

    summary.push({
      id: productId,
      slug,
      title: meta.title,
      gender: meta.gender,
      category: meta.category,
      images: uploaded.length,
      action: created ? 'created' : 'updated',
    });
  }

  console.log(
    `\nDone. ${folderNames.length} product(s), ${totalFiles} image file(s) total: ` +
    `${totalUploaded} uploaded, ${totalSkipped} already existed in Vercel Blob.`,
  );
  console.table(summary);

  // 3. Sync homepage category tiles (Men, Women) and the 3 hero banners.
  console.log('\nSyncing homepage categories and banners...');
  const homepageSummary = await syncHomepageMedia({ connectDb: false });
  console.table([
    ...homepageSummary.categories.map((c) => ({
      type: 'category',
      id: c.id,
      slug: c.slug,
      title: c.name,
      order: c.displayOrder,
    })),
    ...homepageSummary.banners.map((b) => ({
      type: 'banner',
      id: b.id,
      slug: b.slug,
      title: b.title,
      order: b.displayOrder,
    })),
  ]);
}

seedImages()
  .catch((error) => {
    console.error('Image seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
