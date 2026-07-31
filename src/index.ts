import { Command } from 'commander';
import { loadConfig } from './config.js';
import { pdfToMarkdown } from './pdfToMarkdown.js';
import { markdownToPdf } from './markdownToPdf.js';

const program = new Command();

program
  .name('pdf-tool')
  .description('PDF <-> Markdown conversion with watermark ignore / add')
  .version('1.0.0');

program
  .command('pdf2md <input>')
  .description('Convert a PDF to Markdown, ignoring watermarks')
  .option('-o, --output <file>', 'output markdown path')
  .option('-c, --config <file>', 'config json path')
  .action(async (input: string, opts: { output?: string; config?: string }) => {
    const config = await loadConfig(opts.config);
    const md = await pdfToMarkdown(input, opts.output, config);
    if (!opts.output) process.stdout.write(md);
    else console.log(`Wrote ${opts.output}`);
  });

program
  .command('md2pdf <input>')
  .description('Convert a Markdown file to PDF, adding a watermark')
  .option('-o, --output <file>', 'output pdf path')
  .option('-c, --config <file>', 'config json path')
  .action(async (input: string, opts: { output?: string; config?: string }) => {
    const { readFile } = await import('fs/promises');
    const config = await loadConfig(opts.config);
    const md = await readFile(input, 'utf8');
    const out = opts.output ?? input.replace(/\.md$/i, '') + '.pdf';
    await markdownToPdf(md, out, config);
    console.log(`Wrote ${out}`);
  });

program.parseAsync(process.argv).catch((e) => {
  console.error(e);
  process.exit(1);
});
