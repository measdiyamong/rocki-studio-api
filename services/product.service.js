const Product = require('../models/product.model');

exports.getAllProducts = async () => {
  return await Product.findAll();
};

exports.getProductById = async (id) => {
  return await Product.findById(id);
};

exports.createProduct = async (data) => {
  return await Product.create(data);
};

exports.updateProduct = async (id, data) => {
  return await Product.update(id, data);
};

exports.deleteProduct = async (id) => {
  return await Product.remove(id);
};
