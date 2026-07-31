import { existsSync } from 'fs';
import { mkdir, writeFile, readFile } from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const assetsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
// Pan-CJK font (covers Simplified Chinese). Downloaded once and cached locally.
const CJK_FONT_URL =
  'https://cdn.jsdelivr.net/gh/notofonts/noto-cjk@main/Sans/OTF/SimplifiedChinese/NotoSansCJKsc-Regular.otf';
const CJK_FONT_PATH = path.join(assetsDir, 'NotoSansCJKsc-Regular.otf');

/** Parse a #rrggbb / #rgb hex string into 0..1 rgb components. */
export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** Lightness of an RGB color in 0..1 (1 = white). */
export function rgbLightness(r: number, g: number, b: number): number {
  return (Math.max(r, g, b) + Math.min(r, g, b)) / 2;
}

/** Approximate lightness from a CMYK color in 0..1. */
export function cmykLightness(c: number, m: number, y: number, k: number): number {
  const r = (1 - c) * (1 - k);
  const g = (1 - m) * (1 - k);
  const b = (1 - y) * (1 - k);
  return rgbLightness(r, g, b);
}

/** Detect any CJK character in a string. */
export function hasCJK(s: string): boolean {
  return /[　-鿿＀-￯]/.test(s) || /[一-鿿]/.test(s);
}

/** Ensure the cached CJK font exists, downloading it on first use. */
export async function ensureCjkFont(): Promise<string> {
  if (existsSync(CJK_FONT_PATH)) return CJK_FONT_PATH;
  await mkdir(assetsDir, { recursive: true });
  const res = await fetch(CJK_FONT_URL);
  if (!res.ok) {
    throw new Error(`Failed to download CJK font (${res.status}). Check network or set a custom fontPath.`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  await writeFile(CJK_FONT_PATH, buf);
  return CJK_FONT_PATH;
}

export { readFile };
