// Classificação das operações do extrato (index.html operationCategory + operacoes.js opKindOf).
// Desde nov/2026 a Alterdata usa operações únicas (LIMPEZA, LIQUIDO, PERDA) para todos os produtos.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/index.html','utf8'),src=fs.readFileSync(__dirname+'/operacoes.js','utf8'),ctx=vm.createContext({});
for(const n of ['norm','operationCategory'])vm.runInContext(html.match(new RegExp('function '+n+'\\([^\\n]+'))[0],ctx);
vm.runInContext(src.match(/const OP_LOSS_KIND=[^\n]+/)[0]+';'+src.match(/const opKindOf=[\s\S]*?\}\)\(\);/)[0]+';this.kind=opKindOf;',ctx);
const cat=(c,n)=>ctx.operationCategory(c,n),kind=(c,n)=>ctx.kind({operationCode:c,operation:n});
const casos=[['000151','LIMPEZA','loss','Limpeza'],['000152','LIQUIDO','loss','Sangue/líquido'],['000153','PERDA','loss','Perda na loja'],['000108','LIMPEZA CARNE DIA A DIA NOVO','loss','Limpeza'],['000113','SAIDA SANGUE CARNE NOVO','loss','Sangue/líquido'],['000125','PRODUTO ESTRAGADO PERDA','loss','Estragado/vencido'],['000044','PRODUTO VENCIDO','loss','Estragado/vencido'],
  ['000999','LIMPEZA NOVA QUALQUER','loss','Limpeza'],['000998','SAIDA LIQUIDO PEIXE','loss','Sangue/líquido']];
for(const[c,n,ec,ek]of casos){assert.equal(cat(c,n),ec,`${c} ${n}: categoria`);assert.equal(kind(c,n),ek,`${c} ${n}: tipo de perda`);}
for(const[c,n]of[['000156','CARNE UTILIZADA PARA BURGER (PRODUCAO)'],['000158','ENTRADA PRODUCAO DE BURGER'],['000159','SAIDA PRODUCAO BURGER'],['000160','SAIDA SUB PRODUTOO'],['000150','SAIDA SUB PRODUTO']])assert.equal(cat(c,n),'production',`${c} ${n}`);
assert.equal(cat('000097','ENTRADA AJUSTE INVENTARIO'),'inventory');assert.equal(cat('000135','TRANSF. ENTRE LOJAS - SAIDA NOVA'),'transfer');assert.equal(cat('000116','VENDA DE MERCADORIA DENTRO DO ESTADO (Duplicada)'),'sale');
console.log(`Operações OK: ${casos.length} perdas no tipo certo (inclui LIMPEZA/LIQUIDO/PERDA únicas de nov/2026 e nomes novos), produção do burger, inventário, transferência e venda.`);
