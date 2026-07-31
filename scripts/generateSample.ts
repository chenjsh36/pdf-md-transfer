import { PDFDocument, rgb, degrees } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { writeFile, readFile } from 'fs/promises';
import path from 'path';
import { createRequire } from 'module';
import { ensureCjkFont, hasCJK } from '../src/utils.js';

const require = createRequire(import.meta.url);
const pdfjsDir = path.dirname(require.resolve('pdfjs-dist/package.json'));
const LIBERATION = path.join(pdfjsDir, 'standard_fonts', 'LiberationSans-Regular.ttf');

// English body so text is extractable in the synthetic sample PDF
// (pdf-lib embedded custom fonts lack a ToUnicode map, so CJK glyphs
//  would not be extractable — real-world PDFs normally include one).
// We embed a real TTF (not a base-14 font) so pdf.js in Node can map
// glyphs without fetching standard font data over file:// (which fails).
const SAMPLE_TEXT = [
  '# Sample Document',
  '',
  'This is English sample text used to validate PDF to Markdown conversion.',
  'We want to keep the body and ignore the watermark.',
  '',
  '- Supports parsing',
  '- Ignores light and diagonal watermarks',
  '- Restores headings and lists',
  '',
  '## Section Two',
  '',
  'More body content to test layout restoration, including code and quotes.',
];

async function main() {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const ttf = await readFile(LIBERATION);
  const font = await pdf.embedFont(ttf, { subset: false });

  const wm = 'CONFIDENTIAL';
  const wmSize = 48;

  // Two pages so the repeat-watermark strategy (>= 2 pages) is exercised.
  const pagesText = [SAMPLE_TEXT, ['# Page Two', '', 'This second page repeats the watermark too.', '- Same watermark on every page', '- Body text differs per page']];
  for (const text of pagesText) {
    const page = pdf.addPage([595.28, 841.89]); // A4

    // Normal content (extractable)
    let y = 800;
    for (const line of text) {
      const size = line.startsWith('# ') ? 22 : line.startsWith('## ') ? 17 : 12;
      page.drawText(line, { x: 50, y, size, font, color: rgb(0, 0, 0) });
      y -= size + 8;
    }

    // Diagonal, light-gray repeating watermark tiled across the page.
    // Drawn with the embedded TTF so it IS extractable -> validates ignore logic.
    for (let yy = -60; yy < 841.89 + 60; yy += 140) {
      for (let xx = -160; xx < 595.28 + 160; xx += 220) {
        page.drawText(wm, {
          x: xx,
          y: yy,
          size: wmSize,
          font,
          color: rgb(0.8, 0.8, 0.8),
          opacity: 0.25,
          rotate: degrees(45),
        });
      }
    }
  }

  const bytes = await pdf.save();
  await writeFile('sample.pdf', bytes);
  console.log('Wrote sample.pdf');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

