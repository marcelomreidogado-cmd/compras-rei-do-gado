// Protege a regra que resolveu o "Erro ao salvar · maxretry" (v3, 23/11/2026):
// nunca gravar a base inteira nem usar transaction na raiz, e nunca escrever na base antiga (compras_gerencial_v2).
// Cada ação grava só o seu caminho (ex.: hiddenProducts/<código>, counts/<id>/items/<código>).
const fs = require('fs'), path = require('path');
const raiz = __dirname, falhas = [];
const fontes = fs.readdirSync(raiz).filter(f => /\.js$/.test(f) && !/^test-/.test(f)).map(f => [f, fs.readFileSync(path.join(raiz, f), 'utf8')]);
const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf8');
fontes.push(['index.html (script)', [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n')]);
const regras = [
  [/\bdbRef\(\s*\)\s*\.\s*(set|transaction|remove)\s*\(/g, 'grava/apaga a RAIZ da base v3 inteira (dbRef().$1). Use dbRef("caminho/do/item")'],
  [/\.ref\(\s*CENTRAL_PATH\s*\)\s*\.\s*(set|transaction|remove)\s*\(/g, 'grava/apaga a RAIZ da base inteira (ref(CENTRAL_PATH).$1). Use ref(CENTRAL_PATH + "/caminho")'],
  [/\.ref\(\s*["'`]compras_gerencial_v3["'`]\s*\)\s*\.\s*(set|transaction|remove)\s*\(/g, 'grava/apaga a RAIZ da base v3 inteira'],
  [/\.ref\(\s*(LEGACY_PATH|["'`]compras_gerencial_v2[^)]*)\)\s*\.\s*(set|update|transaction|remove|push)\s*\(/g, 'escreve na base antiga compras_gerencial_v2, que é somente leitura (backup)'],
  [/\.transaction\(\s*(current|state|s)\s*=>\s*\(\s*\{\s*\.\.\./g, 'transaction que copia o estado inteiro — foi o que causou o "maxretry"'],
];
for (const [nome, src] of fontes) for (const [re, msg] of regras) for (const m of src.matchAll(re)) {
  const linha = src.slice(0, m.index).split('\n').length;
  falhas.push(`${nome}:${linha} → ${msg.replace('$1', m[1] || '')}\n    ${src.split('\n')[linha - 1].trim().slice(0, 140)}`);
}
if (falhas.length) { console.error('✖ Gravação perigosa no Firebase:\n  ' + falhas.join('\n  ')); process.exit(1); }
console.log(`Gravação OK: ${fontes.length} arquivos sem gravar a raiz da base nem escrever na v2.`);
