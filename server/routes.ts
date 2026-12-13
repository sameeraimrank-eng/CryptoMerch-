import express from 'express';
import { getDb } from './db.ts';
import {
  attachAuthOptional,
  hashPassword,
  requireAdmin,
  requireAuth,
  signToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth.ts';

function isValidImageUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('svg:')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getDateBoundsDefault(): { from: string; to: string } {
  const toDate = new Date();
  const fromDate = new Date();
  fromDate.setUTCDate(fromDate.getUTCDate() - 29);
  return {
    from: fromDate.toISOString().slice(0, 10),
    to: toDate.toISOString().slice(0, 10),
  };
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val);
}

export function createApiRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '1mb' }));

  // ============================================================================
  // AUTHENTICATION ROUTES
  // ============================================================================

  router.get('/auth/me', attachAuthOptional, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get() as
      | { id: number }
      | undefined;

    res.json({
      user: req.authUser ?? null,
      adminConfigured: Boolean(adminRow),
    });
  });

  router.post('/auth/register', (req, res) => {
    const { full_name, username, email, password, confirm_password } = req.body ?? {};

    if (
      typeof full_name !== 'string' ||
      typeof username !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      typeof confirm_password !== 'string'
    ) {
      res.status(400).json({ error: 'All registration fields are required.' });
      return;
    }

    const cleanName = full_name.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!/^[a-z0-9_]{3,32}$/.test(cleanUsername)) {
      res.status(400).json({ error: 'Username must be 3–32 characters (letters, numbers, underscores).' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (password !== confirm_password) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }

    const db = getDb();
    const existing = db
      .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
      .get(cleanUsername, cleanEmail) as { id: number } | undefined;

    if (existing) {
      res.status(409).json({ error: 'An account with this username or email already exists.' });
      return;
    }

    const passwordHash = hashPassword(password);
    const info = db
      .prepare('INSERT INTO users (full_name, username, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
      .run(cleanName, cleanUsername, cleanEmail, passwordHash, 'customer');

    const userId = Number(info.lastInsertRowid);
    const user = {
      id: userId,
      full_name: cleanName,
      username: cleanUsername,
      email: cleanEmail,
      role: 'customer' as const,
    };
    const token = signToken({ sub: userId, role: 'customer', username: cleanUsername });

    res.status(201).json({ token, user });
  });

  router.post('/auth/login', (req, res) => {
    const { identifier, password } = req.body ?? {};
    if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
      res.status(400).json({ error: 'Username or email and password are required.' });
      return;
    }

    const cleanId = identifier.trim().toLowerCase();
    const db = getDb();
    const row = db
      .prepare('SELECT id, full_name, username, email, password_hash, role FROM users WHERE username = ? OR email = ?')
      .get(cleanId, cleanId) as
      | {
          id: number;
          full_name: string;
          username: string;
          email: string;
          password_hash: string;
          role: 'customer' | 'admin';
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid credentials. Please check your username/email and password.' });
      return;
    }

    const user = {
      id: row.id,
      full_name: row.full_name,
      username: row.username,
      email: row.email,
      role: row.role,
    };
    const token = signToken({ sub: row.id, role: row.role, username: row.username });
    res.json({ token, user });
  });

  router.post('/auth/admin-setup', (req, res) => {
    const { full_name, username, email, password } = req.body ?? {};
    if (
      typeof full_name !== 'string' ||
      typeof username !== 'string' ||
      typeof email !== 'string' ||
      typeof password !== 'string'
    ) {
      res.status(400).json({ error: 'All admin setup fields are required.' });
      return;
    }

    const cleanName = full_name.trim();
    const cleanUsername = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();

    if (cleanName.length < 2 || !/^[a-z0-9_]{3,32}$/.test(cleanUsername) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || password.length < 8) {
      res.status(400).json({
        error: 'Provide valid full name, username (3–32 chars), email, and password (min 8 chars).',
      });
      return;
    }

    const db = getDb();
    db.exec('BEGIN IMMEDIATE');
    try {
      const existingAdmin = db.prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1").get();
      if (existingAdmin) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Administrator account has already been claimed.' });
        return;
      }

      const duplicate = db
        .prepare('SELECT id FROM users WHERE username = ? OR email = ?')
        .get(cleanUsername, cleanEmail);
      if (duplicate) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: 'Username or email is already registered.' });
        return;
      }

      const passwordHash = hashPassword(password);
      const info = db
        .prepare('INSERT INTO users (full_name, username, email, password_hash, role) VALUES (?, ?, ?, ?, ?)')
        .run(cleanName, cleanUsername, cleanEmail, passwordHash, 'admin');

      db.exec('COMMIT');

      const userId = Number(info.lastInsertRowid);
      const user = {
        id: userId,
        full_name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        role: 'admin' as const,
      };
      const token = signToken({ sub: userId, role: 'admin', username: cleanUsername });
      res.status(201).json({ token, user });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  // ============================================================================
  // PUBLIC CATALOG & PRODUCT ROUTES
  // ============================================================================

  router.get('/catalog', (_req, res) => {
    const db = getDb();
    const categories = db.prepare('SELECT id, name, created_at FROM categories ORDER BY name ASC').all();
    const coinThemes = db
      .prepare('SELECT id, symbol, name, accent_hex, created_at FROM coin_themes ORDER BY id ASC')
      .all();
    const colourRows = db
      .prepare('SELECT DISTINCT colour FROM products ORDER BY colour ASC')
      .all() as Array<{ colour: string }>;
    const sizeOrder = ['XS', 'S', 'M', 'L', 'XL', 'One Size'];
    const sizeRows = db
      .prepare('SELECT DISTINCT size FROM products')
      .all() as Array<{ size: string }>;
    const sizes = sizeRows
      .map((r) => r.size)
      .sort((a, b) => {
        const ia = sizeOrder.indexOf(a);
        const ib = sizeOrder.indexOf(b);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });

    res.json({
      categories,
      coinThemes,
      colours: colourRows.map((r) => r.colour),
      sizes: sizes.length > 0 ? sizes : sizeOrder,
    });
  });

  router.get('/products', (req, res) => {
    const db = getDb();
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const coin = typeof req.query.coin === 'string' ? req.query.coin.trim().toUpperCase() : '';
    const category = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const size = typeof req.query.size === 'string' ? req.query.size.trim() : '';
    const colour = typeof req.query.colour === 'string' ? req.query.colour.trim() : '';
    const minPrice = req.query.min_price ? Number(req.query.min_price) : NaN;
    const maxPrice = req.query.max_price ? Number(req.query.max_price) : NaN;
    const featured = req.query.featured === '1';

    if (q) {
      conditions.push('(p.name LIKE ? OR p.description LIKE ? OR ct.symbol LIKE ? OR ct.name LIKE ? OR cat.name LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like, like);
    }
    if (coin && coin !== 'ALL') {
      conditions.push('UPPER(ct.symbol) = ?');
      params.push(coin);
    }
    if (category && category !== 'ALL') {
      conditions.push('cat.name = ?');
      params.push(category);
    }
    if (size && size !== 'ALL') {
      conditions.push('p.size = ?');
      params.push(size);
    }
    if (colour && colour !== 'ALL') {
      conditions.push('p.colour = ?');
      params.push(colour);
    }
    if (!Number.isNaN(minPrice) && minPrice >= 0) {
      conditions.push('p.price >= ?');
      params.push(minPrice);
    }
    if (!Number.isNaN(maxPrice) && maxPrice >= 0) {
      conditions.push('p.price <= ?');
      params.push(maxPrice);
    }
    if (featured) {
      conditions.push('p.is_featured = 1');
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        p.id,
        p.name,
        p.description,
        p.coin_id,
        p.category_id,
        p.price,
        p.stock,
        p.size,
        p.colour,
        p.image_url,
        p.is_featured,
        p.created_at,
        ct.symbol AS coin_symbol,
        ct.name AS coin_name,
        ct.accent_hex AS coin_accent,
        cat.name AS category_name
      FROM products p
      JOIN coin_themes ct ON ct.id = p.coin_id
      JOIN categories cat ON cat.id = p.category_id
      ${whereClause}
      ORDER BY p.is_featured DESC, p.id ASC
    `;

    const products = db.prepare(sql).all(...params);
    res.json({ products });
  });

  router.get('/products/:id', (req, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const db = getDb();
    const product = db
      .prepare(`
        SELECT
          p.id, p.name, p.description, p.coin_id, p.category_id,
          p.price, p.stock, p.size, p.colour, p.image_url, p.is_featured, p.created_at,
          ct.symbol AS coin_symbol, ct.name AS coin_name, ct.accent_hex AS coin_accent,
          cat.name AS category_name
        FROM products p
        JOIN coin_themes ct ON ct.id = p.coin_id
        JOIN categories cat ON cat.id = p.category_id
        WHERE p.id = ?
      `)
      .get(productId) as Record<string, unknown> | undefined;

    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const related = db
      .prepare(`
        SELECT
          p.id, p.name, p.description, p.coin_id, p.category_id,
          p.price, p.stock, p.size, p.colour, p.image_url, p.is_featured, p.created_at,
          ct.symbol AS coin_symbol, ct.name AS coin_name, ct.accent_hex AS coin_accent,
          cat.name AS category_name
        FROM products p
        JOIN coin_themes ct ON ct.id = p.coin_id
        JOIN categories cat ON cat.id = p.category_id
        WHERE p.id != ? AND (p.coin_id = ? OR p.category_id = ?)
        ORDER BY (p.coin_id = ?) DESC, p.id ASC
        LIMIT 3
      `)
      .all(productId, product.coin_id as number, product.category_id as number, product.coin_id as number);

    res.json({ product, related });
  });

  // ============================================================================
  // CART ROUTES (AUTHENTICATED USER PERSISTENCE)
  // ============================================================================

  function fetchUserCart(userId: number) {
    const db = getDb();
    const items = db
      .prepare(`
        SELECT
          ci.id,
          ci.product_id,
          ci.quantity,
          p.name,
          p.price,
          p.stock,
          p.size,
          p.colour,
          p.image_url,
          ct.symbol AS coin_symbol,
          ct.name AS coin_name,
          ct.accent_hex AS coin_accent,
          cat.name AS category_name
        FROM cart_items ci
        JOIN products p ON p.id = ci.product_id
        JOIN coin_themes ct ON ct.id = p.coin_id
        JOIN categories cat ON cat.id = p.category_id
        WHERE ci.user_id = ?
        ORDER BY ci.id ASC
      `)
      .all(userId) as Array<{
      id: number;
      product_id: number;
      quantity: number;
      name: string;
      price: number;
      stock: number;
      size: string;
      colour: string;
      image_url: string;
      coin_symbol: string;
      coin_name: string;
      coin_accent: string;
      category_name: string;
    }>;

    const total = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);
    return { items, total, totalCount };
  }

  router.get('/cart', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(fetchUserCart(req.authUser!.id));
  });

  router.post('/cart/items', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = Number(req.body?.product_id);
    const quantity = Number(req.body?.quantity ?? 1);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Valid product_id and positive integer quantity required.' });
      return;
    }

    const db = getDb();
    const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId) as
      | { id: number; name: string; stock: number }
      | undefined;

    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (product.stock <= 0) {
      res.status(400).json({ error: `${product.name} is currently out of stock.` });
      return;
    }

    const existing = db
      .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
      .get(req.authUser!.id, productId) as { id: number; quantity: number } | undefined;

    const nextQty = (existing?.quantity ?? 0) + quantity;
    if (nextQty > product.stock) {
      res.status(400).json({
        error: `Only ${product.stock} unit(s) of ${product.name} available in stock.`,
      });
      return;
    }

    if (existing) {
      db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(nextQty, existing.id);
    } else {
      db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
        req.authUser!.id,
        productId,
        nextQty
      );
    }

    res.json(fetchUserCart(req.authUser!.id));
  });

  router.put('/cart/items/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    const quantity = Number(req.body?.quantity);
    if (!Number.isInteger(productId) || productId <= 0 || !Number.isInteger(quantity)) {
      res.status(400).json({ error: 'Valid productId and integer quantity required.' });
      return;
    }

    const db = getDb();
    if (quantity <= 0) {
      db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.authUser!.id, productId);
      res.json(fetchUserCart(req.authUser!.id));
      return;
    }

    const product = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(productId) as
      | { id: number; name: string; stock: number }
      | undefined;
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    if (quantity > product.stock) {
      res.status(400).json({ error: `Cannot exceed available stock (${product.stock}).` });
      return;
    }

    db.prepare('UPDATE cart_items SET quantity = ? WHERE user_id = ? AND product_id = ?').run(
      quantity,
      req.authUser!.id,
      productId
    );
    res.json(fetchUserCart(req.authUser!.id));
  });

  router.delete('/cart/items/:productId', requireAuth, (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const db = getDb();
    db.prepare('DELETE FROM cart_items WHERE user_id = ? AND product_id = ?').run(req.authUser!.id, productId);
    res.json(fetchUserCart(req.authUser!.id));
  });

  router.post('/cart/sync', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const db = getDb();

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const entry of items) {
        const pid = Number(entry?.product_id);
        const qty = Number(entry?.quantity);
        if (!Number.isInteger(pid) || pid <= 0 || !Number.isInteger(qty) || qty <= 0) continue;

        const product = db.prepare('SELECT id, stock FROM products WHERE id = ?').get(pid) as
          | { id: number; stock: number }
          | undefined;
        if (!product || product.stock <= 0) continue;

        const existing = db
          .prepare('SELECT id, quantity FROM cart_items WHERE user_id = ? AND product_id = ?')
          .get(req.authUser!.id, pid) as { id: number; quantity: number } | undefined;

        const mergedQty = Math.min(product.stock, (existing?.quantity ?? 0) + qty);
        if (existing) {
          db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(mergedQty, existing.id);
        } else {
          db.prepare('INSERT INTO cart_items (user_id, product_id, quantity) VALUES (?, ?, ?)').run(
            req.authUser!.id,
            pid,
            mergedQty
          );
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json(fetchUserCart(req.authUser!.id));
  });

  // ============================================================================
  // CHECKOUT & CUSTOMER ORDERS
  // ============================================================================

  router.post('/orders/checkout', requireAuth, (req: AuthenticatedRequest, res) => {
    const { full_name, phone, address, city } = req.body ?? {};
    if (
      typeof full_name !== 'string' ||
      typeof phone !== 'string' ||
      typeof address !== 'string' ||
      typeof city !== 'string'
    ) {
      res.status(400).json({ error: 'All Cash on Delivery shipping fields are required.' });
      return;
    }

    const cleanName = full_name.trim();
    const cleanPhone = phone.trim();
    const cleanAddress = address.trim();
    const cleanCity = city.trim();

    if (cleanName.length < 2 || cleanPhone.length < 7 || cleanAddress.length < 5 || cleanCity.length < 2) {
      res.status(400).json({ error: 'Please complete your full name, phone number, address, and city.' });
      return;
    }

    const db = getDb();
    db.exec('BEGIN IMMEDIATE');
    try {
      const cartRows = db
        .prepare(`
          SELECT ci.product_id, ci.quantity, p.name, p.price, p.stock
          FROM cart_items ci
          JOIN products p ON p.id = ci.product_id
          WHERE ci.user_id = ?
        `)
        .all(req.authUser!.id) as Array<{
        product_id: number;
        quantity: number;
        name: string;
        price: number;
        stock: number;
      }>;

      if (cartRows.length === 0) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: 'Your shopping cart is empty.' });
        return;
      }

      let totalAmount = 0;
      for (const item of cartRows) {
        if (item.stock < item.quantity) {
          db.exec('ROLLBACK');
          res.status(400).json({
            error: `Insufficient stock for ${item.name}. Available: ${item.stock}, requested: ${item.quantity}.`,
          });
          return;
        }
        totalAmount += item.price * item.quantity;
      }

      const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM orders').get() as { max_id: number };
      const orderCode = `CM-${1001 + maxRow.max_id}`;

      const orderInfo = db
        .prepare(`
          INSERT INTO orders (order_code, user_id, full_name, phone, address, city, total_amount, payment_method, status, is_demo)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'COD', 'Pending', 0)
        `)
        .run(orderCode, req.authUser!.id, cleanName, cleanPhone, cleanAddress, cleanCity, totalAmount);

      const orderId = Number(orderInfo.lastInsertRowid);
      const insertOrderItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, quantity, price_at_purchase, subtotal)
        VALUES (?, ?, ?, ?, ?)
      `);
      const deductStock = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');

      for (const item of cartRows) {
        const subtotal = item.price * item.quantity;
        insertOrderItem.run(orderId, item.product_id, item.quantity, item.price, subtotal);
        const upd = deductStock.run(item.quantity, item.product_id, item.quantity);
        if (upd.changes !== 1) {
          db.exec('ROLLBACK');
          res.status(409).json({ error: `Stock conflict while reserving ${item.name}. Please retry.` });
          return;
        }
      }

      db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(req.authUser!.id);
      db.exec('COMMIT');

      const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as Record<string, unknown>;
      const items = db
        .prepare(`
          SELECT oi.*, p.name AS product_name, p.size, p.colour, p.image_url, ct.symbol AS coin_symbol
          FROM order_items oi
          JOIN products p ON p.id = oi.product_id
          JOIN coin_themes ct ON ct.id = p.coin_id
          WHERE oi.order_id = ?
        `)
        .all(orderId);

      res.status(201).json({ order: { ...order, items } });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  router.get('/orders/my', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const orders = db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC')
      .all(req.authUser!.id) as Array<Record<string, unknown>>;

    const itemStmt = db.prepare(`
      SELECT oi.*, p.name AS product_name, p.size, p.colour, p.image_url, ct.symbol AS coin_symbol
      FROM order_items oi
      JOIN products p ON p.id = oi.product_id
      JOIN coin_themes ct ON ct.id = p.coin_id
      WHERE oi.order_id = ?
    `);

    const hydrated = orders.map((o) => ({
      ...o,
      items: itemStmt.all(o.id as number),
    }));

    res.json({ orders: hydrated });
  });

  // ============================================================================
  // SALES & COIN-MARKET ANALYTICS (DYNAMIC SQLITE AGGREGATIONS)
  // ============================================================================

  router.get('/analytics', (req, res) => {
    const db = getDb();
    const defaults = getDateBoundsDefault();
    const fromDate = isValidIsoDate(req.query.from_date) ? req.query.from_date : defaults.from;
    const toDate = isValidIsoDate(req.query.to_date) ? req.query.to_date : defaults.to;
    const coinFilter = typeof req.query.coin === 'string' && req.query.coin.trim()
      ? req.query.coin.trim().toUpperCase()
      : 'ALL';

    if (fromDate > toDate) {
      res.status(400).json({ error: 'From Date must be on or before To Date.' });
      return;
    }

    // Compute midpoint date for comparing period-over-period merch sales % change
    const startMs = Date.parse(`${fromDate}T00:00:00Z`);
    const endMs = Date.parse(`${toDate}T23:59:59Z`);
    const midMs = startMs + Math.floor((endMs - startMs) / 2);
    const midDate = new Date(midMs).toISOString().slice(0, 10);

    const coinWhere = coinFilter !== 'ALL' ? 'AND UPPER(ct.symbol) = ?' : '';
    const baseParams: Array<string> = [fromDate, toDate];
    if (coinFilter !== 'ALL') baseParams.push(coinFilter);

    // 1. Order items joined inside range (non-cancelled for revenue/units)
    const activeItems = db
      .prepare(`
        SELECT
          o.id AS order_id,
          substr(o.created_at, 1, 10) AS order_date,
          o.status,
          oi.quantity,
          oi.subtotal,
          p.size,
          cat.name AS category_name,
          ct.symbol AS coin_symbol,
          ct.name AS coin_name,
          ct.accent_hex AS coin_accent
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN products p ON p.id = oi.product_id
        JOIN categories cat ON cat.id = p.category_id
        JOIN coin_themes ct ON ct.id = p.coin_id
        WHERE substr(o.created_at, 1, 10) BETWEEN ? AND ?
        ${coinWhere}
      `)
      .all(...baseParams) as Array<{
      order_id: number;
      order_date: string;
      status: string;
      quantity: number;
      subtotal: number;
      size: string;
      category_name: string;
      coin_symbol: string;
      coin_name: string;
      coin_accent: string;
    }>;

    // Order status counts across matching orders
    const matchingOrders = db
      .prepare(`
        SELECT DISTINCT o.id, o.status, o.total_amount, substr(o.created_at, 1, 10) AS order_date
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        JOIN products p ON p.id = oi.product_id
        JOIN coin_themes ct ON ct.id = p.coin_id
        WHERE substr(o.created_at, 1, 10) BETWEEN ? AND ?
        ${coinWhere}
      `)
      .all(...baseParams) as Array<{
      id: number;
      status: string;
      total_amount: number;
      order_date: string;
    }>;

    const nonCancelledItems = activeItems.filter((item) => item.status !== 'Cancelled');
    const nonCancelledOrderIds = new Set(nonCancelledItems.map((i) => i.order_id));

    const totalRevenue = nonCancelledItems.reduce((sum, i) => sum + i.subtotal, 0);
    const totalOrders = matchingOrders.length;
    const activeOrderCount = nonCancelledOrderIds.size;
    const averageOrderValue = activeOrderCount > 0 ? Math.round(totalRevenue / activeOrderCount) : 0;

    // Coin aggregation
    const allCoins = db
      .prepare('SELECT id, symbol, name, accent_hex FROM coin_themes ORDER BY id ASC')
      .all() as Array<{ id: number; symbol: string; name: string; accent_hex: string }>;

    const targetCoins =
      coinFilter === 'ALL' ? allCoins : allCoins.filter((c) => c.symbol.toUpperCase() === coinFilter);

    // Market trend aggregation from SQLite coin_market_trends
    const trendRows = db
      .prepare(`
        SELECT
          ct.symbol,
          SUM(cmt.price_change_percent) AS cumulative_change,
          AVG(CASE WHEN cmt.date > ? THEN cmt.price_change_percent END) AS second_half_avg,
          AVG(CASE WHEN cmt.date <= ? THEN cmt.price_change_percent END) AS first_half_avg
        FROM coin_market_trends cmt
        JOIN coin_themes ct ON ct.id = cmt.coin_id
        WHERE cmt.date BETWEEN ? AND ?
        GROUP BY ct.symbol
      `)
      .all(midDate, midDate, fromDate, toDate) as Array<{
      symbol: string;
      cumulative_change: number | null;
      second_half_avg: number | null;
      first_half_avg: number | null;
    }>;

    const trendMap = new Map(trendRows.map((r) => [r.symbol, r]));

    // Chart 1 & Chart 2 data per coin
    const coinComparison = targetCoins.map((coin) => {
      const coinItems = nonCancelledItems.filter((i) => i.coin_symbol === coin.symbol);
      const revenue = coinItems.reduce((s, i) => s + i.subtotal, 0);
      const units = coinItems.reduce((s, i) => s + i.quantity, 0);

      const firstHalfRev = coinItems
        .filter((i) => i.order_date <= midDate)
        .reduce((s, i) => s + i.subtotal, 0);
      const secondHalfRev = coinItems
        .filter((i) => i.order_date > midDate)
        .reduce((s, i) => s + i.subtotal, 0);

      let productSalesChangePercent = 0;
      if (firstHalfRev > 0) {
        productSalesChangePercent = Number((((secondHalfRev - firstHalfRev) / firstHalfRev) * 100).toFixed(1));
      } else if (secondHalfRev > 0) {
        productSalesChangePercent = 100;
      }

      const trend = trendMap.get(coin.symbol);
      const coinPriceChangePercent = trend?.cumulative_change
        ? Number(trend.cumulative_change.toFixed(1))
        : 0;

      return {
        symbol: coin.symbol,
        name: coin.name,
        accentHex: coin.accent_hex,
        revenue,
        unitsSold: units,
        coinPriceChangePercent,
        productSalesChangePercent,
      };
    });

    const topPerformingCoins = [...coinComparison].sort((a, b) => b.revenue - a.revenue);
    const topCoin = topPerformingCoins[0] ?? {
      symbol: 'N/A',
      name: 'None',
      revenue: 0,
      unitsSold: 0,
    };

    // Chart 3: Category-wise revenue
    const allCategories = db.prepare('SELECT name FROM categories ORDER BY name ASC').all() as Array<{
      name: string;
    }>;
    const categoryRevenue = allCategories.map((cat) => {
      const catItems = nonCancelledItems.filter((i) => i.category_name === cat.name);
      return {
        category: cat.name,
        revenue: catItems.reduce((s, i) => s + i.subtotal, 0),
        unitsSold: catItems.reduce((s, i) => s + i.quantity, 0),
      };
    });

    // Chart 4: Revenue per day
    const dailyMap = new Map<string, { revenue: number; orderIds: Set<number> }>();
    const cursor = new Date(`${fromDate}T00:00:00Z`);
    const endCursor = new Date(`${toDate}T00:00:00Z`);
    let dayGuard = 0;
    while (cursor <= endCursor && dayGuard < 366) {
      const key = cursor.toISOString().slice(0, 10);
      dailyMap.set(key, { revenue: 0, orderIds: new Set() });
      cursor.setUTCDate(cursor.getUTCDate() + 1);
      dayGuard++;
    }
    for (const item of nonCancelledItems) {
      const entry = dailyMap.get(item.order_date) ?? { revenue: 0, orderIds: new Set<number>() };
      entry.revenue += item.subtotal;
      entry.orderIds.add(item.order_id);
      dailyMap.set(item.order_date, entry);
    }
    const revenuePerDay = Array.from(dailyMap.entries()).map(([date, val]) => ({
      date,
      revenue: val.revenue,
      orders: val.orderIds.size,
    }));

    // Chart 5: Sales by size
    const standardSizes = ['XS', 'S', 'M', 'L', 'XL', 'One Size'];
    const salesBySize = standardSizes.map((sz) => ({
      size: sz,
      units: nonCancelledItems.filter((i) => i.size === sz).reduce((s, i) => s + i.quantity, 0),
      revenue: nonCancelledItems.filter((i) => i.size === sz).reduce((s, i) => s + i.subtotal, 0),
    }));

    // Chart 6: Order status breakdown
    const orderStatuses = ['Pending', 'Shipped', 'Delivered', 'Cancelled'] as const;
    const orderStatusBreakdown = orderStatuses.map((st) => ({
      status: st,
      count: matchingOrders.filter((o) => o.status === st).length,
    }));

    res.json({
      disclaimer: 'Demo / Simulated Sales & Market Data',
      filters: {
        from_date: fromDate,
        to_date: toDate,
        coin: coinFilter,
      },
      kpis: {
        totalRevenue,
        totalOrders,
        averageOrderValue,
        topCoin: {
          symbol: topCoin.symbol,
          name: topCoin.name,
          revenue: topCoin.revenue,
          unitsSold: topCoin.unitsSold,
        },
      },
      charts: {
        coinVsSales: coinComparison,
        topPerformingCoins,
        categoryRevenue,
        revenuePerDay,
        salesBySize,
        orderStatusBreakdown,
      },
    });
  });

  // ============================================================================
  // ADMIN MANAGEMENT ROUTES (STRICTLY RBAC PROTECTED)
  // ============================================================================

  router.get('/admin/orders', requireAdmin, (req, res) => {
    const db = getDb();
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    const conditions: string[] = [];
    const params: Array<string> = [];

    if (status && status !== 'ALL') {
      conditions.push('o.status = ?');
      params.push(status);
    }
    if (q) {
      conditions.push('(o.order_code LIKE ? OR o.full_name LIKE ? OR o.city LIKE ? OR o.phone LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orders = db
      .prepare(`
        SELECT o.*, u.username AS account_username, u.email AS account_email
        FROM orders o
        JOIN users u ON u.id = o.user_id
        ${whereClause}
        ORDER BY o.created_at DESC, o.id DESC
      `)
      .all(...params) as Array<Record<string, unknown>>;

    const itemStmt = db.prepare(`
      SELECT oi.*, p.name AS product_name, p.size, p.colour, ct.symbol AS coin_symbol
      FROM order_items oi
      JOIN products p ON p.id = oi.product_id
      JOIN coin_themes ct ON ct.id = p.coin_id
      WHERE oi.order_id = ?
    `);

    res.json({
      orders: orders.map((o) => ({
        ...o,
        items: itemStmt.all(o.id as number),
      })),
    });
  });

  router.patch('/admin/orders/:id/status', requireAdmin, (req, res) => {
    const orderId = Number(req.params.id);
    const nextStatus = req.body?.status;
    const allowed = ['Pending', 'Shipped', 'Delivered', 'Cancelled'];

    if (!Number.isInteger(orderId) || orderId <= 0 || typeof nextStatus !== 'string' || !allowed.includes(nextStatus)) {
      res.status(400).json({ error: 'Valid order ID and status (Pending, Shipped, Delivered, Cancelled) required.' });
      return;
    }

    const db = getDb();
    db.exec('BEGIN IMMEDIATE');
    try {
      const order = db
        .prepare('SELECT id, status, stock_restored FROM orders WHERE id = ?')
        .get(orderId) as { id: number; status: string; stock_restored: number } | undefined;

      if (!order) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const items = db
        .prepare('SELECT product_id, quantity FROM order_items WHERE order_id = ?')
        .all(orderId) as Array<{ product_id: number; quantity: number }>;

      let stockRestored = order.stock_restored;

      // When transitioning TO Cancelled and stock has not yet been restored -> restore stock once!
      if (nextStatus === 'Cancelled' && order.stock_restored === 0) {
        const restoreStmt = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
        for (const item of items) {
          restoreStmt.run(item.quantity, item.product_id);
        }
        stockRestored = 1;
      } else if (nextStatus !== 'Cancelled' && order.status === 'Cancelled' && order.stock_restored === 1) {
        // Re-activating a cancelled order re-reserves stock if available
        const checkStmt = db.prepare('SELECT id, name, stock FROM products WHERE id = ?');
        const deductStmt = db.prepare('UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?');
        for (const item of items) {
          const prod = checkStmt.get(item.product_id) as { id: number; name: string; stock: number } | undefined;
          if (!prod || prod.stock < item.quantity) {
            db.exec('ROLLBACK');
            res.status(400).json({
              error: `Insufficient stock to reactivate order (${prod?.name ?? 'item'}).`,
            });
            return;
          }
          deductStmt.run(item.quantity, item.product_id, item.quantity);
        }
        stockRestored = 0;
      }

      db.prepare('UPDATE orders SET status = ?, stock_restored = ? WHERE id = ?').run(
        nextStatus,
        stockRestored,
        orderId
      );
      db.exec('COMMIT');

      const updated = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
      res.json({ order: updated });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  router.post('/admin/products', requireAdmin, (req, res) => {
    const { name, description, coin_id, category_id, price, stock, size, colour, image_url, is_featured } =
      req.body ?? {};

    if (
      typeof name !== 'string' ||
      typeof description !== 'string' ||
      typeof size !== 'string' ||
      typeof colour !== 'string' ||
      typeof image_url !== 'string'
    ) {
      res.status(400).json({ error: 'All product text fields are required.' });
      return;
    }

    const coinIdNum = Number(coin_id);
    const catIdNum = Number(category_id);
    const priceNum = Math.round(Number(price));
    const stockNum = Math.round(Number(stock));

    if (
      !name.trim() ||
      !description.trim() ||
      !Number.isInteger(coinIdNum) ||
      !Number.isInteger(catIdNum) ||
      !Number.isFinite(priceNum) ||
      priceNum < 0 ||
      !Number.isFinite(stockNum) ||
      stockNum < 0 ||
      !isValidImageUrl(image_url)
    ) {
      res.status(400).json({
        error: 'Provide valid name, description, coin, category, non-negative price/stock, and http(s) or local asset image URL.',
      });
      return;
    }

    const db = getDb();
    const info = db
      .prepare(`
        INSERT INTO products (name, description, coin_id, category_id, price, stock, size, colour, image_url, is_featured)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        name.trim(),
        description.trim(),
        coinIdNum,
        catIdNum,
        priceNum,
        stockNum,
        size.trim(),
        colour.trim(),
        image_url.trim(),
        is_featured ? 1 : 0
      );

    const created = db
      .prepare(`
        SELECT p.*, ct.symbol AS coin_symbol, ct.name AS coin_name, ct.accent_hex AS coin_accent, cat.name AS category_name
        FROM products p
        JOIN coin_themes ct ON ct.id = p.coin_id
        JOIN categories cat ON cat.id = p.category_id
        WHERE p.id = ?
      `)
      .get(Number(info.lastInsertRowid));

    res.status(201).json({ product: created });
  });

  router.put('/admin/products/:id', requireAdmin, (req, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const { name, description, coin_id, category_id, price, stock, size, colour, image_url, is_featured } =
      req.body ?? {};

    const coinIdNum = Number(coin_id);
    const catIdNum = Number(category_id);
    const priceNum = Math.round(Number(price));
    const stockNum = Math.round(Number(stock));

    if (
      typeof name !== 'string' ||
      !name.trim() ||
      typeof description !== 'string' ||
      !description.trim() ||
      typeof size !== 'string' ||
      typeof colour !== 'string' ||
      typeof image_url !== 'string' ||
      !isValidImageUrl(image_url) ||
      !Number.isInteger(coinIdNum) ||
      !Number.isInteger(catIdNum) ||
      !Number.isFinite(priceNum) ||
      priceNum < 0 ||
      !Number.isFinite(stockNum) ||
      stockNum < 0
    ) {
      res.status(400).json({ error: 'Invalid product update payload.' });
      return;
    }

    const db = getDb();
    const upd = db
      .prepare(`
        UPDATE products
        SET name = ?, description = ?, coin_id = ?, category_id = ?, price = ?, stock = ?, size = ?, colour = ?, image_url = ?, is_featured = ?
        WHERE id = ?
      `)
      .run(
        name.trim(),
        description.trim(),
        coinIdNum,
        catIdNum,
        priceNum,
        stockNum,
        size.trim(),
        colour.trim(),
        image_url.trim(),
        is_featured ? 1 : 0,
        productId
      );

    if (upd.changes === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const updated = db
      .prepare(`
        SELECT p.*, ct.symbol AS coin_symbol, ct.name AS coin_name, ct.accent_hex AS coin_accent, cat.name AS category_name
        FROM products p
        JOIN coin_themes ct ON ct.id = p.coin_id
        JOIN categories cat ON cat.id = p.category_id
        WHERE p.id = ?
      `)
      .get(productId);

    res.json({ product: updated });
  });

  router.delete('/admin/products/:id', requireAdmin, (req, res) => {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }

    const db = getDb();
    const usedInOrders = db
      .prepare('SELECT COUNT(*) AS count FROM order_items WHERE product_id = ?')
      .get(productId) as { count: number };

    if (usedInOrders.count > 0) {
      res.status(409).json({
        error: 'Cannot delete a product linked to existing order history. Set stock to 0 instead.',
      });
      return;
    }

    const del = db.prepare('DELETE FROM products WHERE id = ?').run(productId);
    if (del.changes === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ deleted: true });
  });

  router.post('/admin/categories', requireAdmin, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    if (name.length < 2) {
      res.status(400).json({ error: 'Category name must be at least 2 characters.' });
      return;
    }
    const db = getDb();
    try {
      const info = db.prepare('INSERT INTO categories (name) VALUES (?)').run(name);
      const category = db.prepare('SELECT * FROM categories WHERE id = ?').get(Number(info.lastInsertRowid));
      res.status(201).json({ category });
    } catch {
      res.status(409).json({ error: 'Category already exists.' });
    }
  });

  router.delete('/admin/categories/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid category ID.' });
      return;
    }
    const db = getDb();
    const inUse = db.prepare('SELECT COUNT(*) AS count FROM products WHERE category_id = ?').get(id) as {
      count: number;
    };
    if (inUse.count > 0) {
      res.status(409).json({ error: 'Cannot delete category with assigned products.' });
      return;
    }
    db.prepare('DELETE FROM categories WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  router.post('/admin/coins', requireAdmin, (req, res) => {
    const symbol = typeof req.body?.symbol === 'string' ? req.body.symbol.trim().toUpperCase() : '';
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const accentHex = typeof req.body?.accent_hex === 'string' ? req.body.accent_hex.trim() : '#2563EB';
    if (!/^[A-Z0-9]{2,8}$/.test(symbol) || name.length < 2 || !/^#[0-9A-Fa-f]{6}$/.test(accentHex)) {
      res.status(400).json({ error: 'Provide valid coin symbol (2–8 uppercase chars), name, and hex color.' });
      return;
    }
    const db = getDb();
    try {
      const info = db
        .prepare('INSERT INTO coin_themes (symbol, name, accent_hex) VALUES (?, ?, ?)')
        .run(symbol, name, accentHex);
      const coin = db.prepare('SELECT * FROM coin_themes WHERE id = ?').get(Number(info.lastInsertRowid));
      res.status(201).json({ coin });
    } catch {
      res.status(409).json({ error: 'Coin theme symbol already exists.' });
    }
  });

  router.delete('/admin/coins/:id', requireAdmin, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid coin ID.' });
      return;
    }
    const db = getDb();
    const inUse = db.prepare('SELECT COUNT(*) AS count FROM products WHERE coin_id = ?').get(id) as {
      count: number;
    };
    if (inUse.count > 0) {
      res.status(409).json({ error: 'Cannot delete coin theme with assigned products.' });
      return;
    }
    db.prepare('DELETE FROM coin_themes WHERE id = ?').run(id);
    res.json({ deleted: true });
  });

  router.post('/admin/simulate-order', requireAdmin, (req: AuthenticatedRequest, res) => {
    const requestedCoin =
      typeof req.body?.coin === 'string' && req.body.coin.trim()
        ? req.body.coin.trim().toUpperCase()
        : 'ALL';

    const db = getDb();
    db.exec('BEGIN IMMEDIATE');
    try {
      const product = (
        requestedCoin !== 'ALL'
          ? db
              .prepare(`
                SELECT p.id, p.name, p.price, ct.symbol AS coin_symbol
                FROM products p
                JOIN coin_themes ct ON ct.id = p.coin_id
                WHERE UPPER(ct.symbol) = ?
                ORDER BY p.is_featured DESC, p.price DESC
                LIMIT 1
              `)
              .get(requestedCoin)
          : db
              .prepare(`
                SELECT p.id, p.name, p.price, ct.symbol AS coin_symbol
                FROM products p
                JOIN coin_themes ct ON ct.id = p.coin_id
                WHERE UPPER(ct.symbol) IN ('SOL', 'BTC')
                ORDER BY RANDOM()
                LIMIT 1
              `)
              .get()
      ) as { id: number; name: string; price: number; coin_symbol: string } | undefined;

      if (!product) {
        db.exec('ROLLBACK');
        res.status(404).json({ error: 'No product available for simulation.' });
        return;
      }

      const quantity = 2;
      const subtotal = product.price * quantity;
      const maxRow = db.prepare('SELECT COALESCE(MAX(id), 0) AS max_id FROM orders').get() as { max_id: number };
      const orderCode = `CM-${1001 + maxRow.max_id}`;
      const todayTimestamp = new Date().toISOString().replace('T', ' ').slice(0, 19);

      const cities = ['Karachi', 'Lahore', 'Islamabad'];
      const city = cities[maxRow.max_id % cities.length];

      const orderInfo = db
        .prepare(`
          INSERT INTO orders (order_code, user_id, full_name, phone, address, city, total_amount, payment_method, status, is_demo, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, 'COD', 'Delivered', 1, ?)
        `)
        .run(
          orderCode,
          req.authUser!.id,
          'Bull Run Demo Buyer',
          '+92-300-5550199',
          'Demo Presentation Plaza, Tech District',
          city,
          subtotal,
          todayTimestamp
        );

      const orderId = Number(orderInfo.lastInsertRowid);
      db.prepare(`
        INSERT INTO order_items (order_id, product_id, quantity, price_at_purchase, subtotal)
        VALUES (?, ?, ?, ?, ?)
      `).run(orderId, product.id, quantity, product.price, subtotal);

      db.exec('COMMIT');

      res.status(201).json({
        order: {
          id: orderId,
          order_code: orderCode,
          product_name: product.name,
          coin_symbol: product.coin_symbol,
          quantity,
          total_amount: subtotal,
        },
      });
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  });

  return router;
}
