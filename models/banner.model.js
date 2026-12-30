const { query } = require('../config/db');

const toBanner = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    title: row.title,
    slug: row.slug,
    imageUrl: row.image_url,
    displayOrder: row.display_order,
  };
};

const findAll = async () => {
  const result = await query(
    'SELECT * FROM homepage_banners ORDER BY display_order ASC, id ASC',
  );
  return result.rows.map(toBanner);
};

const upsert = async ({ title, slug, imageUrl, displayOrder }) => {
  const result = await query(
    `INSERT INTO homepage_banners (title, slug, image_url, display_order)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (slug) DO UPDATE
       SET title = EXCLUDED.title,
           image_url = EXCLUDED.image_url,
           display_order = EXCLUDED.display_order,
           updated_at = NOW()
     RETURNING *`,
    [title, slug, imageUrl, displayOrder],
  );
  return toBanner(result.rows[0]);
};

const removeOtherSlugs = async (slugs) => {
  const result = await query(
    'DELETE FROM homepage_banners WHERE NOT (slug = ANY($1::text[])) RETURNING id, slug, title',
    [slugs],
  );
  return result.rows;
};

module.exports = { findAll, upsert, removeOtherSlugs, toBanner };
