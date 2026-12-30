const HomepageBanner = require('../models/banner.model');

exports.getAllBanners = async () => {
  return await HomepageBanner.findAll();
};
