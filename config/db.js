const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not configured in the backend environment.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
});

pool.on('error', (error) => {
  console.error('Unexpected PostgreSQL pool error:', error.message);
});

const query = (text, params) => pool.query(text, params);

const createSchema = async () => {
  await query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      name VARCHAR(50) NOT NULL,
      email VARCHAR(255) NOT NULL UNIQUE,
      password VARCHAR(255) NOT NULL,
      role VARCHAR(20) NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
      is_verified BOOLEAN NOT NULL DEFAULT FALSE,
      email_verification_token VARCHAR(255),
      email_verification_expires TIMESTAMPTZ,
      reset_password_token VARCHAR(255),
      reset_password_expires TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user_id ON refresh_tokens(user_id);
    CREATE INDEX IF NOT EXISTS idx_refresh_tokens_token ON refresh_tokens(token);

    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      title VARCHAR(255) NOT NULL UNIQUE,
      price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
      description TEXT,
      category VARCHAR(100),
      image TEXT,
      hover_image TEXT,
      sizes TEXT[] NOT NULL DEFAULT '{}',
      colors TEXT[] NOT NULL DEFAULT '{}',
      gender VARCHAR(20) NOT NULL DEFAULT 'unisex',
      popularity INTEGER NOT NULL DEFAULT 0,
      material TEXT,
      care TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE products ADD COLUMN IF NOT EXISTS sizes TEXT[] NOT NULL DEFAULT '{}';
    ALTER TABLE products ADD COLUMN IF NOT EXISTS colors TEXT[] NOT NULL DEFAULT '{}';
    ALTER TABLE products ADD COLUMN IF NOT EXISTS gender VARCHAR(20) NOT NULL DEFAULT 'unisex';
    ALTER TABLE products ADD COLUMN IF NOT EXISTS popularity INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE products ADD COLUMN IF NOT EXISTS material TEXT;
    ALTER TABLE products ADD COLUMN IF NOT EXISTS care TEXT;
    ALTER TABLE products ADD COLUMN IF NOT EXISTS slug VARCHAR(180);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_products_slug ON products(slug);

    CREATE TABLE IF NOT EXISTS product_images (
      id SERIAL PRIMARY KEY,
      product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      is_primary BOOLEAN NOT NULL DEFAULT FALSE,
      display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_product_images_product_order
      ON product_images(product_id, display_order);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_product_images_one_primary
      ON product_images(product_id) WHERE is_primary = TRUE;

    CREATE TABLE IF NOT EXISTS categories (
      id SERIAL PRIMARY KEY,
      name VARCHAR(100) NOT NULL,
      slug VARCHAR(120) NOT NULL UNIQUE,
      image_url TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_categories_display_order
      ON categories(display_order, id);

    CREATE TABLE IF NOT EXISTS homepage_banners (
      id SERIAL PRIMARY KEY,
      title VARCHAR(160) NOT NULL,
      slug VARCHAR(160) NOT NULL UNIQUE,
      image_url TEXT NOT NULL,
      display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE INDEX IF NOT EXISTS idx_homepage_banners_display_order
      ON homepage_banners(display_order, id);

    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer_name VARCHAR(100) NOT NULL,
      customer_email VARCHAR(255) NOT NULL,
      customer_phone VARCHAR(30) NOT NULL,
      shipping_address VARCHAR(200) NOT NULL,
      shipping_city VARCHAR(100) NOT NULL,
      shipping_region VARCHAR(100) NOT NULL,
      shipping_postal_code VARCHAR(20) NOT NULL,
      subtotal NUMERIC(10, 2) NOT NULL CHECK (subtotal >= 0),
      shipping NUMERIC(10, 2) NOT NULL CHECK (shipping >= 0),
      total NUMERIC(10, 2) NOT NULL CHECK (total >= 0),
      payment_method VARCHAR(30) NOT NULL DEFAULT 'cash_on_delivery'
        CHECK (payment_method IN ('cash_on_delivery')),
      status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id SERIAL PRIMARY KEY,
      order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id INTEGER NOT NULL REFERENCES products(id),
      title VARCHAR(255) NOT NULL,
      image TEXT NOT NULL DEFAULT '',
      price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
      quantity INTEGER NOT NULL CHECK (quantity >= 1),
      size VARCHAR(20),
      color VARCHAR(40)
    );

    ALTER TABLE order_items ADD COLUMN IF NOT EXISTS size VARCHAR(20);
    ALTER TABLE order_items ADD COLUMN IF NOT EXISTS color VARCHAR(40);

    CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
  `);
};

const connectDB = async () => {
  await query('SELECT 1');
  await createSchema();
  console.log('PostgreSQL Connected');
};

module.exports = { pool, query, connectDB, createSchema };
