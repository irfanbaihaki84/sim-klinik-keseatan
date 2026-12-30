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

/**
 * Resolve effective permissions = role default permissions + per-user ALLOW/DENY overrides.
 */
export async function getEffectivePermissions(userId, role) {
  const [roleRes, overrideRes] = await Promise.all([
    pool.query('SELECT permission_code FROM role_permissions WHERE role = $1', [role]),
    pool.query(
      'SELECT permission_code, effect FROM user_permission_overrides WHERE user_id = $1',
      [userId]
    ),
  ]);

  const permSet = new Set(roleRes.rows.map((r) => r.permission_code));
  for (const ov of overrideRes.rows) {
    if (ov.effect === 'ALLOW') {
      permSet.add(ov.permission_code);
    } else if (ov.effect === 'DENY') {
      permSet.delete(ov.permission_code);
    }
  }
  return Array.from(permSet).sort();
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
    const permissions = await getEffectivePermissions(user.id, user.role);
    req.user = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      poliId: user.poli_id,
      permissions,
    };
    return next();
  } catch {
    return res.status(401).json({ message: 'Token tidak valid atau kedaluwarsa.' });
  }
}

export function requireRoles(...allowedRoles) {
  return async (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      await recordAudit(
        req.user,
        'ACCESS_DENIED',
        `Ditolak (Role): ${req.method} ${req.originalUrl}`
      );
      return res.status(403).json({
        message: `Akses ditolak untuk peran ${req.user?.role || 'UNKNOWN'}.`,
      });
    }
    return next();
  };
}

/**
 * Granular CRUD permission guard — enforces resource:action & logs 403 attempts.
 */
export function requirePermission(...requiredCodes) {
  return async (req, res, next) => {
    const perms = req.user?.permissions || [];
    const allowed = requiredCodes.some((code) => perms.includes(code));
    if (!allowed) {
      await recordAudit(
        req.user,
        'ACCESS_DENIED',
        `Ditolak (Izin ${requiredCodes.join(' / ')}): ${req.method} ${req.originalUrl}`
      );
      return res.status(403).json({
        message: `Akses ditolak: Anda tidak memiliki izin [${requiredCodes.join(' atau ')}]. Hubungi Admin Klinik.`,
        requiredPermission: requiredCodes,
      });
    }
    return next();
  };
}
