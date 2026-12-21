import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const readmePath = path.join(rootDir, 'README.md');
const readme = fs.readFileSync(readmePath, 'utf8');

let failed = false;

// Check relative markdown links in README.md and docs/*.md
const mdFiles = [
  'README.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'CHANGELOG.md',
  ...fs
    .readdirSync(path.join(rootDir, 'docs'))
    .filter((f) => f.endsWith('.md'))
    .map((f) => path.join('docs', f)),
];

const linkRegex = /\[[^\]]+\]\(([^)#]+)(?:#[^)]*)?\)/g;

for (const relFile of mdFiles) {
  const fullPath = path.join(rootDir, relFile);
  if (!fs.existsSync(fullPath)) continue;
  const content = fs.readFileSync(fullPath, 'utf8');

  for (const match of content.matchAll(linkRegex)) {
    const target = match[1].trim();
    if (
      !target ||
      target.startsWith('http://') ||
      target.startsWith('https://') ||
      target.startsWith('mailto:')
    ) {
      continue;
    }

    const resolved = path.resolve(path.dirname(fullPath), target);
    if (!fs.existsSync(resolved)) {
      console.error(`BROKEN LINK in ${relFile}: ${target}`);
      failed = true;
    }
  }
}

// Sanity check that README does not contain unexpected missing file references
const expectedPaths = [
  'docs/ARCHITECTURE.md',
  'docs/SECURITY.md',
  'docs/API.md',
  'docs/DECISIONS.md',
  'docs/DEPLOYMENT.md',
  'docs/images/README.md',
  'CONTRIBUTING.md',
  'LICENSE',
];

for (const p of expectedPaths) {
  if (!fs.existsSync(path.join(rootDir, p))) {
    console.error(`MISSING EXPECTED FILE: ${p}`);
    failed = true;
  }
}

if (!readme.includes('docs/images/dashboard.png')) {
  console.warn('Note: README does not reference docs/images/dashboard.png');
}

if (failed) {
  process.exit(1);
}

console.log('Repository link and structure checks passed.');
