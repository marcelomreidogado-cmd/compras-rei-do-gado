// Confere a versão do sistema:
// 1) VERSION, meta rdg-version e o texto "Versão" das telas dizem a mesma coisa;
// 2) comparado com a main (ou BASE_REF), todo .js que mudou teve o ?v= trocado no index.html — senão o celular
//    pode continuar usando o arquivo antigo; e se algo do sistema mudou, a VERSION também mudou.
// Para corrigir: node ferramentas/versao.cjs
process.on('uncaughtException', e => { console.error('✖ ' + e.message); process.exit(1); });
const fs = require('fs'), path = require('path'), assert = require('node:assert/strict'), { execSync } = require('child_process');
const raiz = __dirname, html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
const v = (html.match(/const VERSION="(\d+\.\d+\.\d+)-\d{4}-\d{2}-\d{2}"/) || [])[1];
const meta = (html.match(/<meta name="rdg-version" content="(\d+\.\d+\.\d+)-\d{4}-\d{2}-\d{2}"/) || [])[1];
const telas = [...html.matchAll(/Versão (\d+(?:\.\d+)*) · \d{2}\/\d{2}\/\d{4}/g)].map(m => m[1]);
assert.ok(v, 'const VERSION ausente ou fora do formato "x.y.z-aaaa-mm-dd"');
assert.equal(meta, v, `meta rdg-version (${meta}) diferente de VERSION (${v}). Rode: node ferramentas/versao.cjs ${v}`);
assert.ok(telas.length, 'texto "Versão x · dd/mm/aaaa" não encontrado');
for (const t of telas) assert.equal(t, v, `texto "Versão ${t}" diferente de VERSION (${v}). Rode: node ferramentas/versao.cjs ${v}`);
const scripts = Object.fromEntries([...html.matchAll(/<script src="([\w-]+\.js)\?v=([\w.]+)"/g)].map(m => [m[1], m[2]]));
for (const f of Object.keys(scripts)) assert.ok(fs.existsSync(path.join(raiz, f)), `index.html carrega ${f}, que não existe`);
for (const f of fs.readdirSync(raiz).filter(f => /\.js$/.test(f) && !/^test-/.test(f))) assert.ok(scripts[f], `${f} existe mas não é carregado com ?v= no index.html`);

const sh = c => { try { return execSync(c, { cwd: raiz, stdio: ['ignore', 'pipe', 'ignore'] }).toString(); } catch { return null; } };
const base = process.env.BASE_REF || 'origin/main';
const baseHtml = sh(`git show ${base}:index.html`);
if (baseHtml == null) {
  console.log(`Versão OK: ${v} igual em VERSION, meta e ${telas.length} tela(s); ${Object.keys(scripts).length} scripts com ?v= (sem comparação com ${base}).`);
  process.exit(0);
}
const mudados = new Set([...(sh(`git diff --name-only ${base}...HEAD`) || '').split('\n'), ...(sh('git diff --name-only HEAD') || '').split('\n')].filter(Boolean));
const baseScripts = Object.fromEntries([...baseHtml.matchAll(/<script src="([\w-]+\.js)\?v=([\w.]+)"/g)].map(m => [m[1], m[2]]));
const esquecidos = [...mudados].filter(f => scripts[f] && baseScripts[f] && scripts[f] === baseScripts[f]);
assert.deepEqual(esquecidos, [], `Estes arquivos mudaram mas o ?v= continua igual ao da main: ${esquecidos.join(', ')}. Rode: node ferramentas/versao.cjs`);
const sistemaMudou = [...mudados].some(f => f === 'index.html' || scripts[f]);
const baseV = (baseHtml.match(/const VERSION="(\d+\.\d+\.\d+)/) || [])[1];
if (sistemaMudou) assert.notEqual(v, baseV, `O sistema mudou mas a VERSION continua ${v} (igual à main). Rode: node ferramentas/versao.cjs`);
console.log(`Versão OK: ${v} (main ${baseV}); ${mudados.size} arquivo(s) mudado(s), todos os ?v= atualizados.`);
