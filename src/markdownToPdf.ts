import MarkdownIt from 'markdown-it';
import puppeteer from 'puppeteer';
import { AppConfig } from './config.js';
import { addTextWatermark } from './watermark.js';

const md = new MarkdownIt({ html: false, linkify: true, breaks: false });

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const CSS = `
* { box-sizing: border-box; }
body {
  font-family: "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "Hiragino Sans GB", sans-serif;
  font-size: 15px;
  line-height: 1.7;
  color: #24292f;
  max-width: 820px;
  margin: 0 auto;
  padding: 24px;
}
h1, h2, h3, h4, h5, h6 { line-height: 1.3; margin: 1.4em 0 0.6em; font-weight: 600; }
h1 { font-size: 2em; border-bottom: 1px solid #eaecef; padding-bottom: .3em; }
h2 { font-size: 1.6em; border-bottom: 1px solid #eaecef; padding-bottom: .3em; }
h3 { font-size: 1.3em; }
h4 { font-size: 1.1em; }
p { margin: 0.8em 0; }
ul, ol { padding-left: 1.6em; margin: 0.8em 0; }
li { margin: 0.3em 0; }
code {
  background: #f6f8fa;
  border-radius: 4px;
  padding: 0.2em 0.4em;
  font-family: "SFMono-Regular", Consolas, "Liberation Mono", monospace;
  font-size: 0.9em;
}
pre {
  background: #f6f8fa;
  border-radius: 6px;
  padding: 16px;
  overflow: auto;
}
pre code { background: transparent; padding: 0; }
blockquote {
  margin: 0.8em 0;
  padding: 0 1em;
  color: #6a737d;
  border-left: 4px solid #dfe2e5;
}
table { border-collapse: collapse; margin: 0.8em 0; }
th, td { border: 1px solid #dfe2e5; padding: 6px 12px; }
hr { border: none; border-top: 1px solid #eaecef; margin: 2em 0; }
img { max-width: 100%; }
a { color: #0969da; text-decoration: none; }
`;

export async function markdownToPdf(
  markdown: string,
  outputPath: string | undefined,
  config: AppConfig,
): Promise<Uint8Array> {
  const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8">
<style>${CSS}</style></head><body>${md.render(markdown)}</body></html>`;

  const browser = await puppeteer.launch({
    headless: true,
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });
    const margin = config.md2pdf.margin;
    const pdfBuf = await page.pdf({
      format: config.md2pdf.pageSize as any,
      printBackground: true,
      margin: { top: margin, right: margin, bottom: margin, left: margin },
    });
    let out: any = new Uint8Array(pdfBuf);
    if (config.md2pdf.watermark.enabled) {
      out = await addTextWatermark(out, config.md2pdf.watermark);
    }
    if (outputPath) {
      const { writeFile } = await import('fs/promises');
      await writeFile(outputPath, out);
    }
    return out;
  } finally {
    await browser.close();
  }
}
