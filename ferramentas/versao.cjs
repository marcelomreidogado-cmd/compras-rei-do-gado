#!/usr/bin/env node
/* Sobe a versão do sistema em todos os lugares de uma vez:
     const VERSION, <meta name="rdg-version">, texto "Versão x · dd/mm/aaaa" e o ?v= de cada <script>.
   Uso:
     node ferramentas/versao.cjs              → sobe o último número (3.2.3 → 3.2.4) e o ?v= dos .js que mudaram em relação à main
     node ferramentas/versao.cjs 3.3.0        → usa essa versão
     node ferramentas/versao.cjs 3.3.0 --todos → coloca a versão no ?v= de todos os scripts
     --base <ref>  compara com outra referência (padrão: origin/main) */
const fs = require('fs'), path = require('path'), { execSync } = require('child_process');
const raiz = path.join(__dirname, '..'), arquivo = path.join(raiz, 'index.html');
const args = process.argv.slice(2), todos = args.includes('--todos');
const baseIdx = args.indexOf('--base'), base = baseIdx >= 0 ? args[baseIdx + 1] : 'origin/main';
let html = fs.readFileSync(arquivo, 'utf8');
const atual = (html.match(/const VERSION="(\d+\.\d+\.\d+)/) || [])[1];
if (!atual) { console.error('Não achei const VERSION no index.html'); process.exit(1); }
const pedida = args.find(a => /^\d+\.\d+\.\d+$/.test(a));
const nova = pedida || atual.replace(/(\d+)$/, n => String(Number(n) + 1));
const agora = new Date(Date.now() - 3 * 3600e3), iso = agora.toISOString().slice(0, 10), br = iso.split('-').reverse().join('/');

function sh(cmd) { try { return execSync(cmd, { cwd: raiz, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return ''; } }
const mudados = new Set([...sh(`git diff --name-only ${base}...HEAD`).split('\n'), ...sh('git diff --name-only HEAD').split('\n'), ...sh('git ls-files --others --exclude-standard').split('\n')].filter(Boolean));

html = html.replace(/const VERSION="[^"]+"/, `const VERSION="${nova}-${iso}"`)
  .replace(/(<meta name="rdg-version" content=")[^"]+/, `$1${nova}-${iso}`)
  .replace(/Versão \d+(\.\d+)* · [0-9/]+/g, `Versão ${nova} · ${br}`);
const trocados = [];
html = html.replace(/<script src="([\w-]+\.js)\?v=([\w.]+)"/g, (m, f, v) => {
  if (todos || mudados.has(f)) { trocados.push(`${f} ${v} → ${nova}`); return `<script src="${f}?v=${nova}"`; }
  return m;
});
fs.writeFileSync(arquivo, html);
console.log(`Versão ${atual} → ${nova} (${br})`);
console.log(trocados.length ? 'Scripts atualizados:\n  ' + trocados.join('\n  ') : 'Nenhum script .js mudou: ?v= mantidos.');
