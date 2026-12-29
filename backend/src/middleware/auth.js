import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db/pool.js';

export function signAccessToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, username: user.username, name: user.name },
    config.jwt.accessSecret,
    { expiresIn: config.jwt.accessExpiresIn }
  );
}

export function signRefreshToken(user) {
  return jwt.sign(
    { sub: user.id, type: 'refresh' },
    config.jwt.refreshSecret,
    { expiresIn: config.jwt.refreshExpiresIn }
  );
}

export async function authenticateJwt(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return res.status(401).json({ message: 'Token autentikasi tidak ditemukan.' });
  }

  try {
    const decoded = jwt.verify(token, config.jwt.accessSecret);
    const { rows } = await pool.query(
      'SELECT id, username, name, role, poli_id, active FROM users WHERE id = $1',
      [decoded.sub]
    );
    const user = rows[0];
    if (!user || !user.active) {
      return res.status(401).json({ message: 'Sesi pengguna tidak valid atau nonaktif.' });
    }
    req.user = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      poliId: user.poli_id,
    };
    return next();
  } catch {
    return res.status(401).json({ message: 'Token tidak valid atau kedaluwarsa.' });
  }
}

export function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Akses ditolak untuk peran ${req.user?.role || 'UNKNOWN'}.`,
      });
    }
    return next();
  };
}

export async function recordAudit(user, action, detail) {
  try {
    const id = `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    await pool.query(
      `INSERT INTO audit_logs (id, actor, role, action, detail)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, user?.name || 'System', user?.role || 'SYSTEM', action, detail]
    );
  } catch (err) {
    console.error('[AUDIT] Gagal mencatat audit log:', err.message);
  }
}
