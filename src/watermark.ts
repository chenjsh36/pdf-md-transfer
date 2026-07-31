import { PDFDocument, rgb, degrees, StandardFonts } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { readFile } from 'fs/promises';
import { WatermarkAddConfig } from './config.js';
import { ensureCjkFont, hexToRgb, hasCJK } from './utils.js';

/**
 * Overlay a semi-transparent, rotated text watermark on every page of a PDF.
 * Returns the bytes of the new PDF. Latin text uses the built-in Helvetica font;
 * any CJK character triggers embedding of a bundled CJK font.
 */
export async function addTextWatermark(
  pdfBytes: Uint8Array,
  cfg: WatermarkAddConfig,
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.load(pdfBytes);
  pdfDoc.registerFontkit(fontkit);

  let font: Awaited<ReturnType<typeof pdfDoc.embedFont>>;
  if (hasCJK(cfg.text)) {
    const fp = await ensureCjkFont();
    const data = await readFile(fp);
    font = await pdfDoc.embedFont(data, { subset: false });
  } else {
    font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  }

  const [r, g, b] = hexToRgb(cfg.color);
  const color = rgb(r, g, b);

  for (const page of pdfDoc.getPages()) {
    const { width, height } = page.getSize();

    if (cfg.density === 'single') {
      page.drawText(cfg.text, {
        x: width / 2 - font.widthOfTextAtSize(cfg.text, cfg.fontSize) / 2,
        y: height / 2,
        size: cfg.fontSize,
        font,
        color,
        opacity: cfg.opacity,
        rotate: degrees(cfg.angle),
      });
      continue;
    }

    // Tile across the page, starting slightly off-canvas so edges are covered.
    const tw = font.widthOfTextAtSize(cfg.text, cfg.fontSize);
    const dx = tw + cfg.fontSize * 2;
    const dy = cfg.fontSize * 4;
    for (let y = -dy; y < height + dy; y += dy) {
      for (let x = -dx; x < width + dx; x += dx) {
        page.drawText(cfg.text, {
          x,
          y,
          size: cfg.fontSize,
          font,
          color,
          opacity: cfg.opacity,
          rotate: degrees(cfg.angle),
        });
      }
    }
  }

  return pdfDoc.save();
}
