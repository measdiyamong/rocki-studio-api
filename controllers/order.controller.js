const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/product.model');

exports.createOrder = async (req, res, next) => {
  try {
    const { customer, shippingAddress, items } = req.body;

    if (!customer?.name || !customer?.email || !customer?.phone ||
        !shippingAddress?.address || !shippingAddress?.city ||
        !shippingAddress?.region || !shippingAddress?.postalCode ||
        !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Complete the delivery details and add at least one item.' });
    }

    const quantities = new Map();
    for (const item of items) {
      if (!mongoose.isValidObjectId(item.productId) || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20) {
        return res.status(400).json({ message: 'One or more order items are invalid.' });
      }
      quantities.set(item.productId, (quantities.get(item.productId) || 0) + item.quantity);
    }

    const products = await Product.find({ _id: { $in: [...quantities.keys()] } });
    if (products.length !== quantities.size) {
      return res.status(400).json({ message: 'A product in this order is no longer available.' });
    }

    const orderItems = products.map(product => ({
      product: product._id,
      title: product.title,
      image: product.image || '',
      price: product.price,
      quantity: quantities.get(String(product._id)),
    }));
    const subtotal = orderItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const shipping = subtotal >= 100 ? 0 : 7.99;

    const order = await Order.create({
      customer,
      shippingAddress,
      items: orderItems,
      subtotal,
      shipping,
      total: subtotal + shipping,
      paymentMethod: 'cash_on_delivery',
    });

    return res.status(201).json({
      message: 'Order placed successfully.',
      order: { id: order.id, total: order.total, status: order.status },
    });
  } catch (error) {
    return next(error);
  }
};