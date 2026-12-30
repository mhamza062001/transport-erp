// server.js - Transport ERP backend
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('./db');
const { signToken, requireAuth, requireActiveLicense } = require('./auth');

const app = express();
app.use(cors());
app.use(express.json());

// Your own secret key to access the admin (on/off) panel. CHANGE THIS before deploying.
const ADMIN_KEY = process.env.ADMIN_KEY || 'change-this-admin-key';

function requireAdminKey(req, res, next) {
  const key = req.headers['x-admin-key'];
  if (key !== ADMIN_KEY) return res.status(403).json({ error: 'Invalid admin key' });
  next();
}

// ---------- AUTH ----------

app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Galat username ya password' });
  }
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(user.company_id);
  if (company.license_active !== 1) {
    return res.status(402).json({
      error: 'LICENSE_INACTIVE',
      message: 'Is software ki subscription inactive hai. Admin se rabta karein.'
    });
  }
  const token = signToken(user);
  res.json({ token, company_name: company.name, role: user.role });
});

// ---------- TRIPS (earnings) ----------

app.get('/api/trips', requireAuth, requireActiveLicense, (req, res) => {
  const { month } = req.query; // format YYYY-MM
  let rows;
  if (month) {
    rows = db.prepare(`SELECT * FROM trips WHERE company_id = ? AND trip_date LIKE ? ORDER BY trip_date DESC`)
      .all(req.user.company_id, `${month}%`);
  } else {
    rows = db.prepare(`SELECT * FROM trips WHERE company_id = ? ORDER BY trip_date DESC LIMIT 200`)
      .all(req.user.company_id);
  }
  res.json(rows);
});

app.post('/api/trips', requireAuth, requireActiveLicense, (req, res) => {
  const { trip_date, description, vehicle, amount } = req.body;
  if (!trip_date || amount == null) return res.status(400).json({ error: 'trip_date aur amount zaroori hain' });
  const info = db.prepare(`INSERT INTO trips (company_id, trip_date, description, vehicle, amount) VALUES (?,?,?,?,?)`)
    .run(req.user.company_id, trip_date, description || '', vehicle || '', amount);
  res.json({ id: info.lastInsertRowid });
});

app.delete('/api/trips/:id', requireAuth, requireActiveLicense, (req, res) => {
  db.prepare('DELETE FROM trips WHERE id = ? AND company_id = ?').run(req.params.id, req.user.company_id);
  res.json({ ok: true });
});

// ---------- EXPENSES ----------

app.get('/api/expenses', requireAuth, requireActiveLicense, (req, res) => {
  const { month } = req.query;
  let rows;
  if (month) {
    rows = db.prepare(`SELECT * FROM expenses WHERE company_id = ? AND expense_date LIKE ? ORDER BY expense_date DESC`)
      .all(req.user.company_id, `${month}%`);
  } else {
    rows = db.prepare(`SELECT * FROM expenses WHERE company_id = ? ORDER BY expense_date DESC LIMIT 200`)
      .all(req.user.company_id);
  }
  res.json(rows);
});

app.post('/api/expenses', requireAuth, requireActiveLicense, (req, res) => {
  const { expense_date, category, description, amount } = req.body;
  if (!expense_date || amount == null) return res.status(400).json({ error: 'expense_date aur amount zaroori hain' });
  const info = db.prepare(`INSERT INTO expenses (company_id, expense_date, category, description, amount) VALUES (?,?,?,?,?)`)
    .run(req.user.company_id, expense_date, category || 'other', description || '', amount);
  res.json({ id: info.lastInsertRowid });
});

app.delete('/api/expenses/:id', requireAuth, requireActiveLicense, (req, res) => {
  db.prepare('DELETE FROM expenses WHERE id = ? AND company_id = ?').run(req.params.id, req.user.company_id);
  res.json({ ok: true });
});

// ---------- MONTHLY REPORT ----------

app.get('/api/report/:month', requireAuth, requireActiveLicense, (req, res) => {
  const month = req.params.month; // YYYY-MM
  const earnings = db.prepare(`SELECT COALESCE(SUM(amount),0) as total FROM trips WHERE company_id = ? AND trip_date LIKE ?`)
    .get(req.user.company_id, `${month}%`).total;
  const expenses = db.prepare(`SELECT COALESCE(SUM(amount),0) as total FROM expenses WHERE company_id = ? AND expense_date LIKE ?`)
    .get(req.user.company_id, `${month}%`).total;
  const expenseBreakdown = db.prepare(`SELECT category, COALESCE(SUM(amount),0) as total FROM expenses WHERE company_id = ? AND expense_date LIKE ? GROUP BY category`)
    .all(req.user.company_id, `${month}%`);
  res.json({
    month,
    total_earnings: earnings,
    total_expenses: expenses,
    profit: earnings - expenses,
    expense_breakdown: expenseBreakdown
  });
});

// ---------- ADMIN: create company + owner user ----------
// You use this once per new client you sell the software to.

app.post('/api/admin/companies', requireAdminKey, (req, res) => {
  const { name, owner_username, owner_password, monthly_fee } = req.body;
  if (!name || !owner_username || !owner_password) {
    return res.status(400).json({ error: 'name, owner_username, owner_password zaroori hain' });
  }
  const licenseKey = crypto.randomBytes(8).toString('hex');
  const info = db.prepare(`INSERT INTO companies (name, license_key, monthly_fee) VALUES (?,?,?)`)
    .run(name, licenseKey, monthly_fee || 1000);
  const companyId = info.lastInsertRowid;
  const passwordHash = bcrypt.hashSync(owner_password, 10);
  db.prepare(`INSERT INTO users (company_id, username, password_hash, role) VALUES (?,?,?,'owner')`)
    .run(companyId, owner_username, passwordHash);
  res.json({ company_id: companyId, license_key: licenseKey });
});

// ---------- ADMIN: list all clients + their license status ----------

app.get('/api/admin/companies', requireAdminKey, (req, res) => {
  const rows = db.prepare('SELECT id, name, license_key, license_active, monthly_fee, created_at FROM companies').all();
  res.json(rows);
});

// ---------- ADMIN: THE ON/OFF SWITCH ----------
// Set active to 1 (on) or 0 (off). This takes effect on the client's very next request.

app.post('/api/admin/companies/:id/license', requireAdminKey, (req, res) => {
  const { active } = req.body; // true/false or 1/0
  db.prepare('UPDATE companies SET license_active = ? WHERE id = ?').run(active ? 1 : 0, req.params.id);
  res.json({ ok: true, id: req.params.id, license_active: active ? 1 : 0 });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Transport ERP backend running on port ${PORT}`));
