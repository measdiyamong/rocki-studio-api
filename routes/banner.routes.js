const express = require('express');
const router = express.Router();
const bannerController = require('../controllers/banner.controller');

// Public route
router.get('/', bannerController.getBanners);

module.exports = router;
