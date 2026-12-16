import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { AppProviders } from '@/app/providers';
import { HomePage } from './HomePage';
import type { ProductListResponse, ProductSummary } from '@/lib/types';

function renderHome() {
  return render(
    <AppProviders>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </AppProviders>,
  );
}

const sampleProduct: ProductSummary = {
  id: 'p1',
  name: 'Turbo Blaster Bubble Gun',
  slug: 'turbo-blaster',
  description: 'A bubble gun',
  status: 'ACTIVE',
  category: { id: 'c1', name: 'Bubble Guns', slug: 'bubble-guns' },
  basePrice: '3500.00',
  compareAtPrice: null,
  lowestTierPrice: '2900.00',
  minOrderQuantity: 5,
  isFeatured: true,
  isNew: true,
  images: [],
  priceTiers: [{ minQuantity: 10, unitPrice: '2900.00', label: null }],
  stockAvailable: 100,
  inStock: true,
  badges: ['FEATURED', 'NEW'],
  variantCount: 1,
};

const listResponse: ProductListResponse = {
  items: [sampleProduct],
  page: 1,
  pageSize: 12,
  total: 1,
  totalPages: 1,
};

function mockCatalogueFetch() {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/catalogue/categories')) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          data: [{ id: 'c1', name: 'Bubble Guns', slug: 'bubble-guns', productCount: 1 }],
        }),
      } as Response;
    }
    return { ok: true, status: 200, json: async () => ({ data: listResponse }) } as Response;
  });
}

describe('HomePage', () => {
  it('shows the brand tagline hero', () => {
    mockCatalogueFetch();
    renderHome();
    expect(
      screen.getByRole('heading', { name: 'Wholesale Prices. Unlimited Fun.' }),
    ).toBeInTheDocument();
  });

  it('renders catalogue products from the API', async () => {
    mockCatalogueFetch();
    renderHome();
    expect((await screen.findAllByText('Turbo Blaster Bubble Gun')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Featured').length).toBeGreaterThan(0);
  });

  it('shows a search box and sort control', () => {
    mockCatalogueFetch();
    renderHome();
    expect(screen.getByRole('searchbox', { name: /search products/i })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /sort/i })).toBeInTheDocument();
  });
});
