import { describe, expect, it } from 'vitest';
import { MAX_IMAGE_BYTES, sniffImageType, validateImageUpload } from './image-validation.js';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const WEBP = Buffer.from('RIFF\x00\x00\x00\x00WEBPVP8 ', 'binary');
const EXE = Buffer.from('MZ\x90\x00\x03\x00\x00\x00', 'binary');
const HTML = Buffer.from('<html><body>x</body></html>');
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

describe('sniffImageType', () => {
  it('detects real image signatures', () => {
    expect(sniffImageType(PNG)).toBe('png');
    expect(sniffImageType(JPEG)).toBe('jpg');
    expect(sniffImageType(WEBP)).toBe('webp');
  });

  it('rejects executables and markup disguised as images', () => {
    expect(sniffImageType(EXE)).toBeNull();
    expect(sniffImageType(HTML)).toBeNull();
    expect(sniffImageType(SVG)).toBeNull();
  });
});

describe('validateImageUpload', () => {
  it('accepts a real PNG declared as image/png', () => {
    const r = validateImageUpload(PNG, 'image/png');
    expect(r).toEqual({ valid: true, ext: 'png' });
  });

  it('rejects a fake PNG (declared image/png, actually HTML)', () => {
    const r = validateImageUpload(HTML, 'image/png');
    expect(r.valid).toBe(false);
  });

  it('rejects an executable declared as image/jpeg', () => {
    const r = validateImageUpload(EXE, 'image/jpeg');
    expect(r.valid).toBe(false);
  });

  it('rejects disallowed MIME types even when content is benign', () => {
    const r = validateImageUpload(SVG, 'image/svg+xml');
    expect(r.valid).toBe(false);
    const gif = Buffer.from('GIF89a', 'binary');
    expect(validateImageUpload(gif, 'image/gif').valid).toBe(false);
  });

  it('rejects mismatched declared type vs content', () => {
    const r = validateImageUpload(PNG, 'image/jpeg');
    expect(r.valid).toBe(false);
  });

  it('enforces the 5 MB limit', () => {
    const big = Buffer.alloc(MAX_IMAGE_BYTES + 1, 0xff);
    expect(validateImageUpload(big, 'image/jpeg').valid).toBe(false);
    expect(validateImageUpload(Buffer.alloc(0), 'image/png').valid).toBe(false);
  });
});
