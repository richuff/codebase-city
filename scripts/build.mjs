import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

async function build() {
  const distDir = path.join(root, 'dist');
  await fs.mkdir(distDir, { recursive: true });

  const result = await esbuild.build({
    entryPoints: [path.join(root, 'ui', 'app.js')],
    bundle: true,
    minify: true,
    format: 'iife',
    platform: 'browser',
    target: ['es2022'],
    write: false,
  });

  const bundledJs = result.outputFiles[0].text;
  const htmlTemplate = await fs.readFile(path.join(root, 'ui', 'index.html'), 'utf8');
  const cssText = await fs.readFile(path.join(root, 'ui', 'styles.css'), 'utf8');

  const finalHtml = htmlTemplate
    .replace('/*__INLINE_CSS__*/', () => cssText)
    .replace('/*__INLINE_JS__*/', () => bundledJs);

  await fs.writeFile(path.join(distDir, 'app.html'), finalHtml, 'utf8');
  console.log(`Built dist/app.html (${(Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1)} KB)`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
