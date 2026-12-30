import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, UserCog, Save, CheckCircle2, Info } from 'lucide-react';
import apiClient from '@/shared/api/client.js';
import { ROLE_META } from '@/shared/utils/roleRoutes.js';
import { Button } from '@/shared/components/index.js';

const ACTION_BADGE = {
  CREATE: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  READ: 'bg-sky-50 text-sky-800 border-sky-200',
  UPDATE: 'bg-amber-50 text-amber-800 border-amber-200',
  DELETE: 'bg-red-50 text-red-800 border-red-200',
};

export default function PermissionMatrixPanel() {
  const queryClient = useQueryClient();
  const [subTab, setSubTab] = useState('roles'); // roles | users
  const [selectedRole, setSelectedRole] = useState('RECEPTIONIST');
  const [draftRolePerms, setDraftRolePerms] = useState([]);

  const [selectedUserId, setSelectedUserId] = useState('');
  const [draftOverrides, setDraftOverrides] = useState({});
  const [notice, setNotice] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['permissions-matrix'],
    queryFn: async () => (await apiClient.get('/permissions/matrix')).data,
  });

  // Sync draft permissions when selected role or server data changes
  useEffect(() => {
    if (!data?.rolePermissions) return;
    setDraftRolePerms(data.rolePermissions[selectedRole] || []);
  }, [data, selectedRole]);

  // Select first non-admin user by default for override editor
  useEffect(() => {
    if (!data?.users?.length) return;
    if (!selectedUserId) {
      const first = data.users.find((u) => u.role !== 'ADMIN') || data.users[0];
      setSelectedUserId(first.id);
    }
  }, [data, selectedUserId]);

  useEffect(() => {
    if (!data?.userOverrides || !selectedUserId) return;
    setDraftOverrides(data.userOverrides[selectedUserId] || {});
  }, [data, selectedUserId]);

  const saveRoleMut = useMutation({
    mutationFn: ({ role, permissions }) =>
      apiClient.put(`/permissions/roles/${role}`, { permissions }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['permissions-matrix'] });
      setNotice(`Hak akses role ${res.data.role} (${res.data.permissions.length} izin) berhasil disimpan.`);
    },
  });

  const saveUserOverrideMut = useMutation({
    mutationFn: ({ userId, overrides }) =>
      apiClient.put(`/permissions/users/${userId}`, { overrides }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['permissions-matrix'] });
      setNotice('Override hak akses khusus user berhasil disimpan.');
    },
  });

  const groupedPermissions = useMemo(() => {
    const groups = {};
    (data?.permissions || []).forEach((p) => {
      if (!groups[p.resource]) groups[p.resource] = [];
      groups[p.resource].push(p);
    });
    return Object.entries(groups);
  }, [data]);

  if (isLoading || !data) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
        Memuat matriks hak akses CRUD...
      </div>
    );
  }

  const toggleRolePerm = (code) => {
    if (selectedRole === 'ADMIN' && (code === 'permissions:manage' || code === 'master:read')) {
      return;
    }
    setDraftRolePerms((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]
    );
  };

  const selectedUser = data.users.find((u) => u.id === selectedUserId);
  const inheritedForUser = selectedUser ? data.rolePermissions[selectedUser.role] || [] : [];

  const setUserOverride = (code, mode) => {
    setDraftOverrides((prev) => {
      const next = { ...prev };
      if (mode === 'DEFAULT') delete next[code];
      else next[code] = mode;
      return next;
    });
  };

  return (
    <div className="space-y-4">
      {/* Sub-mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSubTab('roles')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'roles'
                ? 'bg-clinic-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            Atur Hak Akses per Role (CRUD)
          </button>
          <button
            type="button"
            onClick={() => setSubTab('users')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
              subTab === 'users'
                ? 'bg-clinic-700 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            <UserCog className="h-4 w-4" />
            Override Khusus per User (ALLOW / DENY)
          </button>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
          <Info className="h-3.5 w-3.5 text-clinic-700" />
          Berlaku langsung pada API Backend &amp; tombol UI (tanpa hard-delete data medis)
        </span>
      </div>

      {notice && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4" />
            {notice}
          </span>
          <button type="button" onClick={() => setNotice('')} className="underline">
            Tutup
          </button>
        </div>
      )}

      {/* SUB-TAB 1: PER-ROLE CRUD MATRIX */}
      {subTab === 'roles' && (
        <div className="grid items-start gap-5 lg:grid-cols-12">
          {/* Role Picker */}
          <div className="space-y-2 lg:col-span-3">
            {data.roles.map((role) => {
              const meta = ROLE_META[role] || {};
              const active = role === selectedRole;
              const count = (data.rolePermissions[role] || []).length;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => {
                    setSelectedRole(role);
                    setNotice('');
                  }}
                  className={`w-full rounded-xl border p-3 text-left transition ${
                    active
                      ? 'border-clinic-700 bg-clinic-50 ring-1 ring-clinic-600/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-xs font-extrabold text-slate-900">{meta.label || role}</strong>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                      {count} izin
                    </span>
                  </div>
                  <code className="mt-0.5 block text-[11px] text-slate-500">{role}</code>
                </button>
              );
            })}
          </div>

          {/* Role Permission Checkboxes */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5 lg:col-span-9">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <h2 className="text-base font-extrabold text-slate-900">
                  Hak Akses CRUD: {ROLE_META[selectedRole]?.label || selectedRole}
                </h2>
                <p className="text-xs text-slate-500">
                  Centang kemampuan Create, Read, Update, atau Soft-Delete/Void yang diizinkan untuk
                  role ini.
                </p>
              </div>
              <Button
                disabled={saveRoleMut.isPending}
                onClick={() =>
                  saveRoleMut.mutate({ role: selectedRole, permissions: draftRolePerms })
                }
              >
                <Save className="h-4 w-4" />
                {saveRoleMut.isPending ? 'Menyimpan...' : `Simpan Izin (${draftRolePerms.length})`}
              </Button>
            </div>

            <div className="space-y-4">
              {groupedPermissions.map(([resource, items]) => (
                <div key={resource} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
                  <h3 className="mb-2.5 text-xs font-extrabold uppercase tracking-wider text-slate-600">
                    {resource}
                  </h3>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {items.map((perm) => {
                      const checked = draftRolePerms.includes(perm.code);
                      const locked =
                        selectedRole === 'ADMIN' &&
                        (perm.code === 'permissions:manage' || perm.code === 'master:read');
                      return (
                        <label
                          key={perm.code}
                          className={`flex items-start gap-3 rounded-xl border p-3 text-xs transition ${
                            locked ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'
                          } ${
                            checked
                              ? 'border-clinic-600 bg-white shadow-xs'
                              : 'border-slate-200 bg-white/60 hover:bg-white'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={locked}
                            onChange={() => toggleRolePerm(perm.code)}
                            className="mt-0.5 h-4 w-4 accent-clinic-700"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${
                                  ACTION_BADGE[perm.action] || 'bg-slate-100'
                                }`}
                              >
                                {perm.action}
                              </span>
                              <strong className="text-slate-900">{perm.label}</strong>
                            </div>
                            <p className="mt-1 text-[11px] text-slate-500">{perm.description}</p>
                            <code className="mt-1 block text-[10px] text-slate-400">{perm.code}</code>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: PER-USER ALLOW / DENY OVERRIDE */}
      {subTab === 'users' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-5">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="w-full max-w-md space-y-1">
              <label htmlFor="override-user" className="block text-xs font-bold text-slate-700">
                Pilih Pengguna untuk Override Izin Khusus
              </label>
              <select
                id="override-user"
                value={selectedUserId}
                onChange={(e) => {
                  setSelectedUserId(e.target.value);
                  setNotice('');
                }}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900"
              >
                {data.users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name} (@{u.username}) — Role: {u.role}
                  </option>
                ))}
              </select>
            </div>

            <Button
              disabled={saveUserOverrideMut.isPending || !selectedUser}
              onClick={() =>
                saveUserOverrideMut.mutate({
                  userId: selectedUser.id,
                  overrides: draftOverrides,
                })
              }
            >
              <Save className="h-4 w-4" />
              {saveUserOverrideMut.isPending ? 'Menyimpan...' : 'Simpan Override User'}
            </Button>
          </div>

          {selectedUser && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-bold uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Modul &amp; Izin</th>
                    <th className="px-4 py-3">Bawaan Role ({selectedUser.role})</th>
                    <th className="px-4 py-3 text-right">Override Khusus User</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {data.permissions.map((perm) => {
                    const hasFromRole = inheritedForUser.includes(perm.code);
                    const currentMode = draftOverrides[perm.code] || 'DEFAULT';
                    return (
                      <tr key={perm.code} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded border px-1.5 py-0.5 text-[10px] font-extrabold ${
                                ACTION_BADGE[perm.action] || 'bg-slate-100'
                              }`}
                            >
                              {perm.action}
                            </span>
                            <div>
                              <strong className="text-slate-900">{perm.label}</strong>
                              <span className="ml-1.5 text-slate-400">({perm.resource})</span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          {hasFromRole ? (
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
                              Diizinkan
                            </span>
                          ) : (
                            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-500">
                              Tidak Diizinkan
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                            {[
                              { id: 'DEFAULT', label: 'Ikuti Role', activeCls: 'bg-white text-slate-900 shadow-xs' },
                              { id: 'ALLOW', label: 'ALLOW', activeCls: 'bg-emerald-600 text-white' },
                              { id: 'DENY', label: 'DENY', activeCls: 'bg-red-600 text-white' },
                            ].map((opt) => (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => setUserOverride(perm.code, opt.id)}
                                className={`rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                                  currentMode === opt.id
                                    ? opt.activeCls
                                    : 'text-slate-500 hover:text-slate-900'
                                }`}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
