import { describe, expect, it } from 'vitest';
import {
  extractVaultKey,
  isVaultMediaUrl,
  makeVaultMediaUrl,
} from './localMediaVault';

describe('localMediaVault helpers', () => {
  it('encodes and extracts IndexedDB persistent media URLs cleanly', () => {
    const url = makeVaultMediaUrl('med-12345');
    expect(url).toBe('idb://med-12345');
    expect(isVaultMediaUrl(url)).toBe(true);
    expect(extractVaultKey(url)).toBe('med-12345');
    expect(isVaultMediaUrl('http://localhost:5000/uploads/media/test.mp4')).toBe(false);
    expect(isVaultMediaUrl('blob:http://localhost:5173/abc')).toBe(false);
  });
});
