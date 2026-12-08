import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SITE_DIR = path.join(REPO_ROOT, '_site');

/**
 * Assembles a self-contained static deploy bundle in `_site/` for GitHub Pages
 * and static hosts without exposing CLI scripts, tests, or `.env` files.
 */
async function buildPagesBundle() {
  await fs.rm(SITE_DIR, { recursive: true, force: true });
  await fs.mkdir(SITE_DIR, { recursive: true });

  await fs.cp(path.join(REPO_ROOT, 'public'), SITE_DIR, { recursive: true });
  await fs.cp(path.join(REPO_ROOT, 'src'), path.join(SITE_DIR, 'src'), { recursive: true });
  await fs.cp(path.join(REPO_ROOT, 'config'), path.join(SITE_DIR, 'config'), { recursive: true });
  await fs.cp(path.join(REPO_ROOT, 'data'), path.join(SITE_DIR, 'data'), { recursive: true });

  const buildVersion = Date.now().toString(36);
  const entries = await fs.readdir(SITE_DIR, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue;
    const htmlPath = path.join(SITE_DIR, entry.name);
    const raw = await fs.readFile(htmlPath, 'utf8');
    const rewritten = raw
      .replace(/(["'])\.\.\/src\//g, '$1src/')
      .replace(/(["'])\.\.\/config\//g, '$1config/')
      .replace(/(["'])\.\.\/data\//g, '$1data/')
      .replace(/\?v=[^"']+/g, `?v=${buildVersion}`);
    await fs.writeFile(htmlPath, rewritten, 'utf8');
  }

  console.log(`Built static Pages bundle -> ${SITE_DIR}`);
}

buildPagesBundle().catch(err => {
  console.error('build:pages failed:', err.message);
  process.exit(1);
});
