import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import { createRequire } from 'module';
import { pathToFileURL } from 'url';
import path from 'path';
import { readFile, writeFile } from 'fs/promises';
import { AppConfig } from './config.js';
import { rgbLightness, cmykLightness } from './utils.js';

const require = createRequire(import.meta.url);
const pdfjsDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
pdfjsLib.GlobalWorkerOptions.workerSrc = pathToFileURL(
  path.join(pdfjsDir, 'legacy', 'build', 'pdf.worker.min.mjs'),
).href;
const cMapUrl = pathToFileURL(path.join(pdfjsDir, 'cmaps')).href.replace(/([^/])$/, '$1/');
const standardFontDataUrl = pathToFileURL(path.join(pdfjsDir, 'standard_fonts')).href.replace(
  /([^/])$/,
  '$1/',
);

interface Item {
  str: string;
  x: number;
  y: number; // top-based, descending = lower on page
  w: number;
  h: number;
  font: string;
  light: number; // 0..1 fill lightness
  rot: number; // 0..180, deviation from horizontal
  isW: boolean;
}

/** Rotation of a text transform matrix, expressed as deviation-from-horizontal (0..180). */
function angleOf(t: number[]): number {
  const deg = (Math.atan2(t[1], t[0]) * 180) / Math.PI;
  return ((deg % 180) + 180) % 180;
}

/**
 * pdf.js emits colour components on a 0..255 scale for setFillRGBColor, while other
 * operators use 0..1. Normalise so lightness is always comparable.
 */
function norm(args: ArrayLike<number>): number[] {
  // args can be a Uint8ClampedArray, so copy into a plain array before dividing.
  const arr = Array.from(args);
  return arr.some((v) => v > 1) ? arr.map((v) => v / 255) : arr;
}

/** Walk the operator list to recover the fill lightness of each drawn text run. */
async function getColorsAligned(page: any): Promise<number[]> {
  const opList = await page.getOperatorList();
  const OPS: any = (pdfjsLib as any).OPS;
  const fns = opList.fnArray;
  const args = opList.argsArray;
  let cur = 0; // default black
  const colors: number[] = [];
  for (let i = 0; i < fns.length; i++) {
    const fn = fns[i];
    const a = args[i];
    if (fn === OPS.setFillRGBColor) {
      const c = norm(a as number[]);
      cur = rgbLightness(c[0], c[1], c[2]);
    } else if (fn === OPS.setFillGray) cur = norm(a as number[])[0];
    else if (fn === OPS.setFillCMYKColor) {
      const c = norm(a as number[]);
      cur = cmykLightness(c[0], c[1], c[2], c[3]);
    } else if (fn === OPS.setFillColor) {
      if (!a) continue;
      const c = norm(a as number[]);
      if (c.length === 3) cur = rgbLightness(c[0], c[1], c[2]);
      else if (c.length === 1) cur = c[0];
      else if (c.length === 4) cur = cmykLightness(c[0], c[1], c[2], c[3]);
    } else if (fn === OPS.showText || fn === OPS.showSpacedText) {
      colors.push(cur);
    }
  }
  return colors;
}

function buildLines(items: Item[], medianH: number): string {
  const valid = items.filter((i) => !i.isW && i.str.trim().length > 0);
  if (valid.length === 0) return '';
  valid.sort((a, b) => b.y - a.y || a.x - b.x);

  const lines: Item[][] = [];
  const tol = Math.max(2, medianH * 0.4);
  let cur: Item[] = [];
  let curY = valid[0].y;
  for (const it of valid) {
    if (Math.abs(it.y - curY) > tol) {
      lines.push(cur);
      cur = [];
      curY = it.y;
    }
    cur.push(it);
  }
  if (cur.length) lines.push(cur);

  let out = '';
  let prevTop = Infinity;
  for (const line of lines) {
    const topY = Math.min(...line.map((i) => i.y));
    const maxH = Math.max(...line.map((i) => i.h));
    const text = line.map((i) => i.str).join('');
    const t = text.trimStart();

    // paragraph break if vertical gap from previous line is large
    if (prevTop !== Infinity && prevTop - topY > medianH * 1.5) out += '\n';

    let prefix = '';
    if (maxH > medianH * 1.25) {
      const level = Math.min(6, Math.max(1, Math.round(maxH / medianH)));
      prefix = '#'.repeat(level) + ' ';
    }

    let body = text;
    if (/^[•·\-*]\s/.test(t)) body = '- ' + t.replace(/^[•·\-*]\s/, '');
    else if (/^(\d+)[.)]\s/.test(t)) body = '1. ' + t.replace(/^(\d+)[.)]\s/, '');

    out += prefix + body + '\n';
    prevTop = topY;
  }
  return out;
}

export async function pdfToMarkdown(
  inputPath: string,
  outputPath: string | undefined,
  config: AppConfig,
): Promise<string> {
  const data = new Uint8Array(await readFile(inputPath));
  const doc = await (pdfjsLib as any)
    .getDocument({ data, cMapUrl, cMapPacked: true, standardFontDataUrl })
    .promise;

  const cfg = config.pdf2md;
  const strategies = new Set(cfg.watermarkStrategies);
  const totalPages = doc.numPages;

  const pages: { items: Item[]; medianH: number }[] = [];
  const freq = new Map<string, number>();

  for (let p = 1; p <= totalPages; p++) {
    const page = await doc.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const colors = await getColorsAligned(page);

    const items: Item[] = [];
    let colorIdx = 0;
    let lastLight = 0;
    for (const it of tc.items as any[]) {
      if (!('str' in it)) continue;
      const t = it.transform;
      const x = t[4];
      const y = vp.height - t[5];
      const h = Math.hypot(t[2], t[3]) || Math.hypot(t[0], t[1]);
      const nonEmpty = it.str.trim().length > 0;
      const light = nonEmpty
        ? colors[colorIdx] ?? (colors.length ? colors[colors.length - 1] : 0)
        : lastLight;
      if (nonEmpty && colorIdx < colors.length) colorIdx++;
      lastLight = light;
      items.push({
        str: it.str,
        x,
        y,
        w: it.width || 0,
        h,
        font: it.fontName || '',
        light,
        rot: angleOf(t),
        isW: false,
      });
    }

    const localStrs = new Set(items.map((i) => i.str.trim()).filter((s) => s.length > 0));
    for (const s of localStrs) freq.set(s, (freq.get(s) || 0) + 1);

    const hs = items.map((i) => i.h).sort((a, b) => a - b);
    const medianH = hs.length ? hs[Math.floor(hs.length / 2)] : 12;
    pages.push({ items, medianH });
  }

  // Strategy: repeat — text that appears on >= ratio of pages is a watermark.
  // Require at least 2 pages so single-page docs don't flag everything.
  if (cfg.ignoreWatermark && strategies.has('repeat')) {
    const minPages = Math.max(2, Math.ceil(cfg.repeatMinPagesRatio * totalPages));
    for (const pg of pages) {
      for (const it of pg.items) {
        const s = it.str.trim();
        if (s.length > 0 && (freq.get(s) || 0) >= minPages) it.isW = true;
      }
    }
  }

  // Per-item strategies: color (light) and rotation (diagonal).
  if (cfg.ignoreWatermark) {
    for (const pg of pages) {
      for (const it of pg.items) {
        let w = false;
        if (strategies.has('color') && it.light > cfg.colorThreshold) w = true;
        if (strategies.has('rotation') && it.rot > cfg.rotationThresholdDeg) w = true;
        if (w) it.isW = true;
      }
    }
  }

  let md = '';
  pages.forEach((pg, i) => {
    const lines = buildLines(pg.items, pg.medianH);
    md += (i > 0 ? '\n---\n\n' : '') + lines + '\n';
  });

  if (outputPath) await writeFile(outputPath, md, 'utf8');
  return md;
}
