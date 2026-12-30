// auth.js - JWT auth + license-check middleware
const jwt = require('jsonwebtoken');
const db = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || 'change-this-secret-before-deploying';

function signToken(user) {
  return jwt.sign(
    { id: user.id, company_id: user.company_id, role: user.role, username: user.username },
    JWT_SECRET,
    { expiresIn: '7d' }
  );
}

// Verifies the JWT on every request
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'No token provided' });
  const token = header.replace('Bearer ', '');
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// THIS is your remote on/off switch.
// Every protected request re-checks the company's license_active flag in the database.
// Flip it to 0 (via the admin panel/endpoint) and the client is locked out immediately
// on their very next request — no app update or redeploy needed on their side.
function requireActiveLicense(req, res, next) {
  const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(req.user.company_id);
  if (!company) return res.status(403).json({ error: 'Company not found' });
  if (company.license_active !== 1) {
    return res.status(402).json({
      error: 'LICENSE_INACTIVE',
      message: 'Is software ki subscription inactive hai. Jari rakhnay ke liye payment clear karein aur admin se rabta karein.'
    });
  }
  next();
}

module.exports = { signToken, requireAuth, requireActiveLicense, JWT_SECRET };
