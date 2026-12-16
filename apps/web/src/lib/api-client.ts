import { API_PREFIX, apiErrorSchema, type ApiSuccess } from '@bubblerush/shared';
import { config } from './config';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

/** Typed fetch wrapper for the BubbleRush API. Sends cookies for session auth. */
export async function apiGet<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${config.apiBaseUrl}${API_PREFIX}${path}`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
    ...init,
  });

  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const parsed = apiErrorSchema.safeParse(body);
    if (parsed.success) {
      const { code, message, details } = parsed.data.error;
      throw new ApiClientError(response.status, code, message, details);
    }
    throw new ApiClientError(response.status, 'UNKNOWN_ERROR', response.statusText);
  }

  return (body as ApiSuccess<T>).data;
}
