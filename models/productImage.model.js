const { pool, query } = require('../config/db');

const toImage = (row) => {
  if (!row) return null;
  return {
    id: String(row.id),
    productId: String(row.product_id),
    imageUrl: row.image_url,
    isPrimary: row.is_primary,
    displayOrder: row.display_order,
    createdAt: row.created_at,
  };
};

const findByProductId = async (productId) => {
  const numericProductId = Number(productId);
  if (!Number.isInteger(numericProductId) || numericProductId < 1) return [];
  const result = await query(
    `SELECT * FROM product_images
     WHERE product_id = $1
     ORDER BY display_order ASC, id ASC`,
    [numericProductId],
  );
  return result.rows.map(toImage);
};

// Returns a Map of numeric productId -> ordered images array.
const findByProductIds = async (productIds) => {
  const numericIds = productIds
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  const imagesByProduct = new Map();
  if (!numericIds.length) return imagesByProduct;

  const result = await query(
    `SELECT * FROM product_images
     WHERE product_id = ANY($1::int[])
     ORDER BY product_id ASC, display_order ASC, id ASC`,
    [numericIds],
  );

  for (const row of result.rows) {
    const key = Number(row.product_id);
    if (!imagesByProduct.has(key)) imagesByProduct.set(key, []);
    imagesByProduct.get(key).push(toImage(row));
  }
  return imagesByProduct;
};

const findByIdAndProductId = async (imageId, productId) => {
  const numericImageId = Number(imageId);
  const numericProductId = Number(productId);
  if (!Number.isInteger(numericImageId) || numericImageId < 1) return null;
  if (!Number.isInteger(numericProductId) || numericProductId < 1) return null;

  const result = await query(
    'SELECT * FROM product_images WHERE id = $1 AND product_id = $2',
    [numericImageId, numericProductId],
  );
  return toImage(result.rows[0]);
};

// Adds an image to a product. The first image for a product becomes primary by default.
const addImage = async ({ productId, imageUrl, isPrimary = false }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Lock the product row so concurrent uploads for the same product are ordered safely.
    const productResult = await client.query(
      'SELECT id FROM products WHERE id = $1 FOR UPDATE',
      [productId],
    );
    if (!productResult.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }

    const stats = await client.query(
      `SELECT COALESCE(MAX(display_order), -1)::int + 1 AS next_order,
              COUNT(*)::int AS image_count
       FROM product_images
       WHERE product_id = $1`,
      [productId],
    );
    const nextOrder = stats.rows[0].next_order;
    const shouldBePrimary = isPrimary === true || stats.rows[0].image_count === 0;

    if (shouldBePrimary) {
      await client.query(
        'UPDATE product_images SET is_primary = FALSE WHERE product_id = $1 AND is_primary = TRUE',
        [productId],
      );
    }

    const inserted = await client.query(
      `INSERT INTO product_images (product_id, image_url, is_primary, display_order)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [productId, imageUrl, shouldBePrimary, nextOrder],
    );

    await client.query('COMMIT');
    return toImage(inserted.rows[0]);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

// Removes an image record. If it was primary, promotes the next ordered image.
const remove = async (imageId, productId) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT * FROM product_images WHERE id = $1 AND product_id = $2 FOR UPDATE',
      [imageId, productId],
    );
    if (!existing.rowCount) {
      await client.query('ROLLBACK');
      return null;
    }

    const image = toImage(existing.rows[0]);
    await client.query('DELETE FROM product_images WHERE id = $1', [imageId]);

    if (image.isPrimary) {
      await client.query(
        `UPDATE product_images
         SET is_primary = TRUE
         WHERE id = (
           SELECT id FROM product_images
           WHERE product_id = $1
           ORDER BY display_order ASC, id ASC
           LIMIT 1
         )`,
        [productId],
      );
    }

    await client.query('COMMIT');
    return image;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  findByProductId,
  findByProductIds,
  findByIdAndProductId,
  addImage,
  remove,
  toImage,
};