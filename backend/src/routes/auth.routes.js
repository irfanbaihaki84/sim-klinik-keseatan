import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db/pool.js';
import { config } from '../config.js';
import {
  signAccessToken,
  signRefreshToken,
  getEffectivePermissions,
  authenticateJwt,
  recordAudit,
} from '../middleware/auth.js';

const router = Router();

router.post('/login', async (req, res) => {
  try {
    const username = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const { rows } = await pool.query(
      'SELECT * FROM users WHERE LOWER(username) = $1 LIMIT 1',
      [username]
    );
    const user = rows[0];
    if (!user) {
      return res.status(401).json({ message: 'Username atau password salah.' });
    }
    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ message: 'Username atau password salah.' });
    }
    if (!user.active) {
      return res.status(403).json({ message: 'Akun Anda dinonaktifkan. Hubungi Admin Klinik.' });
    }

    const permissions = await getEffectivePermissions(user.id, user.role);
    const safeUser = {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      poliId: user.poli_id,
      permissions,
    };

    const accessToken = signAccessToken(safeUser);
    const refreshToken = signRefreshToken(safeUser);
    await recordAudit(safeUser, 'LOGIN', `${safeUser.name} (${safeUser.role}) masuk ke sistem`);

    return res.json({ user: safeUser, accessToken, refreshToken });
  } catch (err) {
    console.error('[AUTH/LOGIN]', err);
    return res.status(500).json({ message: 'Terjadi kesalahan server saat login.' });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const refreshToken = req.body?.refreshToken;
    if (!refreshToken) {
      return res.status(401).json({ message: 'Refresh token diperlukan.' });
    }
    const decoded = jwt.verify(refreshToken, config.jwt.refreshSecret);
    if (decoded.type !== 'refresh') {
      return res.status(401).json({ message: 'Tipe token tidak valid.' });
    }
    const { rows } = await pool.query(
      'SELECT id, username, name, role, poli_id, active FROM users WHERE id = $1',
      [decoded.sub]
    );
    const user = rows[0];
    if (!user || !user.active) {
      return res.status(401).json({ message: 'Pengguna tidak valid.' });
    }
    const accessToken = signAccessToken(user);
    return res.json({ accessToken });
  } catch {
    return res.status(401).json({ message: 'Refresh token tidak valid atau kedaluwarsa.' });
  }
});

// Returns fresh profile + live effective CRUD permissions
router.get('/me', authenticateJwt, async (req, res) => {
  return res.json({ user: req.user });
});

export default router;
