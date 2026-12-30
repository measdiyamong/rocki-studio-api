require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/db');
const productRoutes = require('./routes/product.routes');
const categoryRoutes = require('./routes/category.routes');
const bannerRoutes = require('./routes/banner.routes');
const orderRoutes = require('./routes/order.routes');
const authRoutes = require('./routes/authRoutes');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');

const app = express();

// Define limiters FIRST
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many requests, please try again later.',
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many auth attempts, please try again later.',
});

// Then use them
const allowedOrigins = [
  process.env.CLIENT_URL,
  'http://localhost:4200',
  'http://127.0.0.1:4200',
].filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use('/api', limiter);

app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/banners', bannerRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/auth', authLimiter, authRoutes);

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// 404 handler
app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));

// Global error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  if (err.code === '23505') {
    return res.status(409).json({ message: 'A record with these details already exists.' });
  }
  if (err.code === '23503') {
    return res.status(400).json({ message: 'This record is still referenced by other data and cannot be changed.' });
  }
  if (err.code === '23502' || err.code === '23514' || err.code === '22P02') {
    return res.status(400).json({ message: 'Some of the submitted details are invalid.' });
  }
  res.status(err.status || 500).json({
    message: err.message || 'Internal server error.',
  });
});

const PORT = process.env.PORT || 5000;

connectDB()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to connect to PostgreSQL:', error.message);
    process.exit(1);
  });
