const { query } = require('../config/db');

const toProduct = (row) => {
  if (!row) return null;
  return {
    _id: String(row.id),
    id: String(row.id),
    title: row.title,
    price: Number(row.price),
    description: row.description,
    category: row.category,
    image: row.image,
    hoverImage: row.hover_image,
    sizes: row.sizes ?? [],
    colors: row.colors ?? [],
    gender: row.gender ?? 'unisex',
    popularity: row.popularity ?? 0,
    material: row.material,
    care: row.care,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const findAll = async () => {
  const result = await query('SELECT * FROM products ORDER BY id ASC');
  return result.rows.map(toProduct);
};

const findById = async (id) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) return null;
  const result = await query('SELECT * FROM products WHERE id = $1', [numericId]);
  return toProduct(result.rows[0]);
};

const findByIds = async (ids) => {
  const numericIds = ids.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  if (!numericIds.length) return [];
  const placeholders = numericIds.map((_, index) => `$${index + 1}`).join(', ');
  const result = await query(`SELECT * FROM products WHERE id IN (${placeholders})`, numericIds);
  return result.rows.map(toProduct);
};

const create = async (data) => {
  const result = await query(
    `INSERT INTO products (title, price, description, category, image, hover_image, sizes, colors, gender, popularity, material, care)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING *`,
    [
      data.title,
      data.price,
      data.description ?? null,
      data.category ?? null,
      data.image ?? null,
      data.hoverImage ?? null,
      data.sizes ?? [],
      data.colors ?? [],
      data.gender ?? 'unisex',
      data.popularity ?? 0,
      data.material ?? null,
      data.care ?? null,
    ],
  );
  return toProduct(result.rows[0]);
};

const update = async (id, data) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) return null;
  const existing = await findById(numericId);
  if (!existing) return null;

  const result = await query(
    `UPDATE products
     SET title = $1, price = $2, description = $3, category = $4, image = $5, hover_image = $6,
         sizes = $7, colors = $8, gender = $9, popularity = $10, material = $11, care = $12,
         updated_at = NOW()
     WHERE id = $13
     RETURNING *`,
    [
      data.title ?? existing.title,
      data.price ?? existing.price,
      data.description ?? existing.description,
      data.category ?? existing.category,
      data.image ?? existing.image,
      data.hoverImage ?? existing.hoverImage,
      data.sizes ?? existing.sizes,
      data.colors ?? existing.colors,
      data.gender ?? existing.gender,
      data.popularity ?? existing.popularity,
      data.material ?? existing.material,
      data.care ?? existing.care,
      numericId,
    ],
  );
  return toProduct(result.rows[0]);
};

const remove = async (id) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) return false;
  const result = await query('DELETE FROM products WHERE id = $1', [numericId]);
  return result.rowCount > 0;
};

module.exports = { findAll, findById, findByIds, create, update, remove, toProduct };
