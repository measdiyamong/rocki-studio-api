const express = require('express');
const router = express.Router();
const productController = require('../controllers/product.controller');
const { protect, restrictTo } = require('../middleware/authMiddleware');
const { uploadProductImage } = require('../middleware/upload');

// Public routes
router.get('/', productController.getProducts);
router.get('/:id', productController.getProduct);

// Admin-only routes
router.post('/', protect, restrictTo('admin'), productController.createProduct);
router.put('/:id', protect, restrictTo('admin'), productController.updateProduct);
router.post(
  '/:id/images',
  protect,
  restrictTo('admin'),
  uploadProductImage,
  productController.uploadProductImage,
);
router.delete(
  '/:productId/images/:imageId',
  protect,
  restrictTo('admin'),
  productController.deleteProductImage,
);
router.delete('/:id', protect, restrictTo('admin'), productController.deleteProduct);

module.exports = router;
