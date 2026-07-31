import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFile } from 'fs/promises';
import { addTextWatermark } from '../src/watermark.js';
import { loadConfig } from '../src/config.js';

async function main() {
  const cfg = await loadConfig();
  // Build a dummy PDF with some text
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  page.drawText('Hello world', { x: 50, y: 800, size: 20, font, color: rgb(0, 0, 0) });
  const bytes = await pdf.save();

  // Overlay a CJK watermark (exercises ensureCjkFont + embedding)
  const out = await addTextWatermark(bytes, { ...cfg.md2pdf.watermark, text: '机密文档' });
  await writeFile('watermark-test.pdf', out);
  console.log('wrote watermark-test.pdf', out.length, 'bytes; CJK watermark:', cfg.md2pdf.watermark.text);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
