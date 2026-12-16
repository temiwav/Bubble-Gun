import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import { AppProviders } from '@/app/providers';
import { HomePage } from './HomePage';

function renderHome() {
  return render(
    <AppProviders>
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>
    </AppProviders>,
  );
}

function mockFetch(response: { ok: boolean; status: number; body: unknown }) {
  return vi.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: response.ok,
    status: response.status,
    statusText: '',
    json: async () => response.body,
  } as Response);
}

describe('HomePage', () => {
  it('shows the brand and tagline', () => {
    mockFetch({ ok: true, status: 200, body: { data: { status: 'ok' } } });
    renderHome();
    expect(screen.getByText('BubbleRush')).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: 'Wholesale Prices. Unlimited Fun.' }),
    ).toBeInTheDocument();
  });

  it('reports API online when the health check succeeds', async () => {
    const fetchSpy = mockFetch({
      ok: true,
      status: 200,
      body: {
        data: {
          status: 'ok',
          service: 'bubblerush-api',
          version: 'test',
          uptimeSeconds: 1,
          timestamp: new Date().toISOString(),
        },
      },
    });
    renderHome();
    expect(await screen.findByText('API online')).toBeInTheDocument();
    expect(fetchSpy).toHaveBeenCalledWith('/api/v1/health', expect.anything());
  });

  it('reports API offline when the health check fails', async () => {
    mockFetch({
      ok: false,
      status: 503,
      body: { error: { code: 'UNAVAILABLE', message: 'down' } },
    });
    renderHome();
    expect(await screen.findByText('API offline')).toBeInTheDocument();
  });
});
