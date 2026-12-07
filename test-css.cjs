// Confere o CSS do index.html: comentário aberto sem fechar "engole" as regras seguintes sem dar erro
// (aconteceu na limpeza da v3.25: o chip escolhido voltou a ficar vermelho). Roda no GitHub Actions.
const fs = require('fs'), assert = require('assert');
const s = fs.readFileSync(__dirname + '/index.html', 'utf8'), css = s.slice(s.indexOf('<style>'), s.indexOf('</style>'));
let i = 0, n = 0;
while ((i = css.indexOf('/*', i)) >= 0) { const j = css.indexOf('*/', i + 2), k = css.indexOf('/*', i + 2); assert.ok(j >= 0 && (k < 0 || j < k), 'comentário CSS sem fechar: ' + css.slice(i, i + 90)); i = j + 2; n++; }
let d = 0; for (const c of css.replace(/\/\*[\s\S]*?\*\//g, '')) { if (c === '{') d++; if (c === '}') d--; assert.ok(d >= 0 && d <= 2, 'chaves do CSS desbalanceadas'); } assert.equal(d, 0, 'chaves do CSS desbalanceadas');
// o chip escolhido é contorno escuro (vermelho só para alerta)
assert.ok(/\.pk-chip\.on\{background:var\(--g100\);border-color:var\(--ink\)/.test(css), 'chip escolhido precisa ser contorno escuro');
// v3.28: padrão visual — cores pelas variáveis do :root, escala de letra/peso/raio fixa, sombras em 3 níveis
const root = (css.match(/:root\{([^}]*)\}/) || [])[1] || '', body = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/:root\{[^}]*\}/, '');
const tokens = Object.fromEntries([...root.matchAll(/(--[\w-]+):([^;]+)/g)].map(m => [m[1], m[2].trim().toLowerCase()]));
const tokenHex = new Set(Object.values(tokens).filter(v => /^#[0-9a-f]{3,6}$/.test(v)));
const hexes = [...body.matchAll(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g)].map(m => m[0].toLowerCase());
const repetida = hexes.filter(h => tokenHex.has(h)); assert.equal(repetida.length, 0, 'cor escrita à mão que já existe como variável (use var(--…)): ' + [...new Set(repetida)].join(', '));
assert.ok(new Set(hexes).size <= 60 && hexes.length <= 71, `cores avulsas aumentaram (${new Set(hexes).size} distintas / ${hexes.length} usos; limite 60/71): crie uma variável no :root`);
const FS = new Set([11, 12, 13, 14, 16, 18, 20, 22, 24, 26]);
for (const m of body.matchAll(/font-size:\s*([\d.]+)px|font:\s*\d+\s+([\d.]+)px/g)) assert.ok(FS.has(+(m[1] || m[2])), `tamanho de letra fora da escala (${[...FS].join('/')}): ${m[0]}`);
for (const m of body.matchAll(/font-weight:\s*(\d+)|font:\s*(\d{3})\s/g)) assert.ok([400, 500, 600, 700, 800].includes(+(m[1] || m[2])), 'peso de letra fora da escala (500/600/700/800): ' + m[0]);
for (const m of body.matchAll(/radius:\s*([^;}]+)/g)) for (const px of m[1].matchAll(/([\d.]+)px/g)) assert.ok([4, 6, 10, 14, 999].includes(+px[1]), 'arredondamento fora da escala (4/6/10/14/999 ou var(--r)): ' + m[0]);
const SH_OK = new Set(['0 2px 8px rgba(199,45,49,.35)', '0 1px 0 rgba(255,255,255,.08)', '0 0 0 3px #dbe8ff']);
for (const m of body.matchAll(/box-shadow:\s*([^;}]+)/g)) { const v = m[1].replace(/!important/, '').trim(); assert.ok(/inset|var\(|none/.test(v) || SH_OK.has(v), 'sombra nova fora do padrão (use var(--shadow-sm), var(--shadow) ou var(--shadow-pop)): ' + v); }
// cores das lojas: uma fonte só (STORE_COLORS); o :root só guarda o padrão inicial
const sc = s.match(/const STORE_COLORS=(\{[^}]*\})/); assert.ok(sc, 'STORE_COLORS não encontrado'); const SC = JSON.parse(sc[1]);
['001', '002', '003'].forEach((k, i) => assert.equal(tokens['--loja' + (i + 1)], SC[k].toLowerCase(), `--loja${i + 1} diferente de STORE_COLORS`));
for (const k of Object.values(SC)) assert.ok(!body.toLowerCase().includes(k.toLowerCase()), 'cor de loja escrita à mão no CSS: ' + k);
console.log(`CSS OK: ${n} comentários fechados, chaves balanceadas, chip em contorno escuro, ${Object.keys(tokens).length} variáveis, escala de letra/peso/raio/sombra respeitada.`);
