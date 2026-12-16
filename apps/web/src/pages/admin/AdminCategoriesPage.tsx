import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAdminCategories, useAdminMutations } from '@/features/admin/use-admin';
import type { Category } from '@/lib/types';

const inputClass =
  'rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';

export function AdminCategoriesPage() {
  const { data: categories } = useAdminCategories();
  const { createCategory, updateCategory } = useAdminMutations();
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState({ name: '', description: '', sortOrder: 0, isActive: true });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload = {
      name: form.name,
      description: form.description || undefined,
      sortOrder: form.sortOrder,
      isActive: form.isActive,
    };
    if (editing) {
      updateCategory.mutate({ id: editing.id, data: payload });
    } else {
      createCategory.mutate(payload);
    }
    setEditing(null);
    setForm({ name: '', description: '', sortOrder: 0, isActive: true });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-3xl font-extrabold">Categories</h1>
        <Link
          to="/admin/products"
          className="rounded-full bg-white/10 px-4 py-2 text-sm hover:bg-white/15"
        >
          ← Products
        </Link>
      </div>

      <form
        onSubmit={submit}
        className="flex flex-wrap items-end gap-2 rounded-2xl border border-white/10 bg-white/5 p-4"
      >
        <input
          required
          placeholder="Name"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={inputClass}
        />
        <input
          placeholder="Description"
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className={`${inputClass} w-64`}
        />
        <input
          type="number"
          min={0}
          placeholder="Sort"
          value={form.sortOrder}
          onChange={(e) => setForm({ ...form, sortOrder: Number(e.target.value) })}
          className={`${inputClass} w-20`}
        />
        <button
          type="submit"
          className="rounded-full bg-brand-gradient px-4 py-2 text-sm font-semibold"
        >
          {editing ? 'Save' : 'Create'}
        </button>
        {editing && (
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setForm({ name: '', description: '', sortOrder: 0, isActive: true });
            }}
            className="rounded-full bg-white/10 px-4 py-2 text-sm"
          >
            Cancel
          </button>
        )}
      </form>

      <ul className="flex flex-col gap-2">
        {categories?.map((c) => (
          <li
            key={c.id}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm"
          >
            <div>
              <span className="font-semibold">{c.name}</span>
              <span className="ml-2 text-white/50">/{c.slug}</span>
              {!c.isActive && (
                <span className="ml-2 rounded-full bg-brand-neon-pink/20 px-2 py-0.5 text-xs text-brand-neon-pink">
                  inactive
                </span>
              )}
            </div>
            <div className="flex gap-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setEditing(c);
                  setForm({
                    name: c.name,
                    description: c.description ?? '',
                    sortOrder: 0,
                    isActive: c.isActive !== false,
                  });
                }}
                className="text-brand-aqua-300 hover:underline"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => updateCategory.mutate({ id: c.id, data: { isActive: !c.isActive } })}
                className="text-white/60 hover:underline"
              >
                {c.isActive ? 'Deactivate' : 'Activate'}
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
