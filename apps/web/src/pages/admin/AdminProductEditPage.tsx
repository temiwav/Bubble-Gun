import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { formatNaira } from '@bubblerush/shared';
import { useAdminCategories, useAdminMutations, useAdminProduct } from '@/features/admin/use-admin';

const inputClass =
  'w-full rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm text-white placeholder:text-white/40 focus:border-brand-aqua-400 focus:outline-none';

export function AdminProductEditPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const { data: product } = useAdminProduct(isNew ? undefined : id);
  const { data: categories } = useAdminCategories();
  const m = useAdminMutations();

  const [form, setForm] = useState({
    name: '',
    description: '',
    categoryId: '',
    basePrice: '',
    compareAtPrice: '',
    minOrderQuantity: 1,
    isFeatured: false,
    status: 'DRAFT',
  });
  const [tierForm, setTierForm] = useState({ minQuantity: '', unitPrice: '', label: '' });
  const [variantForm, setVariantForm] = useState({ sku: '', name: '', priceOverride: '' });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (product) {
      setForm({
        name: product.name,
        description: product.description ?? '',
        categoryId: product.categoryId ?? '',
        basePrice: product.basePrice,
        compareAtPrice: product.compareAtPrice ?? '',
        minOrderQuantity: product.minOrderQuantity,
        isFeatured: product.isFeatured,
        status: product.status,
      });
    }
  }, [product]);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = {
      name: form.name,
      description: form.description || undefined,
      categoryId: form.categoryId || null,
      basePrice: form.basePrice,
      compareAtPrice: form.compareAtPrice || null,
      minOrderQuantity: Number(form.minOrderQuantity),
      isFeatured: form.isFeatured,
      status: form.status,
    };
    try {
      if (isNew) {
        const created = await m.createProduct.mutateAsync(payload);
        navigate(`/admin/products/${created.id}`, { replace: true });
      } else {
        await m.updateProduct.mutateAsync({ id: id!, data: payload });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <h1 className="font-display text-3xl font-extrabold">
        {isNew ? 'New product' : `Edit: ${product?.name ?? ''}`}
      </h1>

      <form
        onSubmit={save}
        className="grid gap-4 rounded-2xl border border-white/10 bg-white/5 p-6 lg:grid-cols-2"
      >
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Name
          <input
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Category
          <select
            value={form.categoryId}
            onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
            className={`${inputClass} bg-brand-ink`}
          >
            <option value="">— None —</option>
            {categories?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80 lg:col-span-2">
          Description
          <textarea
            rows={3}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Base price (₦)
          <input
            required
            inputMode="decimal"
            value={form.basePrice}
            onChange={(e) => setForm({ ...form, basePrice: e.target.value })}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Compare-at price (₦, optional)
          <input
            inputMode="decimal"
            value={form.compareAtPrice}
            onChange={(e) => setForm({ ...form, compareAtPrice: e.target.value })}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Minimum order quantity
          <input
            required
            type="number"
            min={1}
            value={form.minOrderQuantity}
            onChange={(e) => setForm({ ...form, minOrderQuantity: Number(e.target.value) })}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm text-white/80">
          Status
          <select
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
            className={`${inputClass} bg-brand-ink`}
          >
            <option value="DRAFT">Draft</option>
            <option value="ACTIVE">Active</option>
            <option value="ARCHIVED">Archived</option>
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-white/80">
          <input
            type="checkbox"
            checked={form.isFeatured}
            onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
          />
          Featured product
        </label>
        <div className="lg:col-span-2">
          {error && (
            <p role="alert" className="mb-2 text-sm text-brand-neon-pink">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="rounded-full bg-brand-gradient px-6 py-2.5 font-display font-bold"
          >
            {isNew ? 'Create product' : 'Save changes'}
          </button>
        </div>
      </form>

      {product && (
        <>
          <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h2 className="font-display text-xl font-bold">Wholesale price tiers</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {product.priceTiers.map((t) => (
                <li
                  key={t.id}
                  className="flex items-center justify-between rounded-lg bg-white/5 px-4 py-2 text-sm"
                >
                  <span>
                    {t.minQuantity}+ units → {formatNaira(t.unitPrice)}{' '}
                    {t.label ? `(${t.label})` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => m.deleteTier.mutate(t.id)}
                    className="text-xs text-brand-neon-pink hover:underline"
                  >
                    Delete
                  </button>
                </li>
              ))}
              {product.priceTiers.length === 0 && (
                <p className="text-sm text-white/50">No tiers.</p>
              )}
            </ul>
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                m.upsertTier.mutate(
                  {
                    productId: product.id,
                    data: {
                      minQuantity: Number(tierForm.minQuantity),
                      unitPrice: tierForm.unitPrice,
                      label: tierForm.label || undefined,
                    },
                  },
                  { onSuccess: () => setTierForm({ minQuantity: '', unitPrice: '', label: '' }) },
                );
              }}
            >
              <input
                required
                type="number"
                min={2}
                placeholder="Min qty"
                value={tierForm.minQuantity}
                onChange={(e) => setTierForm({ ...tierForm, minQuantity: e.target.value })}
                className={`${inputClass} w-28`}
              />
              <input
                required
                placeholder="Unit price ₦"
                value={tierForm.unitPrice}
                onChange={(e) => setTierForm({ ...tierForm, unitPrice: e.target.value })}
                className={`${inputClass} w-36`}
              />
              <input
                placeholder="Label"
                value={tierForm.label}
                onChange={(e) => setTierForm({ ...tierForm, label: e.target.value })}
                className={`${inputClass} w-40`}
              />
              <button
                type="submit"
                className="rounded-full bg-brand-gradient px-4 py-2 text-sm font-semibold"
              >
                Add tier
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h2 className="font-display text-xl font-bold">Variants &amp; stock</h2>
            <ul className="mt-3 flex flex-col gap-2">
              {product.variants.map((v) => (
                <li
                  key={v.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white/5 px-4 py-2 text-sm"
                >
                  <div>
                    <span className="font-semibold">{v.name}</span>
                    <span className="ml-2 text-white/50">
                      {v.sku}
                      {v.isDefault ? ' · default' : ''}
                      {v.isActive ? '' : ' · inactive'}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-white/60">
                      Stock
                      <input
                        type="number"
                        min={0}
                        defaultValue={v.inventory?.quantityOnHand ?? 0}
                        aria-label={`Stock for ${v.name}`}
                        className={`${inputClass} ml-2 w-24`}
                        onBlur={(e) => {
                          const value = Number(e.target.value);
                          if (value !== v.inventory?.quantityOnHand) {
                            m.updateInventory.mutate({
                              variantId: v.id,
                              data: { quantityOnHand: value },
                            });
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        m.updateVariant.mutate({ id: v.id, data: { isActive: !v.isActive } })
                      }
                      className="text-xs text-brand-aqua-300 hover:underline"
                    >
                      {v.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
            <form
              className="mt-3 flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                m.createVariant.mutate(
                  {
                    productId: product.id,
                    data: {
                      sku: variantForm.sku,
                      name: variantForm.name,
                      options: {},
                      priceOverride: variantForm.priceOverride || null,
                    },
                  },
                  { onSuccess: () => setVariantForm({ sku: '', name: '', priceOverride: '' }) },
                );
              }}
            >
              <input
                required
                placeholder="SKU"
                value={variantForm.sku}
                onChange={(e) => setVariantForm({ ...variantForm, sku: e.target.value })}
                className={`${inputClass} w-40`}
              />
              <input
                required
                placeholder="Variant name"
                value={variantForm.name}
                onChange={(e) => setVariantForm({ ...variantForm, name: e.target.value })}
                className={`${inputClass} w-40`}
              />
              <input
                placeholder="Price override ₦"
                value={variantForm.priceOverride}
                onChange={(e) => setVariantForm({ ...variantForm, priceOverride: e.target.value })}
                className={`${inputClass} w-40`}
              />
              <button
                type="submit"
                className="rounded-full bg-brand-gradient px-4 py-2 text-sm font-semibold"
              >
                Add variant
              </button>
            </form>
          </section>

          <section className="rounded-2xl border border-white/10 bg-white/5 p-6">
            <h2 className="font-display text-xl font-bold">Images</h2>
            <div className="mt-3 flex flex-wrap gap-3">
              {product.images.map((img) => (
                <figure key={img.id} className="relative w-36">
                  <img
                    src={img.url}
                    alt={img.altText ?? ''}
                    className="aspect-[4/3] w-full rounded-lg object-cover"
                  />
                  <figcaption className="mt-1 flex items-center justify-between text-xs">
                    <input
                      defaultValue={img.altText ?? ''}
                      placeholder="Alt text"
                      aria-label="Image alt text"
                      className="w-24 bg-transparent text-white/60 focus:text-white"
                      onBlur={(e) =>
                        e.target.value !== (img.altText ?? '') &&
                        m.updateImage.mutate({
                          id: img.id,
                          data: { altText: e.target.value || null },
                        })
                      }
                    />
                    <button
                      type="button"
                      onClick={() => m.deleteImage.mutate(img.id)}
                      className="text-brand-neon-pink"
                    >
                      ✕
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
            <form
              className="mt-4 flex flex-wrap items-center gap-3"
              onSubmit={(e) => {
                e.preventDefault();
                const fileInput = e.currentTarget.elements.namedItem('image') as HTMLInputElement;
                const altInput = e.currentTarget.elements.namedItem('altText') as HTMLInputElement;
                const file = fileInput.files?.[0];
                if (!file) return;
                const formData = new FormData();
                formData.set('image', file);
                if (altInput.value) formData.set('altText', altInput.value);
                m.uploadImage.mutate(
                  { productId: product.id, form: formData },
                  { onSuccess: () => e.currentTarget.reset() },
                );
              }}
            >
              <input
                required
                type="file"
                name="image"
                accept="image/jpeg,image/png,image/webp"
                className="text-sm text-white/70"
              />
              <input name="altText" placeholder="Alt text" className={`${inputClass} w-48`} />
              <button
                type="submit"
                disabled={m.uploadImage.isPending}
                className="rounded-full bg-brand-gradient px-4 py-2 text-sm font-semibold disabled:opacity-50"
              >
                {m.uploadImage.isPending ? 'Uploading…' : 'Upload'}
              </button>
            </form>
          </section>
        </>
      )}
    </div>
  );
}
