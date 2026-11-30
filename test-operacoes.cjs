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
// v3.14: compra efetiva = nota + transferência recebida − enviada; no total das lojas as transferências se anulam
{const c2=vm.createContext({operationMeasureUnit:()=>'kg',OP_INV_IN:'000097',OP_INV_OUT:'000094'});
 vm.runInContext(src.match(/const OP_LOSS_KIND=[^\n]+/)[0]+';'+src.match(/const opKindOf=[\s\S]*?\}\)\(\);/)[0]+';'+src.match(/function opTotals[\s\S]*?\n\}/)[0]+';'+src.match(/function opBuyProducts[\s\S]*?\n\}/)[0],c2);
 const rows=[{store:'001',productCode:'1',productName:'PATINHO',category:'entry',operation:'COMPRA',operationCode:'000006',movementValue:1000,quantity:40},
  {store:'001',productCode:'1',productName:'PATINHO',category:'transfer',operation:'TRANSF SAIDA',operationCode:'000135',movementValue:-400,quantity:-16},
  {store:'002',productCode:'1',productName:'PATINHO',category:'transfer',operation:'TRANSF ENTRADA',operationCode:'000134',movementValue:400,quantity:16},
  {store:'002',productCode:'1',productName:'PATINHO',category:'sale',operation:'VENDA',operationCode:'000116',movementValue:-700,quantity:-14}];
 const t1=c2.opTotals(rows.filter(r=>r.store==='001')),t2=c2.opTotals(rows.filter(r=>r.store==='002')),tt=c2.opTotals(rows);
 assert.equal(t1.purchase,600,'Coronel: 1000 de nota − 400 enviados');assert.equal(t2.purchase,400,'Correas: 0 de nota + 400 recebidos');assert.equal(tt.purchase,1000,'total = nota');
 const p=c2.opBuyProducts(rows.filter(r=>r.store==='002'))[0];assert.equal(p.ef,400);assert.equal(p.qef,16);assert.equal(p.qs,14);}
console.log(`Operações OK: compra efetiva por loja (nota ± transferências), ${casos.length} perdas no tipo certo (inclui LIMPEZA/LIQUIDO/PERDA únicas de nov/2026 e nomes novos), produção do burger, inventário, transferência e venda.`);
