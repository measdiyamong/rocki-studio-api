const { query } = require('../config/db');

const toCategory = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    name: row.name,
    slug: row.slug,
    imageUrl: row.image_url,
    displayOrder: row.display_order,
  };
};

const findAll = async () => {
  const result = await query(
    'SELECT * FROM categories ORDER BY display_order ASC, id ASC',
  );
  return result.rows.map(toCategory);
};

const upsert = async ({ name, slug, imageUrl, displayOrder }) => {
  const result = await query(
    `INSERT INTO categories (name, slug, image_url, display_order)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (slug) DO UPDATE
       SET name = EXCLUDED.name,
           image_url = EXCLUDED.image_url,
           display_order = EXCLUDED.display_order,
           updated_at = NOW()
     RETURNING *`,
    [name, slug, imageUrl, displayOrder],
  );
  return toCategory(result.rows[0]);
};

const removeOtherSlugs = async (slugs) => {
  const result = await query(
    'DELETE FROM categories WHERE NOT (slug = ANY($1::text[])) RETURNING id, slug, name',
    [slugs],
  );
  return result.rows;
};

module.exports = { findAll, upsert, removeOtherSlugs, toCategory };
