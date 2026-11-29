import express from 'express';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import products from './public/data/products.json' with { type: 'json' };
import gifts from './public/data/gifts.json' with { type: 'json' };
import config from './public/data/config.json' with { type: 'json' };

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const DATA = process.env.DATA_DIR || (process.env.VERCEL ? '/tmp/bleu-data' : path.join(ROOT, 'data'));
const PORT = process.env.PORT || 3000;
const ADMIN_KEY = process.env.ADMIN_KEY || '';

const readJSON = async (file, fallback) => {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return fallback; }
};

// Tiny JSON-file database with a write queue so concurrent orders never clobber each other
let queue = Promise.resolve();
const db = {
  file: name => path.join(DATA, `${name}.json`),
  all: name => readJSON(db.file(name), []),
  push(name, record) {
    queue = queue.then(async () => {
      if (!existsSync(DATA)) await mkdir(DATA, { recursive: true });
      const rows = await db.all(name);
      rows.push(record);
      await writeFile(db.file(name), JSON.stringify(rows, null, 2));
    });
    return queue;
  }
};

// Static imports so serverless bundlers always include the catalogue
const CATALOG = { products, gifts, config };
const catalog = async () => CATALOG;

// Simple per-IP rate limit for write endpoints
const hits = new Map();
const limit = (max, windowMs) => (req, res, next) => {
  const now = Date.now(), key = req.ip + req.path;
  const h = (hits.get(key) || []).filter(t => now - t < windowMs);
  if (h.length >= max) return res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
  h.push(now); hits.set(key, h); next();
};

const clean = (v, max = 200) => String(v ?? '').replace(/[<>]/g, '').trim().slice(0, max);
const PHONE_RE = /^(\+92|0092|92|0)?3\d{9}$/;
const PAYMENTS = ['cod', 'jazzcash', 'easypaisa', 'bank'];

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '50kb' }));
app.use((req, res, next) => {
  res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'X-Frame-Options': 'SAMEORIGIN' });
  next();
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/api/products', async (req, res) => {
  const { products, gifts } = await catalog();
  res.json({ products, gifts });
});

app.post('/api/orders', limit(10, 10 * 60 * 1000), async (req, res) => {
  const { customer = {}, payment, items } = req.body || {};
  const c = {
    name: clean(customer.name, 80),
    phone: clean(customer.phone, 20).replace(/[\s-]/g, ''),
    email: clean(customer.email, 120),
    city: clean(customer.city, 60),
    postal: clean(customer.postal, 10),
    address: clean(customer.address, 300)
  };
  const errors = [];
  if (c.name.length < 3) errors.push('name');
  if (!PHONE_RE.test(c.phone)) errors.push('phone');
  if (!c.city) errors.push('city');
  if (c.address.length < 8) errors.push('address');
  if (c.email && !/^\S+@\S+\.\S+$/.test(c.email)) errors.push('email');
  if (!PAYMENTS.includes(payment)) errors.push('payment');
  if (!Array.isArray(items) || !items.length || items.length > 30) errors.push('items');
  if (errors.length) return res.status(400).json({ error: `Please check: ${errors.join(', ')}` });

  // Prices are always recalculated on the server; client totals are never trusted
  const { products, gifts, config } = await catalog();
  const lines = [];
  for (const it of items) {
    const qty = Math.floor(Number(it.qty));
    if (!(qty >= 1 && qty <= 20)) return res.status(400).json({ error: 'Invalid quantity' });
    const p = products.find(x => x.id === it.id);
    const g = gifts.find(x => x.id === it.id);
    if (p && (it.size === '50' || it.size === '100')) {
      const unit = it.size === '50' ? p.price50 : p.price100;
      lines.push({ id: p.id, name: p.name, size: `${it.size}ml`, qty, unit, total: unit * qty });
    } else if (g) {
      lines.push({ id: g.id, name: g.name, size: 'set', qty, unit: g.price, total: g.price * qty });
    } else {
      return res.status(400).json({ error: 'A product in your bag is no longer available' });
    }
  }
  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const delivery = subtotal >= config.freeDeliveryOver ? 0 : config.deliveryFee;
  const orderId = 'BS-' + crypto.randomBytes(3).toString('hex').toUpperCase();
  const order = {
    orderId, createdAt: new Date().toISOString(), status: 'pending',
    customer: c, payment, lines, subtotal, delivery, total: subtotal + delivery
  };
  try {
    await db.push('orders', order);
  } catch (err) {
    console.error('Order save failed', err);
    return res.status(500).json({ error: 'Could not save your order. Please order on WhatsApp.' });
  }
  console.log(`New order ${orderId} · ${c.name} · ${c.city} · Rs ${order.total}`);
  res.status(201).json({ orderId, total: order.total });
});

app.post('/api/subscribe', limit(5, 10 * 60 * 1000), async (req, res) => {
  const email = clean(req.body?.email, 120).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) return res.status(400).json({ error: 'Please enter a valid email.' });
  const subs = await db.all('subscribers');
  if (!subs.some(s => s.email === email)) await db.push('subscribers', { email, at: new Date().toISOString() });
  res.json({ ok: true });
});

// Admin: GET /api/orders with header "x-admin-key: <ADMIN_KEY>"
app.get('/api/orders', async (req, res) => {
  const key = req.get('x-admin-key') || '';
  const ok = ADMIN_KEY && key.length === ADMIN_KEY.length &&
    crypto.timingSafeEqual(Buffer.from(key), Buffer.from(ADMIN_KEY));
  if (!ok) return res.status(401).json({ error: 'Unauthorized' });
  res.json((await db.all('orders')).reverse());
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));
app.use(express.static(PUBLIC, { extensions: ['html'], maxAge: '1h' }));
app.use((req, res) => res.status(404).sendFile(path.join(PUBLIC, 'index.html')));

if (process.env.VERCEL !== '1') {
  app.listen(PORT, () => console.log(`Bleu Scents running on http://localhost:${PORT}`));
}
export default app;
