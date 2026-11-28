/* ============================================================
   Vérifications automatiques d'Euro Truck Manager.
   Usage : node scripts/check.mjs
   - syntaxe de tous les fichiers JavaScript
   - imports relatifs qui pointent vers un fichier existant
   - identifiants HTML utilisés par getElementById (avertissement)
   ============================================================ */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const warnings = [];

function walk(dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, list);
    else if (entry.isFile() && entry.name.endsWith('.js')) list.push(full);
  }
  return list;
}

const files = walk(ROOT);
console.log(`${files.length} fichiers JavaScript trouvés.`);

/* 1. Syntaxe */
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    errors.push(`Syntaxe : ${path.relative(ROOT, file)}\n${(result.stderr || '').split('\n').slice(0, 4).join('\n')}`);
  }
}

/* 2. Imports relatifs */
for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const pattern = /from\s+['"](\.[^'"]+)['"]/g;
  let match;
  while ((match = pattern.exec(source))) {
    const target = path.resolve(path.dirname(file), match[1]);
    if (!fs.existsSync(target)) {
      errors.push(`Import introuvable : ${path.relative(ROOT, file)} → ${match[1]}`);
    }
  }
}

/* 3. getElementById sur des identifiants absents du HTML (avertissement) */
const htmlFiles = fs.readdirSync(ROOT).filter(name => name.endsWith('.html'));
const html = htmlFiles.map(name => fs.readFileSync(path.join(ROOT, name), 'utf8')).join('\n');
const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]));

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const pattern = /getElementById\(['"]([^'"]+)['"]\)/g;
  let match;
  while ((match = pattern.exec(source))) {
    const id = match[1];
    if (id.includes('${')) continue;
    if (!ids.has(id)) warnings.push(`${path.relative(ROOT, file)} → #${id}`);
  }
}

const uniqueWarnings = [...new Set(warnings)];
console.log(`Avertissements (identifiants absents du HTML) : ${uniqueWarnings.length}`);
for (const warning of uniqueWarnings.slice(0, 15)) console.log('  - ' + warning);

if (errors.length) {
  console.error(`\n${errors.length} erreur(s) :`);
  for (const error of errors) console.error('  - ' + error);
  process.exit(1);
}

console.log('\nTout est cohérent.');
