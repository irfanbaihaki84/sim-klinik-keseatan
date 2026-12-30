import { Router } from 'express';
import { pool } from '../db/pool.js';
import {
  authenticateJwt,
  requirePermission,
  recordAudit,
} from '../middleware/auth.js';
import { DEFAULT_ROLE_PERMISSIONS } from '../db/permissionsCatalog.js';

const router = Router();
router.use(authenticateJwt);
router.use(requirePermission('permissions:manage'));

router.get('/matrix', async (_req, res) => {
  try {
    const [permsRes, rpRes, usersRes, ovRes] = await Promise.all([
      pool.query('SELECT * FROM permissions ORDER BY resource, code'),
      pool.query('SELECT role, permission_code FROM role_permissions'),
      pool.query('SELECT id, username, name, role, active FROM users ORDER BY created_at ASC'),
      pool.query('SELECT user_id, permission_code, effect, updated_by, updated_at FROM user_permission_overrides'),
    ]);

    const roles = Object.keys(DEFAULT_ROLE_PERMISSIONS);
    const rolePermissions = {};
    for (const r of roles) rolePermissions[r] = [];
    for (const row of rpRes.rows) {
      if (!rolePermissions[row.role]) rolePermissions[row.role] = [];
      rolePermissions[row.role].push(row.permission_code);
    }

    const userOverrides = {};
    for (const row of ovRes.rows) {
      if (!userOverrides[row.user_id]) userOverrides[row.user_id] = {};
      userOverrides[row.user_id][row.permission_code] = row.effect;
    }

    return res.json({
      permissions: permsRes.rows,
      roles,
      rolePermissions,
      users: usersRes.rows,
      userOverrides,
    });
  } catch (err) {
    console.error('[GET /permissions/matrix]', err);
    return res.status(500).json({ message: 'Gagal memuat matriks hak akses.' });
  }
});

// Update all CRUD permissions for a specific role
router.put('/roles/:role', async (req, res) => {
  const client = await pool.connect();
  try {
    const { role } = req.params;
    const incomingCodes = Array.isArray(req.body?.permissions) ? req.body.permissions : [];

    // Guardrail: Admin cannot remove permissions:manage from ADMIN (prevents self-lockout)
    const finalCodes = new Set(incomingCodes);
    if (role === 'ADMIN') {
      finalCodes.add('permissions:manage');
      finalCodes.add('master:read');
    }

    await client.query('BEGIN');
    await client.query('DELETE FROM role_permissions WHERE role = $1', [role]);
    for (const code of finalCodes) {
      await client.query(
        'INSERT INTO role_permissions (role, permission_code) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [role, code]
      );
    }
    await client.query('COMMIT');

    await recordAudit(
      req.user,
      'UPDATE_ROLE_PERMISSIONS',
      `Mengubah hak akses role ${role} (${finalCodes.size} izin aktif)`
    );

    return res.json({ role, permissions: Array.from(finalCodes) });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[PUT /permissions/roles/:role]', err);
    return res.status(500).json({ message: 'Gagal menyimpan hak akses role.' });
  } finally {
    client.release();
  }
});

// Update per-user ALLOW / DENY permission overrides
router.put('/users/:userId', async (req, res) => {
  const client = await pool.connect();
  try {
    const { userId } = req.params;
    const overrides = req.body?.overrides || {}; // { [permissionCode]: 'ALLOW' | 'DENY' | 'DEFAULT' }

    const uRes = await client.query('SELECT id, username, role FROM users WHERE id = $1', [userId]);
    const targetUser = uRes.rows[0];
    if (!targetUser) {
      return res.status(404).json({ message: 'Pengguna tidak ditemukan.' });
    }

    await client.query('BEGIN');
    await client.query('DELETE FROM user_permission_overrides WHERE user_id = $1', [userId]);

    let appliedCount = 0;
    for (const [code, effect] of Object.entries(overrides)) {
      if (effect !== 'ALLOW' && effect !== 'DENY') continue;
      // Prevent admin from denying themselves permissions:manage
      if (targetUser.id === req.user.id && code === 'permissions:manage' && effect === 'DENY') {
        continue;
      }
      await client.query(
        `INSERT INTO user_permission_overrides (user_id, permission_code, effect, updated_by, updated_at)
         VALUES ($1, $2, $3, $4, NOW())`,
        [userId, code, effect, req.user.name]
      );
      appliedCount += 1;
    }

    await client.query('COMMIT');
    await recordAudit(
      req.user,
      'UPDATE_USER_OVERRIDES',
      `Mengatur ${appliedCount} override hak akses khusus untuk @${targetUser.username}`
    );

    return res.json({ userId, overridesApplied: appliedCount });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('[PUT /permissions/users/:userId]', err);
    return res.status(500).json({ message: 'Gagal menyimpan override hak akses user.' });
  } finally {
    client.release();
  }
});

export default router;
