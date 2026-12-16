import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join, normalize, sep } from 'node:path';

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

export function createStorageProvider(rootDir: string, publicBaseUrl?: string): StorageProvider {
  return new LocalStorageProvider(rootDir, publicBaseUrl);
}
