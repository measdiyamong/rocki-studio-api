const Category = require('../models/category.model');

exports.getAllCategories = async () => {
  return await Category.findAll();
};
