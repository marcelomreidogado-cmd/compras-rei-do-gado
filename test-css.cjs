// Confere o CSS do index.html: comentário aberto sem fechar "engole" as regras seguintes sem dar erro
// (aconteceu na limpeza da v3.25: o chip escolhido voltou a ficar vermelho). Roda no GitHub Actions.
const fs = require('fs'), assert = require('assert');
const s = fs.readFileSync(__dirname + '/index.html', 'utf8'), css = s.slice(s.indexOf('<style>'), s.indexOf('</style>'));
let i = 0, n = 0;
while ((i = css.indexOf('/*', i)) >= 0) { const j = css.indexOf('*/', i + 2), k = css.indexOf('/*', i + 2); assert.ok(j >= 0 && (k < 0 || j < k), 'comentário CSS sem fechar: ' + css.slice(i, i + 90)); i = j + 2; n++; }
let d = 0; for (const c of css.replace(/\/\*[\s\S]*?\*\//g, '')) { if (c === '{') d++; if (c === '}') d--; assert.ok(d >= 0 && d <= 2, 'chaves do CSS desbalanceadas'); } assert.equal(d, 0, 'chaves do CSS desbalanceadas');
// o chip escolhido é contorno escuro (vermelho só para alerta)
assert.ok(/\.pk-chip\.on\{background:#f2f4f7;border-color:#101828/.test(css), 'chip escolhido precisa ser contorno escuro');
console.log(`CSS OK: ${n} comentários fechados, chaves balanceadas, chip escolhido em contorno escuro.`);
