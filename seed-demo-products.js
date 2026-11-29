require('dotenv').config();
const mongoose = require('mongoose');
const Product = require('./models/product.model');

const demoProducts = [
  {
    title: 'Rockie Heavyweight Logo Hoodie',
    price: 68,
    category: 'Hoodies',
    description: 'A relaxed heavyweight fleece hoodie with a clean embroidered chest mark.',
    image: 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Studio Boxy Graphic Tee',
    price: 32,
    category: 'T-Shirts',
    description: 'Soft cotton jersey with an easy boxy fit and original back graphic.',
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1562157873-818bc0726f68?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Everyday Utility Overshirt',
    price: 74,
    category: 'Jackets',
    description: 'A layer-ready cotton overshirt finished with utility pockets and matte buttons.',
    image: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Relaxed Cargo Trouser',
    price: 62,
    category: 'Trousers',
    description: 'Roomy everyday cargo trousers with adjustable hems and practical pockets.',
    image: 'https://images.unsplash.com/photo-1517438476312-10d79c077509?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'After Hours Zip Jacket',
    price: 89,
    category: 'Jackets',
    description: 'A versatile zip-through layer with a high collar and subtle tonal details.',
    image: 'https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1544923246-77307dd654cb?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Rockie Core Cap',
    price: 26,
    category: 'Accessories',
    description: 'An adjustable six-panel cap with a curved brim and understated logo stitch.',
    image: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1521369909029-2afed882baee?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Wide Leg Denim',
    price: 79,
    category: 'Denim',
    description: 'Structured midweight denim cut with a relaxed leg and classic five-pocket finish.',
    image: 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Essential Rib Beanie',
    price: 22,
    category: 'Accessories',
    description: 'A soft rib-knit beanie designed for a comfortable everyday fit.',
    image: 'https://images.unsplash.com/photo-1576871337622-98d48d1cf531?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1576871337632-b9aef4c17ab9?auto=format&fit=crop&w=900&q=85',
  },
];

async function seedDemoProducts() {
  if (!process.env.MONGO_URI) {
    throw new Error('MONGO_URI is not configured in the backend environment.');
  }

  await mongoose.connect(process.env.MONGO_URI);
  for (const product of demoProducts) {
    await Product.updateOne(
      { title: product.title },
      { $set: product },
      { upsert: true },
    );
  }

  console.log(`Seeded ${demoProducts.length} demo products.`);
}

seedDemoProducts()
  .catch(error => {
    console.error('Demo product seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });