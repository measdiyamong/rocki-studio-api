const bannerService = require('../services/banner.service');

exports.getBanners = async (req, res, next) => {
  try {
    const banners = await bannerService.getAllBanners();
    res.json(banners);
  } catch (error) {
    next(error);
  }
};
