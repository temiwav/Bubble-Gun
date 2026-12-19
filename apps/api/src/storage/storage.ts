import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, normalize, sep, resolve } from 'node:path';
import { env } from '../config/env.js';

/** Stored object descriptor returned to the database layer. */
export interface StoredObject {
  storageKey: string;
  url: string;
}

/** Abstraction over object storage so a real provider (S3, R2, …) can be dropped in
 * without touching module code. */
export interface StorageProvider {
  put(storageKey: string, data: Buffer, contentType: string): Promise<StoredObject>;
  delete(storageKey: string): Promise<void>;
}

/**
 * Development-compatible provider: writes files under a local directory and exposes
 * them through the API's /uploads static route. No credentials required.
 */
export class LocalStorageProvider implements StorageProvider {
  constructor(
    private readonly rootDir: string,
    private readonly publicBaseUrl = '/uploads',
  ) {}

  private pathFor(storageKey: string): string {
    const path = normalize(join(this.rootDir, storageKey));
    if (!path.startsWith(normalize(this.rootDir) + sep)) {
      throw new Error(`Invalid storage key: ${storageKey}`);
    }
    return path;
  }

  async put(storageKey: string, data: Buffer): Promise<StoredObject> {
    const path = this.pathFor(storageKey);
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, data);
    return { storageKey, url: `${this.publicBaseUrl}/${storageKey}` };
  }

  async delete(storageKey: string): Promise<void> {
    await unlink(this.pathFor(storageKey)).catch(() => undefined);
  }
}

/**
 * Supabase Storage provider for hosts with ephemeral filesystems (Vercel
 * functions). Objects go to a public bucket — product images are public by
 * design — and are served from Supabase's CDN edge cache. The secret/service
 * key is used server-side only; it is required because uploads bypass the
 * bucket's row policies.
 */
export class SupabaseStorageProvider implements StorageProvider {
  constructor(
    private readonly supabaseUrl: string,
    private readonly secretKey: string,
    private readonly bucket: string,
  ) {}

  async put(storageKey: string, data: Buffer, contentType: string): Promise<StoredObject> {
    const res = await fetch(
      `${this.supabaseUrl}/storage/v1/object/${this.bucket}/${storageKey}`,
      {
        method: 'POST',
        headers: {
          apikey: this.secretKey,
          Authorization: `Bearer ${this.secretKey}`,
          'Content-Type': contentType,
          'x-upsert': 'true',
        },
        body: new Uint8Array(data),
      },
    );
    if (!res.ok) {
      throw new Error(`Supabase storage upload failed with HTTP ${res.status}`);
    }
    return {
      storageKey,
      url: `${this.supabaseUrl}/storage/v1/object/public/${this.bucket}/${storageKey}`,
    };
  }

  async delete(storageKey: string): Promise<void> {
    await fetch(`${this.supabaseUrl}/storage/v1/object/${this.bucket}/${storageKey}`, {
      method: 'DELETE',
      headers: {
        apikey: this.secretKey,
        Authorization: `Bearer ${this.secretKey}`,
      },
    }).catch(() => undefined);
  }
}

export function createStorageProvider(rootDir?: string, publicBaseUrl?: string): StorageProvider {
  if (env.STORAGE_PROVIDER === 'supabase') {
    return new SupabaseStorageProvider(
      env.SUPABASE_URL!,
      env.SUPABASE_SECRET_KEY!,
      env.SUPABASE_STORAGE_BUCKET,
    );
  }
  return new LocalStorageProvider(
    rootDir ?? resolve(env.UPLOAD_DIR),
    publicBaseUrl ?? env.UPLOAD_PUBLIC_URL,
  );
}
