import fs from 'fs';
import path from 'path';

const DIST_DIR = path.join(process.cwd(), 'dist');
const BASE_PATH = process.env.GITHUB_PAGES_BASE || '/';

function fixAssetPaths(dir) {
  if (!fs.existsSync(dir) || BASE_PATH === '/') return;
  const files = fs.readdirSync(dir);

  for (const file of files) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);

    if (stat.isDirectory()) {
      fixAssetPaths(filePath);
    } else if (file.endsWith('.html') || file.endsWith('.css')) {
      let content = fs.readFileSync(filePath, 'utf-8');

      content = content.replace(/(href|src)="\/(images\/[^"]*)"/g, `$1="${BASE_PATH}$2"`);
      content = content.replace(/(href|src)="\/_astro\/([^"]*)"/g, `$1="${BASE_PATH}_astro/$2"`);
      content = content.replace(/(component-url|renderer-url|before-hydration-url)="\/_astro\/([^"]*)"/g, `$1="${BASE_PATH}_astro/$2"`);
      content = content.replace(/url\(["']?\/images\/([^"')]*)["']?\)/g, `url("${BASE_PATH}images/$1")`);
      content = content.replace(/url\(["']?\/_astro\/([^"')]*)["']?\)/g, `url("${BASE_PATH}_astro/$1")`);

      fs.writeFileSync(filePath, content);
    }
  }
}

fixAssetPaths(DIST_DIR);
console.log(`Asset paths checked (base: ${BASE_PATH})`);
