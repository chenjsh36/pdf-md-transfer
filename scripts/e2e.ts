import { readFile, stat } from 'fs/promises';
import { pdfToMarkdown } from '../src/pdfToMarkdown.js';
import { markdownToPdf } from '../src/markdownToPdf.js';
import { loadConfig } from '../src/config.js';

async function main() {
  const config = await loadConfig();

  // 1) PDF -> Markdown (watermark must be ignored)
  const md = await pdfToMarkdown('sample.pdf', 'sample.md', config);
  const hasBody = md.includes('Sample Document') && md.includes('Supports parsing');
  const leakedWatermark = md.includes('CONFIDENTIAL');
  console.log('[pdf2md] body kept:', hasBody, '| watermark leaked:', leakedWatermark);
  if (!hasBody) throw new Error('Body text was lost during PDF -> Markdown');
  if (leakedWatermark) throw new Error('Watermark text leaked into Markdown');

  // 2) Markdown -> PDF (watermark must be added)
  const out = 'sample-out.pdf';
  await markdownToPdf(md, out, config);
  const info = await stat(out);
  console.log('[md2pdf] wrote', out, info.size, 'bytes');
  if (info.size < 1000) throw new Error('Generated PDF looks too small');

  // 3) Round-trip check on the generated PDF:
  //    - raw read (ignoreWatermark off) must contain the watermark => it really was drawn
  //    - normal read (ignoreWatermark on) must drop it but keep the body
  const rawCfg = { ...config, pdf2md: { ...config.pdf2md, ignoreWatermark: false } };
  const raw = await pdfToMarkdown(out, undefined, rawCfg);
  const clean = await pdfToMarkdown(out, undefined, config);
  const wmDrawn = raw.includes('CONFIDENTIAL');
  const wmStripped = !clean.includes('CONFIDENTIAL');
  const bodyKept = clean.includes('Sample Document') && clean.includes('Supports parsing');
  console.log(
    '[round-trip] watermark drawn:',
    wmDrawn,
    '| stripped again:',
    wmStripped,
    '| body kept:',
    bodyKept,
  );
  if (!wmDrawn) throw new Error('No watermark found in the generated PDF');
  if (!wmStripped) throw new Error('Watermark not ignored when re-reading the generated PDF');
  if (!bodyKept) throw new Error('Body text lost on round-trip');

  console.log('\nE2E OK');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
