const { query } = require('../config/db');
const ProductImage = require('./productImage.model');

const toProduct = (row) => {
  if (!row) return null;
  return {
    _id: String(row.id),
    id: String(row.id),
    slug: row.slug ?? null,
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
    images: [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const withImages = (product, images) => {
  const orderedImages = images ?? [];
  const primaryImage = orderedImages.find((image) => image.isPrimary) || orderedImages[0];
  return {
    ...product,
    // Keep a usable main image even for products that only have uploaded images.
    image: product.image || primaryImage?.imageUrl || null,
    images: orderedImages,
  };
};

const findAll = async () => {
  const result = await query('SELECT * FROM products ORDER BY id ASC');
  const products = result.rows.map(toProduct);
  const imagesByProduct = await ProductImage.findByProductIds(products.map((product) => product.id));
  return products.map((product) => withImages(product, imagesByProduct.get(Number(product.id))));
};

const findById = async (id) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) return null;
  const result = await query('SELECT * FROM products WHERE id = $1', [numericId]);
  const product = toProduct(result.rows[0]);
  if (!product) return null;
  return withImages(product, await ProductImage.findByProductId(numericId));
};

const findByIds = async (ids) => {
  const numericIds = ids.map(Number).filter((id) => Number.isInteger(id) && id > 0);
  if (!numericIds.length) return [];
  const placeholders = numericIds.map((_, index) => `$${index + 1}`).join(', ');
  const result = await query(`SELECT * FROM products WHERE id IN (${placeholders})`, numericIds);
  const products = result.rows.map(toProduct);
  const imagesByProduct = await ProductImage.findByProductIds(products.map((product) => product.id));
  return products.map((product) => withImages(product, imagesByProduct.get(Number(product.id))));
};

const create = async (data) => {
  const result = await query(
    `INSERT INTO products (slug, title, price, description, category, image, hover_image, sizes, colors, gender, popularity, material, care)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING *`,
    [
      data.slug ?? null,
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
  const product = toProduct(result.rows[0]);
  return { ...product, images: await ProductImage.findByProductId(product.id) };
};

const update = async (id, data) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) return null;
  const existing = await findById(numericId);
  if (!existing) return null;

  const result = await query(
    `UPDATE products
     SET slug = $1, title = $2, price = $3, description = $4, category = $5, image = $6, hover_image = $7,
         sizes = $8, colors = $9, gender = $10, popularity = $11, material = $12, care = $13,
         updated_at = NOW()
     WHERE id = $14
     RETURNING *`,
    [
      data.slug ?? existing.slug,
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
  const updated = toProduct(result.rows[0]);
  return { ...updated, images: await ProductImage.findByProductId(updated.id) };
};

const remove = async (id) => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId < 1) return false;
  const result = await query('DELETE FROM products WHERE id = $1', [numericId]);
  return result.rowCount > 0;
};

module.exports = { findAll, findById, findByIds, create, update, remove, toProduct };
