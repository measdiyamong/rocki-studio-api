require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });
const fs = require('fs');
const path = require('path');
const { put, list, del } = require('@vercel/blob');
const { pool, connectDB } = require('../config/db');
const Category = require('../models/category.model');
const HomepageBanner = require('../models/banner.model');

// Folder with the organized product and homepage image sets.
const IMAGES_ROOT =
  process.env.LOCAL_PRODUCT_IMAGES_DIR || path.resolve('D:\\pic\\clothes_shop images');

// Homepage category tiles and hero banners live alongside the product folders.
const CATEGORY_IMAGES_DIR = path.join(IMAGES_ROOT, 'category-homepage-pic');
const BANNER_IMAGES_DIR = path.join(IMAGES_ROOT, 'banner');

// Only these two category cards stay active on the homepage.
const HOMEPAGE_CATEGORIES = [
  { filename: 'men.jpeg', name: 'Men', slug: 'men', displayOrder: 1 },
  { filename: 'women.jpeg', name: 'Women', slug: 'women', displayOrder: 2 },
];

// Ordered hero banner slides shown in the homepage carousel.
const HOMEPAGE_BANNERS = [
  {
    filename: 'hero-leather-jacket.jpeg',
    title: 'The Leather Jacket',
    slug: 'leather-jacket',
    displayOrder: 1,
  },
  {
    filename: 'hero-knit-quarter-zip.jpeg',
    title: 'The Knit Quarter-Zip',
    slug: 'knit-quarter-zip',
    displayOrder: 2,
  },
  {
    filename: 'hero-lounge-essentials.jpeg',
    title: 'Lounge Essentials',
    slug: 'lounge-essentials',
    displayOrder: 3,
  },
];

// List every blob under a prefix (paginated) so stale files can be removed.
const listBlobsByPrefix = async (prefix) => {
  const blobs = [];
  let cursor;
  do {
    const response = await list({ prefix, cursor, limit: 1000 });
    blobs.push(...response.blobs);
    cursor = response.cursor;
  } while (cursor);
  return blobs;
};

// Upload a local file to an exact public Blob pathname, overwriting on re-runs.
const uploadExactPath = async (pathname, filePath) => {
  const buffer = fs.readFileSync(filePath);
  return put(pathname, buffer, {
    access: 'public',
    contentType: 'image/jpeg',
    addRandomSuffix: false,
    allowOverwrite: true,
  });
};

const requireSourceFile = (directory, filename) => {
  const filePath = path.join(directory, filename);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Source image not found: ${filePath}`);
  }
  return filePath;
};

/**
 * Sync homepage categories and hero banners to Vercel Blob + PostgreSQL.
 * Uploads overwrite the canonical pathnames, upserts DB rows, then removes
 * stale blob files and stale database rows that are no longer active.
 */
const syncHomepageMedia = async ({ connectDb = true } = {}) => {
  if (!process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('BLOB_READ_WRITE_TOKEN is not configured in backend/.env');
  }

  if (connectDb) {
    await connectDB();
  }

  const summary = {
    categories: [],
    banners: [],
    deletedCategoryBlobs: [],
    deletedBannerBlobs: [],
    removedCategories: [],
    removedBanners: [],
  };

  // 1. Categories: upload men.jpeg + women.jpeg, upsert rows, clean stale data.
  console.log('Syncing homepage categories...');
  for (const def of HOMEPAGE_CATEGORIES) {
    const filePath = requireSourceFile(CATEGORY_IMAGES_DIR, def.filename);
    const pathname = `categories/${def.filename}`;
    const blob = await uploadExactPath(pathname, filePath);
    const saved = await Category.upsert({
      name: def.name,
      slug: def.slug,
      imageUrl: blob.url,
      displayOrder: def.displayOrder,
    });
    summary.categories.push(saved);
    console.log(`  ↑ ${pathname} -> ${blob.url}`);
    console.log(`  ${saved.name} (${saved.slug}) -> category #${saved.id}, order ${saved.displayOrder}`);
  }

  const allowedCategoryPathnames = new Set(
    HOMEPAGE_CATEGORIES.map((def) => `categories/${def.filename}`),
  );
  const categoryBlobs = await listBlobsByPrefix('categories/');
  for (const blob of categoryBlobs) {
    if (allowedCategoryPathnames.has(blob.pathname)) continue;
    await del(blob.url);
    summary.deletedCategoryBlobs.push(blob.pathname);
    console.log(`  ✕ deleted stale category blob ${blob.pathname}`);
  }

  const removedCategories = await Category.removeOtherSlugs(
    HOMEPAGE_CATEGORIES.map((def) => def.slug),
  );
  summary.removedCategories = removedCategories;
  for (const removed of removedCategories) {
    console.log(`  ✕ removed stale category row #${removed.id} (${removed.slug})`);
  }

  // 2. Hero banners: upload the 3 ordered slides, upsert rows, clean stale data.
  console.log('\nSyncing homepage banners...');
  for (const def of HOMEPAGE_BANNERS) {
    const filePath = requireSourceFile(BANNER_IMAGES_DIR, def.filename);
    const pathname = `banners/${def.filename}`;
    const blob = await uploadExactPath(pathname, filePath);
    const saved = await HomepageBanner.upsert({
      title: def.title,
      slug: def.slug,
      imageUrl: blob.url,
      displayOrder: def.displayOrder,
    });
    summary.banners.push(saved);
    console.log(`  ↑ ${pathname} -> ${blob.url}`);
    console.log(`  ${saved.title} (${saved.slug}) -> banner #${saved.id}, order ${saved.displayOrder}`);
  }

  const allowedBannerPathnames = new Set(
    HOMEPAGE_BANNERS.map((def) => `banners/${def.filename}`),
  );
  const bannerBlobs = await listBlobsByPrefix('banners/');
  for (const blob of bannerBlobs) {
    if (allowedBannerPathnames.has(blob.pathname)) continue;
    await del(blob.url);
    summary.deletedBannerBlobs.push(blob.pathname);
    console.log(`  ✕ deleted stale banner blob ${blob.pathname}`);
  }

  const removedBanners = await HomepageBanner.removeOtherSlugs(
    HOMEPAGE_BANNERS.map((def) => def.slug),
  );
  summary.removedBanners = removedBanners;
  for (const removed of removedBanners) {
    console.log(`  ✕ removed stale banner row #${removed.id} (${removed.slug})`);
  }

  return summary;
};

if (require.main === module) {
  syncHomepageMedia()
    .then((summary) => {
      console.log('\nHomepage media sync complete.');
      console.table([
        ...summary.categories.map((c) => ({
          type: 'category',
          id: c.id,
          slug: c.slug,
          title: c.name,
          order: c.displayOrder,
          imageUrl: c.imageUrl,
        })),
        ...summary.banners.map((b) => ({
          type: 'banner',
          id: b.id,
          slug: b.slug,
          title: b.title,
          order: b.displayOrder,
          imageUrl: b.imageUrl,
        })),
      ]);
      console.log(
        `Deleted stale category blobs: ${summary.deletedCategoryBlobs.length}; ` +
        `stale banner blobs: ${summary.deletedBannerBlobs.length}; ` +
        `stale category rows: ${summary.removedCategories.length}; ` +
        `stale banner rows: ${summary.removedBanners.length}.`,
      );
    })
    .catch((error) => {
      console.error('Homepage media sync failed:', error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await pool.end();
    });
}

module.exports = {
  syncHomepageMedia,
  HOMEPAGE_CATEGORIES,
  HOMEPAGE_BANNERS,
  CATEGORY_IMAGES_DIR,
  BANNER_IMAGES_DIR,
};
