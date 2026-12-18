import { useState } from 'react';
import { useStaffList, useCreateStaff, useUpdateStaff } from '@/features/admin/use-management';
import { useMe } from '@/features/auth/use-auth';
import { Card, Empty, Loading, Pagination, btnPrimary, inputCls } from '@/components/admin/ui';

export function AdminStaffPage() {
  const { data: me } = useMe();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data, isLoading } = useStaffList({ page, search: search || undefined });
  const create = useCreateStaff();
  const update = useUpdateStaff();
  const [form, setForm] = useState({
    email: '',
    firstName: '',
    lastName: '',
    password: '',
    role: 'STAFF',
  });
  const [error, setError] = useState('');

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Staff & roles</h1>
      {error && (
        <p className="rounded-lg bg-rose-500/15 px-4 py-2 text-sm text-rose-300">{error}</p>
      )}
      <Card title="Add staff member">
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <input
            className={inputCls}
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="First name"
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
          />
          <input
            className={inputCls}
            placeholder="Last name"
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
          />
          <input
            className={inputCls}
            type="password"
            placeholder="Password (10+ chars)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
          />
          <select
            className={inputCls}
            value={form.role}
            onChange={(e) => setForm({ ...form, role: e.target.value })}
          >
            <option value="STAFF">Staff</option>
            <option value="MANAGER">Manager</option>
            <option value="ADMIN">Admin</option>
          </select>
          <button
            type="button"
            className={btnPrimary}
            disabled={
              create.isPending ||
              !form.email ||
              !form.firstName ||
              !form.lastName ||
              form.password.length < 10
            }
            onClick={() =>
              create.mutate(form, {
                onSuccess: () => {
                  setForm({ email: '', firstName: '', lastName: '', password: '', role: 'STAFF' });
                  setError('');
                },
                onError: (e) => setError((e as Error).message),
              })
            }
          >
            {create.isPending ? 'Creating…' : 'Create'}
          </button>
        </div>
      </Card>
      <Card>
        <input
          className={`${inputCls} mb-4 w-72`}
          placeholder="Search staff"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
        />
        {isLoading || !data ? (
          <Loading />
        ) : data.items.length === 0 ? (
          <Empty text="No staff members." />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-white/50">
              <tr>
                <th className="py-2">Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last login</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((s) => (
                <tr key={s.id} className="border-t border-white/5">
                  <td className="py-2">
                    {s.firstName} {s.lastName}
                    {s.id === me?.id && <span className="text-xs text-white/40"> (you)</span>}
                  </td>
                  <td>{s.email}</td>
                  <td>
                    <select
                      className={inputCls}
                      value={s.role}
                      disabled={s.id === me?.id || update.isPending}
                      onChange={(e) =>
                        update.mutate(
                          { id: s.id, role: e.target.value },
                          { onError: (e) => setError((e as Error).message) },
                        )
                      }
                    >
                      <option value="STAFF">Staff</option>
                      <option value="MANAGER">Manager</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </td>
                  <td>{s.isActive ? 'Active' : <span className="text-rose-300">Disabled</span>}</td>
                  <td className="text-xs text-white/50">
                    {s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleString() : 'Never'}
                  </td>
                  <td>
                    {s.id !== me?.id && (
                      <button
                        type="button"
                        className="text-xs text-rose-300 hover:underline"
                        onClick={() =>
                          update.mutate(
                            { id: s.id, isActive: !s.isActive },
                            { onError: (e) => setError((e as Error).message) },
                          )
                        }
                      >
                        {s.isActive ? 'Deactivate' : 'Reactivate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination page={data?.page ?? 1} totalPages={data?.totalPages ?? 1} onPage={setPage} />
      </Card>
    </div>
  );
}
