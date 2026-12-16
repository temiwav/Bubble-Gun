/**
 * Content-sniffing validation for uploaded images. The client-supplied MIME type is
 * never trusted — the file signature (magic bytes) is checked instead.
 */

export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function isJpeg(buf: Buffer): boolean {
  return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
}

function isPng(buf: Buffer): boolean {
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  return buf.length >= 8 && sig.every((b, i) => buf[i] === b);
}

function isWebp(buf: Buffer): boolean {
  return (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  );
}

/** Detected image kind from magic bytes, or null for anything else. */
export function sniffImageType(buf: Buffer): 'jpg' | 'png' | 'webp' | null {
  if (isJpeg(buf)) return 'jpg';
  if (isPng(buf)) return 'png';
  if (isWebp(buf)) return 'webp';
  return null;
}

/**
 * Full upload validation: size cap, declared type allowed, and the file signature
 * must match the declared type. Returns the canonical file extension.
 */
export function validateImageUpload(
  buf: Buffer,
  declaredMime: string,
): { valid: true; ext: string } | { valid: false; reason: string } {
  if (buf.length === 0) return { valid: false, reason: 'Empty file' };
  if (buf.length > MAX_IMAGE_BYTES) return { valid: false, reason: 'Image exceeds 5 MB' };
  const ext = ALLOWED_IMAGE_TYPES[declaredMime];
  if (!ext) return { valid: false, reason: 'Only JPEG, PNG and WebP images are allowed' };
  if (sniffImageType(buf) !== ext) {
    return { valid: false, reason: 'File content does not match an allowed image format' };
  }
  return { valid: true, ext };
}
