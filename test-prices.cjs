// Testa o painel Produtos e preços v3 (prices.js) com um produto fictício.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/index.html','utf8');
const nodes={};const node=id=>nodes[id]||(nodes[id]={id,value:'',innerHTML:'',textContent:'',after(){},onchange:null});
const product={produto:'Teste',codigo_produto:'001',familia:'Carnes'};for(const s of ['001','002','003'])Object.assign(product,{['custo_atual_'+s]:5,['preco_praticado_'+s]:15,['venda_periodo_'+s]:10});
const ctx=vm.createContext({app:{products:[product],settings:{},operations:[]},document:{getElementById:node,querySelector:()=>({after(){}})},norm:s=>String(s).toLowerCase(),num:Number,STORE_IDS:['001','002','003'],STORES:{'001':'Coronel','002':'Correas','003':'Bingen'},STORE_COLORS:{},hiddenProductCodes:()=>new Set(),selectedPriceFamilies:new Set(),priceViewMode:'all',priceSort:{key:'name',dir:1},sameMoney:v=>new Set(v).size===1,esc:String,fmtCurrency:n=>n.toFixed(2),fmtMoney:n=>Math.round(n)+'',fmtQty:n=>String(n),fmtPct:n=>(n*100).toFixed(1)+'%',familyBadge:()=>'',visibilityButton:()=>'',priceStatusBadge:()=>'',empty:t=>t,saveState(){},queueCentralSave(){},periodDays:()=>30,formatDate:d=>d,opKpi:(l,v,s)=>`<div>${l} ${v} ${s}</div>`});
for(const name of ['priceMargin','buildPriceRow','priceCell'])vm.runInContext(source.match(new RegExp('function '+name+'[^\\n]+'))[0],ctx);
vm.runInContext(fs.readFileSync(__dirname+'/precificacao.js','utf8'),ctx);vm.runInContext(fs.readFileSync(__dirname+'/prices.js','utf8'),ctx);
assert.equal(vm.runInContext('priceMarkup(5,15)',ctx),2);assert.equal(vm.runInContext('priceMargin(5,15)',ctx),2/3);assert.equal(vm.runInContext('priceMargin(0,15)',ctx),null);
vm.runInContext('renderPrices()',ctx);assert.ok(nodes.priceBody.innerHTML.includes('66.7%'));assert.ok(nodes.priceKpis.innerHTML.includes('66.7%'),'margem ponderada no topo');
vm.runInContext("setPriceDiagnostic('cost')",ctx);assert.ok(nodes.priceBody.innerHTML.includes('Nenhum produto'));
vm.runInContext("setPriceDiagnostic('cost')",ctx);assert.equal(vm.runInContext('priceDiagnostic',ctx),'all','clicar de novo limpa o filtro');
product.custo_atual_002=7;vm.runInContext("setPriceDiagnostic('cost')",ctx);assert.ok(nodes.priceBody.innerHTML.includes('Teste'));assert.ok(nodes.priceInsights.innerHTML.includes('Custo acima da loja mais barata'));
product.preco_praticado_002=4;vm.runInContext("setPriceDiagnostic('negative')",ctx);assert.ok(nodes.priceInsights.innerHTML.includes('Venda abaixo do custo'));{const{tot}=vm.runInContext('pxAnalyze',ctx)([vm.runInContext('buildPriceRow',ctx)(product)].map(r=>(r.stats=vm.runInContext('priceStoreStats',ctx)(r),r)));
 assert.equal(Math.round(tot.below),30,'abaixo do custo: 10 × (7 − 4)');assert.equal(Math.round(tot.meta*100)/100,30,'meta: 10 × (7/0,7 − 7)');assert.equal(Math.round(tot.cost),20,'custo: 10 × (7 − 5)');
 assert.ok(nodes.priceExec.innerHTML.includes('Ponte do lucro'),'ponte do lucro no painel');assert.ok(nodes.priceInsights.innerHTML.includes('P1 · Urgente'),'abaixo do custo = P1');}
product.preco_praticado_002=8;vm.runInContext("setPriceDiagnostic('low')",ctx);assert.ok(nodes.priceInsights.innerHTML.includes('preço sugerido 10.00'),'7 ÷ (1 − 30%)');
for(const st of ['001','002','003']){product['custo_atual_'+st]=5;product['preco_praticado_'+st]=6;}vm.runInContext("setPriceDiagnostic('low')",ctx);
assert.equal((nodes.priceInsights.innerHTML.match(/openPriceProduct\('001'\)/g)||[]).length,1,'produto aparece uma vez só nas prioridades, com as 3 lojas juntas');assert.ok(/Cor.*Crr.*Bin/s.test(nodes.priceInsights.innerHTML));
product.custo_atual_001=60.99;product.preco_praticado_001=10.9;vm.runInContext("setPriceDiagnostic('all')",ctx);assert.ok(nodes.priceInsights.innerHTML.includes('custo muito acima do preço'),'custo absurdo vai para o aviso de cadastro');
console.log('Preços OK: margem e markup, filtros clicáveis, custo diferente, abaixo do custo, preço para a meta, plano por prioridade sem repetir produto, ponte do lucro (custo + abaixo do custo + meta) e aviso de custo suspeito.');
