const express = require('express');
const router = express.Router();
const categoryController = require('../controllers/category.controller');

// Public route
router.get('/', categoryController.getCategories);

module.exports = router;
