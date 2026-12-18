import { useState } from 'react';
import { formatNaira } from '@bubblerush/shared';
import {
  useCoupons,
  useDiscounts,
  useSaveCoupon,
  useSaveDiscount,
  type CouponRow,
  type DiscountRow,
} from '@/features/admin/use-management';
import { Card, Empty, Loading, btnPrimary, inputCls } from '@/components/admin/ui';

const emptyCoupon = {
  code: '',
  type: 'PERCENTAGE',
  value: '',
  minOrderAmount: '',
  maxDiscountAmount: '',
  usageLimit: '',
  usageLimitPerUser: '',
  startsAt: '',
  endsAt: '',
  isActive: true,
  description: '',
};

export function AdminPromotionsPage() {
  const { data: discounts, isLoading: dLoading } = useDiscounts();
  const { data: coupons, isLoading: cLoading } = useCoupons();
  const saveDiscount = useSaveDiscount();
  const saveCoupon = useSaveCoupon();
  const [couponForm, setCouponForm] = useState(emptyCoupon);
  const [editingCoupon, setEditingCoupon] = useState<CouponRow | null>(null);
  const [discountForm, setDiscountForm] = useState({
    name: '',
    type: 'PERCENTAGE',
    value: '',
    scope: 'STORE',
    startsAt: '',
    endsAt: '',
    isActive: true,
  });
  const [editingDiscount, setEditingDiscount] = useState<DiscountRow | null>(null);
  const [error, setError] = useState('');

  const num = (v: string) => (v === '' ? null : Number(v));
  const couponBody = (f: typeof couponForm) => ({
    code: f.code,
    description: f.description || undefined,
    type: f.type,
    value: f.value,
    minOrderAmount: num(f.minOrderAmount)?.toFixed(2),
    maxDiscountAmount: num(f.maxDiscountAmount)?.toFixed(2),
    usageLimit: num(f.usageLimit),
    usageLimitPerUser: num(f.usageLimitPerUser),
    startsAt: f.startsAt || new Date().toISOString(),
    endsAt: f.endsAt || null,
    isActive: f.isActive,
  });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="font-display text-3xl font-extrabold">Promotions</h1>
      {error && (
        <p className="rounded-lg bg-rose-500/15 px-4 py-2 text-sm text-rose-300">{error}</p>
      )}

      <Card title="Coupons">
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <input
            className={inputCls}
            placeholder="CODE"
            value={couponForm.code}
            onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value.toUpperCase() })}
          />
          <select
            className={inputCls}
            value={couponForm.type}
            onChange={(e) => setCouponForm({ ...couponForm, type: e.target.value })}
          >
            <option value="PERCENTAGE">% off</option>
            <option value="FIXED_AMOUNT">₦ fixed off</option>
          </select>
          <input
            className={inputCls}
            type="number"
            placeholder="Value (% or ₦)"
            value={couponForm.value}
            onChange={(e) => setCouponForm({ ...couponForm, value: e.target.value })}
          />
          <input
            className={inputCls}
            type="number"
            placeholder="Min order ₦ (opt)"
            value={couponForm.minOrderAmount}
            onChange={(e) => setCouponForm({ ...couponForm, minOrderAmount: e.target.value })}
          />
          <input
            className={inputCls}
            type="number"
            placeholder="Max discount ₦ (opt)"
            value={couponForm.maxDiscountAmount}
            onChange={(e) => setCouponForm({ ...couponForm, maxDiscountAmount: e.target.value })}
          />
          <input
            className={inputCls}
            type="number"
            placeholder="Usage limit (opt)"
            value={couponForm.usageLimit}
            onChange={(e) => setCouponForm({ ...couponForm, usageLimit: e.target.value })}
          />
          <input
            className={inputCls}
            type="number"
            placeholder="Per-customer limit (opt)"
            value={couponForm.usageLimitPerUser}
            onChange={(e) => setCouponForm({ ...couponForm, usageLimitPerUser: e.target.value })}
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              className={`${inputCls} flex-1`}
              value={couponForm.startsAt}
              onChange={(e) => setCouponForm({ ...couponForm, startsAt: e.target.value })}
            />
            <input
              type="date"
              className={`${inputCls} flex-1`}
              value={couponForm.endsAt}
              onChange={(e) => setCouponForm({ ...couponForm, endsAt: e.target.value })}
            />
          </div>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className={btnPrimary}
            disabled={!couponForm.code || !couponForm.value || saveCoupon.isPending}
            onClick={() =>
              saveCoupon.mutate(
                { id: editingCoupon?.id, data: couponBody(couponForm) },
                {
                  onSuccess: () => {
                    setCouponForm(emptyCoupon);
                    setEditingCoupon(null);
                    setError('');
                  },
                  onError: (e) => setError((e as Error).message),
                },
              )
            }
          >
            {editingCoupon ? 'Save coupon' : 'Create coupon'}
          </button>
          {editingCoupon && (
            <button
              type="button"
              className="text-sm text-white/60"
              onClick={() => {
                setEditingCoupon(null);
                setCouponForm(emptyCoupon);
              }}
            >
              Cancel edit
            </button>
          )}
        </div>
        <div className="mt-4 overflow-x-auto">
          {cLoading || !coupons ? (
            <Loading />
          ) : coupons.length === 0 ? (
            <Empty text="No coupons yet." />
          ) : (
            <table className="w-full min-w-[720px] text-sm">
              <thead className="text-left text-xs uppercase text-white/50">
                <tr>
                  <th className="px-2 py-2">Code</th>
                  <th>Value</th>
                  <th>Limits</th>
                  <th>Used</th>
                  <th>Window</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id} className="border-t border-white/5">
                    <td className="px-2 py-2 font-mono">{c.code}</td>
                    <td>{c.type === 'PERCENTAGE' ? `${c.value}%` : formatNaira(c.value)}</td>
                    <td className="text-xs text-white/60">
                      {c.minOrderAmount && `min ₦${c.minOrderAmount} `}
                      {c.maxDiscountAmount && `cap ₦${c.maxDiscountAmount} `}
                      {c.usageLimitPerUser && `${c.usageLimitPerUser}/cust `}
                      {c.usageLimit && `${c.usageLimit} total`}
                    </td>
                    <td>
                      {c.timesRedeemed}
                      {c.usageLimit ? `/${c.usageLimit}` : ''}
                    </td>
                    <td className="text-xs text-white/60">
                      {new Date(c.startsAt).toLocaleDateString()} →{' '}
                      {c.endsAt ? new Date(c.endsAt).toLocaleDateString() : '∞'}
                    </td>
                    <td>{c.isActive ? 'Active' : <span className="text-white/40">Off</span>}</td>
                    <td>
                      <button
                        type="button"
                        className="text-xs text-brand-aqua-300"
                        onClick={() => {
                          setEditingCoupon(c);
                          setCouponForm({
                            code: c.code,
                            type: c.type,
                            value: c.value,
                            minOrderAmount: c.minOrderAmount ?? '',
                            maxDiscountAmount: c.maxDiscountAmount ?? '',
                            usageLimit: c.usageLimit?.toString() ?? '',
                            usageLimitPerUser: c.usageLimitPerUser?.toString() ?? '',
                            startsAt: c.startsAt.slice(0, 10),
                            endsAt: c.endsAt?.slice(0, 10) ?? '',
                            isActive: c.isActive,
                            description: c.description ?? '',
                          });
                        }}
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Card>

      <Card title="Automatic discounts">
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <input
            className={inputCls}
            placeholder="Discount name"
            value={discountForm.name}
            onChange={(e) => setDiscountForm({ ...discountForm, name: e.target.value })}
          />
          <select
            className={inputCls}
            value={discountForm.type}
            onChange={(e) => setDiscountForm({ ...discountForm, type: e.target.value })}
          >
            <option value="PERCENTAGE">% off</option>
            <option value="FIXED_AMOUNT">₦ fixed off</option>
          </select>
          <input
            className={inputCls}
            type="number"
            placeholder="Value"
            value={discountForm.value}
            onChange={(e) => setDiscountForm({ ...discountForm, value: e.target.value })}
          />
          <select
            className={inputCls}
            value={discountForm.scope}
            onChange={(e) => setDiscountForm({ ...discountForm, scope: e.target.value })}
          >
            <option value="STORE">Store-wide</option>
            <option value="CATEGORY">Category</option>
            <option value="PRODUCT">Product</option>
          </select>
          <button
            type="button"
            className={btnPrimary}
            disabled={!discountForm.name || !discountForm.value || saveDiscount.isPending}
            onClick={() =>
              saveDiscount.mutate(
                {
                  id: editingDiscount?.id,
                  data: {
                    ...discountForm,
                    startsAt: discountForm.startsAt || new Date().toISOString(),
                    endsAt: discountForm.endsAt || null,
                  },
                },
                {
                  onSuccess: () => {
                    setDiscountForm({
                      name: '',
                      type: 'PERCENTAGE',
                      value: '',
                      scope: 'STORE',
                      startsAt: '',
                      endsAt: '',
                      isActive: true,
                    });
                    setEditingDiscount(null);
                    setError('');
                  },
                  onError: (e) => setError((e as Error).message),
                },
              )
            }
          >
            {editingDiscount ? 'Save discount' : 'Create discount'}
          </button>
        </div>
        {dLoading || !discounts ? (
          <Loading />
        ) : discounts.length === 0 ? (
          <Empty text="No automatic discounts yet." />
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-xs uppercase text-white/50">
              <tr>
                <th className="py-2">Name</th>
                <th>Value</th>
                <th>Scope</th>
                <th>Window</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {discounts.map((d) => (
                <tr key={d.id} className="border-t border-white/5">
                  <td className="py-2">{d.name}</td>
                  <td>{d.type === 'PERCENTAGE' ? `${d.value}%` : formatNaira(d.value)}</td>
                  <td>
                    {d.scope}
                    {d.product ? ` · ${d.product.name}` : d.category ? ` · ${d.category.name}` : ''}
                  </td>
                  <td className="text-xs text-white/60">
                    {new Date(d.startsAt).toLocaleDateString()} →{' '}
                    {d.endsAt ? new Date(d.endsAt).toLocaleDateString() : '∞'}
                  </td>
                  <td>{d.isActive ? 'Active' : 'Off'}</td>
                  <td>
                    <button
                      type="button"
                      className="text-xs text-brand-aqua-300"
                      onClick={() => {
                        setEditingDiscount(d);
                        setDiscountForm({
                          name: d.name,
                          type: d.type,
                          value: d.value,
                          scope: d.scope,
                          startsAt: d.startsAt.slice(0, 10),
                          endsAt: d.endsAt?.slice(0, 10) ?? '',
                          isActive: d.isActive,
                        });
                      }}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
