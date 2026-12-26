const Order = require('../models/Order');
const Product = require('../models/product.model');

const parseProductId = (value) => {
  const id = Number(value);
  if (!/^\d+$/.test(String(value ?? '')) || !Number.isInteger(id) || id < 1) return null;
  return id;
};

const cleanVariant = (value, maxLength) => {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().slice(0, maxLength);
  return cleaned || null;
};

exports.createOrder = async (req, res, next) => {
  try {
    const { customer, shippingAddress, items } = req.body;

    if (!customer?.name || !customer?.email || !customer?.phone ||
        !shippingAddress?.address || !shippingAddress?.city ||
        !shippingAddress?.region || !shippingAddress?.postalCode ||
        !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Complete the delivery details and add at least one item.' });
    }

    const requestedItems = [];
    for (const item of items) {
      const productId = parseProductId(item.productId);
      if (!productId || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        return res.status(400).json({ message: 'One or more order items are invalid.' });
      }
      requestedItems.push({
        productId,
        quantity: item.quantity,
        size: cleanVariant(item.size, 20),
        color: cleanVariant(item.color, 40),
      });
    }

    const productIds = [...new Set(requestedItems.map(item => item.productId))];
    const products = await Product.findByIds(productIds);
    if (products.length !== productIds.length) {
      return res.status(400).json({ message: 'A product in this order is no longer available.' });
    }

    const productMap = new Map(products.map(product => [Number(product.id), product]));
    const orderItems = requestedItems.map(item => {
      const product = productMap.get(item.productId);
      return {
        productId: item.productId,
        title: product.title,
        image: product.image || '',
        price: product.price,
        quantity: item.quantity,
        size: item.size,
        color: item.color,
      };
    });

    const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const shipping = subtotal >= 100 ? 0 : 7.99;

    const order = await Order.create({
      customer,
      shippingAddress,
      items: orderItems,
      subtotal,
      shipping,
      total: subtotal + shipping,
    });

    return res.status(201).json({
      message: 'Order placed successfully.',
      order: { id: order.id, total: order.total, status: order.status },
    });
  } catch (error) {
    return next(error);
  }
};
