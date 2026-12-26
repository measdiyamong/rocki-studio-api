require('dotenv').config();
const { pool, connectDB } = require('./config/db');
const Product = require('./models/product.model');

const demoProducts = [
  {
    title: 'Rockie Heavyweight Logo Hoodie',
    price: 68,
    category: 'Hoodies',
    gender: 'men',
    popularity: 92,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Black', 'Heather Grey', 'Cream'],
    material: '80% cotton, 20% recycled polyester brushed fleece, 420 gsm',
    care: 'Machine wash cold at 30°C. Do not tumble dry. Iron on low heat. Do not dry clean.',
    description: 'A relaxed heavyweight fleece hoodie with a clean embroidered chest mark.',
    image: 'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1551488831-00ddcb6c6bd3?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Studio Boxy Graphic Tee',
    price: 32,
    category: 'T-Shirts',
    gender: 'unisex',
    popularity: 85,
    sizes: ['XS', 'S', 'M', 'L', 'XL'],
    colors: ['White', 'Black', 'Sand'],
    material: '100% organic cotton jersey, 240 gsm',
    care: 'Machine wash cold inside out with similar colours. Do not bleach. Do not tumble dry.',
    description: 'Soft cotton jersey with an easy boxy fit and original back graphic.',
    image: 'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1562157873-818bc0726f68?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Everyday Utility Overshirt',
    price: 74,
    category: 'Jackets',
    gender: 'men',
    popularity: 78,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Stone', 'Charcoal'],
    material: '100% cotton twill with matte corozo buttons',
    care: 'Machine wash at 30°C on a gentle cycle. Cool iron on the reverse.',
    description: 'A layer-ready cotton overshirt finished with utility pockets and matte buttons.',
    image: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Relaxed Cargo Trouser',
    price: 62,
    category: 'Trousers',
    gender: 'men',
    popularity: 64,
    sizes: ['S', 'M', 'L', 'XL'],
    colors: ['Olive', 'Black', 'Sand'],
    material: '98% cotton, 2% elastane stretch twill',
    care: 'Machine wash cold. Do not tumble dry. Warm iron if needed.',
    description: 'Roomy everyday cargo trousers with adjustable hems and practical pockets.',
    image: 'https://images.unsplash.com/photo-1517438476312-10d79c077509?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'After Hours Zip Jacket',
    price: 89,
    category: 'Jackets',
    gender: 'women',
    popularity: 88,
    sizes: ['XS', 'S', 'M', 'L'],
    colors: ['Black', 'Ivory'],
    material: 'Recycled polyester shell with soft brushed lining',
    care: 'Machine wash at 30°C on a gentle cycle. Do not tumble dry.',
    description: 'A versatile zip-through layer with a high collar and subtle tonal details.',
    image: 'https://images.unsplash.com/photo-1592878904946-b3cd8ae243d0?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1544923246-77307dd654cb?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Rockie Core Cap',
    price: 26,
    category: 'Accessories',
    gender: 'unisex',
    popularity: 58,
    sizes: ['One Size'],
    colors: ['Black', 'Navy', 'Sand'],
    material: '100% cotton twill with adjustable metal clasp',
    care: 'Spot clean only with a damp cloth.',
    description: 'An adjustable six-panel cap with a curved brim and understated logo stitch.',
    image: 'https://images.unsplash.com/photo-1588850561407-ed78c282e89b?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1521369909029-2afed882baee?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Wide Leg Denim',
    price: 79,
    category: 'Denim',
    gender: 'women',
    popularity: 90,
    sizes: ['XS', 'S', 'M', 'L'],
    colors: ['Indigo', 'Black'],
    material: '100% cotton rigid denim, 12 oz',
    care: 'Machine wash cold inside out. Do not tumble dry. Wash separately.',
    description: 'Structured midweight denim cut with a relaxed leg and classic five-pocket finish.',
    image: 'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&w=900&q=85',
  },
  {
    title: 'Essential Rib Beanie',
    price: 22,
    category: 'Accessories',
    gender: 'unisex',
    popularity: 52,
    sizes: ['One Size'],
    colors: ['Black', 'Cream', 'Stone'],
    material: '100% recycled wool blend, soft rib knit',
    care: 'Hand wash cold. Dry flat away from direct heat.',
    description: 'A soft rib-knit beanie designed for a comfortable everyday fit.',
    image: 'https://images.unsplash.com/photo-1576871337622-98d48d1cf531?auto=format&fit=crop&w=900&q=85',
    hoverImage: 'https://images.unsplash.com/photo-1576871337632-b9aef4c17ab9?auto=format&fit=crop&w=900&q=85',
  },
];

async function seedDemoProducts() {
  await connectDB();
  const existing = await Product.findAll();
  for (const product of demoProducts) {
    const match = existing.find((item) => item.title === product.title);
    if (match) {
      await Product.update(match.id, product);
    } else {
      await Product.create(product);
    }
  }

  console.log(`Seeded ${demoProducts.length} demo products.`);
}

seedDemoProducts()
  .catch((error) => {
    console.error('Demo product seeding failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
