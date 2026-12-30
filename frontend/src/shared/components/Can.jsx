import { useAuth } from '@/shared/hooks/useAuth.js';

/**
 * Frontend UX guard for hiding/showing CRUD buttons based on effective user permissions.
 * Backend API still strictly enforces every permission independently.
 */
export default function Can({ permission, fallback = null, children }) {
  const { can } = useAuth();
  const allowed = Array.isArray(permission)
    ? permission.some((p) => can(p))
    : can(permission);

  return allowed ? children : fallback;
}
