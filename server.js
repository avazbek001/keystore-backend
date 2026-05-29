const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// ========== DATABASE ==========


pool.connect((err) => {
  if (err) console.error('❌ DB xatosi:', err.message);
  else console.log('✅ PostgreSQL ulandi!');
});

const PORT = process.env.PORT || 5000;

// ========== MIDDLEWARE (ichki) ==========
const auth = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'Kirish talab qilinadi' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.userId = decoded.id;
    req.userRole = decoded.role;
    next();
  } catch {
    res.status(401).json({ error: 'Noto\'g\'ri token' });
  }
};

const adminOnly = (req, res, next) => {
  if (req.userRole !== 'admin') return res.status(403).json({ error: 'Admin huquqi kerak' });
  next();
};

// ========== TEST ==========
app.get('/api/test', (req, res) => {
  res.json({ message: 'Backend ishlayapti!' });
});

// ========== AUTH ==========
app.post('/api/register', async (req, res) => {
  try {
    const { name, email, password, phone, address } = req.body;
    const existing = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (existing.rows.length > 0) return res.status(400).json({ error: 'Email allaqachon ro\'yxatdan o\'tgan' });
    
    const hashedPassword = await bcrypt.hash(password, 10);
    const username = email.split('@')[0] + '_' + Date.now();
    const result = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, phone, address, role) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, name, email, phone, address, role`,
      [name, username, email, hashedPassword, phone || '', address || '', 'user']
    );
    const token = jwt.sign({ id: result.rows[0].id, role: result.rows[0].role }, process.env.JWT_SECRET);
    res.json({ token, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (result.rows.length === 0) return res.status(400).json({ error: 'Foydalanuvchi topilmadi' });
    const user = result.rows[0];
    const isValid = await bcrypt.compare(password, user.password_hash);
    if (!isValid) return res.status(400).json({ error: 'Parol noto\'g\'ri' });
    const token = jwt.sign({ id: user.id, role: user.role || 'user' }, process.env.JWT_SECRET);
    const { password_hash, ...userWithoutPassword } = user;
    res.json({ token, user: userWithoutPassword });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});


// ========== GET CURRENT USER ==========
app.get('/api/me', auth, async (req, res) => {
  try {
    console.log('User ID from token:', req.userId);
    
    const result = await pool.query(
      'SELECT id, name, email, phone, address, role, created_at FROM users WHERE id = $1',
      [req.userId]
    );
    
    console.log('Query result:', result.rows);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
    }
    
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error:', err);
    res.status(500).json({ error: err.message });
  }
});

// ========== PRODUCTS ==========
app.get('/api/products', async (req, res) => {
  try {
    const { category } = req.query;
    let query = 'SELECT * FROM products';
    if (category) query += ` WHERE category = '${category}'`;
    query += ' ORDER BY id';
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Mahsulot topilmadi' });
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/products', auth, adminOnly, async (req, res) => {
  try {
    const { name, description, price, stock, category, image } = req.body;
    const result = await pool.query(
      'INSERT INTO products (name, description, price, stock, category, image) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
      [name, description, price, stock, category, image]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/products/:id', auth, adminOnly, async (req, res) => {
  try {
    const { name, description, price, stock, category, image } = req.body;
    const result = await pool.query(
      'UPDATE products SET name=$1, description=$2, price=$3, stock=$4, category=$5, image=$6 WHERE id=$7 RETURNING *',
      [name, description, price, stock, category, image, req.params.id]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/products/:id', auth, adminOnly, async (req, res) => {
  try {
    await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
    res.json({ message: 'Mahsulot o\'chirildi' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== ORDERS ==========
app.post('/api/orders', auth, async (req, res) => {
  try {
    const { items, total, address, phone } = req.body;
    const orderResult = await pool.query(
      'INSERT INTO orders (user_id, total, address, phone, status) VALUES ($1, $2, $3, $4, $5) RETURNING id',
      [req.userId, total, address, phone, 'pending']
    );
    const orderId = orderResult.rows[0].id;
    for (const item of items) {
      await pool.query(
        'INSERT INTO order_items (order_id, product_id, name, price, quantity) VALUES ($1, $2, $3, $4, $5)',
        [orderId, item.id, item.name, item.price, item.quantity]
      );
    }
    res.json({ success: true, orderId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/orders', auth, async (req, res) => {
  try {
    const orders = await pool.query('SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC', [req.userId]);
    for (const order of orders.rows) {
      const items = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [order.id]);
      order.items = items.rows;
    }
    res.json(orders.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== ADMIN ==========
app.get('/api/admin/stats', auth, adminOnly, async (req, res) => {
  try {
    const totalOrders = await pool.query('SELECT COUNT(*) FROM orders');
    const totalProducts = await pool.query('SELECT COUNT(*) FROM products');
    const totalUsers = await pool.query("SELECT COUNT(*) FROM users WHERE role = 'user'");
    const revenue = await pool.query("SELECT COALESCE(SUM(total), 0) FROM orders WHERE status = 'delivered'");
    res.json({
      totalOrders: parseInt(totalOrders.rows[0].count),
      totalProducts: parseInt(totalProducts.rows[0].count),
      totalUsers: parseInt(totalUsers.rows[0].count),
      revenue: parseFloat(revenue.rows[0].coalesce)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/orders', auth, adminOnly, async (req, res) => {
  try {
    const orders = await pool.query(
      'SELECT o.*, u.name as user_name FROM orders o JOIN users u ON o.user_id = u.id ORDER BY o.created_at DESC'
    );
    for (const order of orders.rows) {
      const items = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [order.id]);
      order.items = items.rows;
    }
    res.json(orders.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/admin/orders/:id/status', auth, adminOnly, async (req, res) => {
  try {
    const { status } = req.body;
    await pool.query('UPDATE orders SET status = $1 WHERE id = $2', [status, req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/admin/users', auth, adminOnly, async (req, res) => {
  try {
    const users = await pool.query('SELECT id, name, email, phone, address, role, created_at FROM users ORDER BY id');
    res.json(users.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ========== START SERVER ==========
app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
  console.log(`📡 Network: http://${getLocalIp()}:${PORT}`);
});

// IP manzilni olish funksiyasi
function getLocalIp() {
  const { networkInterfaces } = require('os');
  const nets = networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}




// ========== ADMIN - FOYDALANUVCHINI O'CHIRISH ==========

// ========== ADMIN - FOYDALANUVCHINI O'CHIRISH ==========
app.delete('/api/admin/users/:id', auth, adminOnly, async (req, res) => {
  try {
    const userId = req.params.id;
    
    // O'zini o'chirayotganini tekshirish
    if (parseInt(userId) === req.userId) {
      return res.status(400).json({ error: 'O\'zingizni o\'chira olmaysiz!' });
    }
    
    // Avval bog'liq jadvallardan ma'lumotlarni o'chirish
    await pool.query('DELETE FROM bids WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM collections WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM saved_items WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM order_items WHERE order_id IN (SELECT id FROM orders WHERE user_id = $1)', [userId]);
    await pool.query('DELETE FROM orders WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM user_stats WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM user_socials WHERE user_id = $1', [userId]);
    await pool.query('DELETE FROM admin_logs WHERE admin_id = $1', [userId]);
    
    // Nihoyat foydalanuvchini o'chirish
    const result = await pool.query('DELETE FROM users WHERE id = $1 RETURNING id', [userId]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Foydalanuvchi topilmadi' });
    }
    
    res.json({ success: true, message: 'Foydalanuvchi o\'chirildi' });
  } catch (err) {
    console.error('Delete user error:', err);
    res.status(500).json({ error: err.message });
  }
});

// GET single product by ID
app.get('/api/products/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Mahsulot topilmadi' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});



const pool = new Pool({
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '1234',
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'uzgear',
});