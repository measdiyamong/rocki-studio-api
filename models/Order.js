const { pool } = require('../config/db');

const toOrder = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    customer: {
      name: row.customer_name,
      email: row.customer_email,
      phone: row.customer_phone,
    },
    shippingAddress: {
      address: row.shipping_address,
      city: row.shipping_city,
      region: row.shipping_region,
      postalCode: row.shipping_postal_code,
    },
    subtotal: Number(row.subtotal),
    shipping: Number(row.shipping),
    total: Number(row.total),
    paymentMethod: row.payment_method,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const findById = async (id) => {
  const result = await pool.query('SELECT * FROM orders WHERE id = $1', [id]);
  return toOrder(result.rows[0]);
};

/**
 * Creates an order with its items inside a single transaction.
 * `items` must be pre-validated:
 * [{ productId, title, image, price, quantity, size, color }]
 */
const create = async ({ customer, shippingAddress, items, subtotal, shipping, total }) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const orderResult = await client.query(
      `INSERT INTO orders (
         customer_name, customer_email, customer_phone,
         shipping_address, shipping_city, shipping_region, shipping_postal_code,
         subtotal, shipping, total, payment_method
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'cash_on_delivery')
       RETURNING *`,
      [
        customer.name, customer.email, customer.phone,
        shippingAddress.address, shippingAddress.city, shippingAddress.region, shippingAddress.postalCode,
        subtotal, shipping, total,
      ],
    );
    const order = toOrder(orderResult.rows[0]);

    for (const item of items) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, title, image, price, quantity, size, color)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [order.id, item.productId, item.title, item.image, item.price, item.quantity, item.size ?? null, item.color ?? null],
      );
    }

    await client.query('COMMIT');
    return order;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

module.exports = { findById, create };
