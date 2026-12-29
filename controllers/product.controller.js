const productService = require('../services/product.service');
const imageStorageService = require('../services/imageStorageService');
const ProductImage = require('../models/productImage.model');
const Product = require('../models/product.model');

exports.getProducts = async (req, res, next) => {
  try {
    const products = await productService.getAllProducts();
    res.json(products);
  } catch (error) {
    next(error);
  }
};

exports.getProduct = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Not found' });
    res.json(product);
  } catch (error) {
    next(error);
  }
};

exports.createProduct = async (req, res, next) => {
  try {
    const product = await productService.createProduct(req.body);
    res.status(201).json(product);
  } catch (error) {
    next(error);
  }
};

exports.updateProduct = async (req, res, next) => {
  try {
    const product = await productService.updateProduct(req.params.id, req.body);
    if (!product) return res.status(404).json({ message: 'Not found' });
    res.json(product);
  } catch (error) {
    next(error);
  }
};

exports.deleteProduct = async (req, res, next) => {
  try {
    const product = await productService.getProductById(req.params.id);
    if (!product) return res.status(404).json({ message: 'Not found' });

    const deleted = await productService.deleteProduct(product.id);
    if (!deleted) return res.status(404).json({ message: 'Not found' });

    // product_images rows cascade with the product; clean up their blobs too.
    const images = product.images || [];
    await Promise.allSettled(
      images.map((image) => imageStorageService.deleteProductImage(image.imageUrl)),
    );

    res.json({ message: 'Deleted successfully' });
  } catch (error) {
    next(error);
  }
};

// POST /api/products/:id/images  (multipart field: "image", optional "isPrimary")
exports.uploadProductImage = async (req, res, next) => {
  let uploadedBlob = null;
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'No image file provided. Use the "image" form field.' });
    }

    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found.' });
    }

    uploadedBlob = await imageStorageService.uploadProductImage(req.file, product.id);

    const primaryFlag = String(req.body?.isPrimary ?? req.body?.is_primary ?? '').toLowerCase();
    const isPrimary = primaryFlag === 'true' || primaryFlag === '1';

    const image = await ProductImage.addImage({
      productId: Number(product.id),
      imageUrl: uploadedBlob.url,
      isPrimary,
    });

    if (!image) {
      await imageStorageService.deleteProductImage(uploadedBlob.url).catch((cleanupError) => {
        console.error('Failed to clean up uploaded image after missing product:', cleanupError.message);
      });
      return res.status(404).json({ message: 'Product not found.' });
    }

    res.status(201).json(image);
  } catch (error) {
    if (uploadedBlob?.url) {
      try {
        await imageStorageService.deleteProductImage(uploadedBlob.url);
      } catch (cleanupError) {
        console.error('Failed to roll back uploaded image:', cleanupError.message);
      }
    }
    next(error);
  }
};

// DELETE /api/products/:productId/images/:imageId
exports.deleteProductImage = async (req, res, next) => {
  try {
    const { productId, imageId } = req.params;
    const numericProductId = Number(productId);
    const numericImageId = Number(imageId);

    if (!Number.isInteger(numericProductId) || numericProductId < 1
      || !Number.isInteger(numericImageId) || numericImageId < 1) {
      return res.status(400).json({ message: 'Invalid product or image id.' });
    }

    const image = await ProductImage.findByIdAndProductId(numericImageId, numericProductId);
    if (!image) {
      return res.status(404).json({ message: 'Image not found for this product.' });
    }

    await imageStorageService.deleteProductImage(image.imageUrl);

    const deleted = await ProductImage.remove(numericImageId, numericProductId);
    if (!deleted) {
      return res.status(404).json({ message: 'Image not found for this product.' });
    }

    res.json({ message: 'Image deleted successfully', deletedImage: deleted });
  } catch (error) {
    next(error);
  }
};
