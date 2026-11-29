// Testa o painel Produtos e preços v3 (prices.js) com um produto fictício.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(__dirname+'/index.html','utf8');
const nodes={};const node=id=>nodes[id]||(nodes[id]={id,value:'',innerHTML:'',textContent:'',after(){},onchange:null,insertAdjacentHTML(pos,h){this.innerHTML=pos==='afterbegin'?h+this.innerHTML:this.innerHTML+h;}});
const product={produto:'Teste',codigo_produto:'001',familia:'Carnes'};for(const s of ['001','002','003'])Object.assign(product,{['custo_atual_'+s]:5,['preco_praticado_'+s]:15,['venda_periodo_'+s]:10});
const ctx=vm.createContext({hsSales:(p,s)=>Number(p['venda_periodo_'+s])||0,hsPurchases:(p,s)=>Number(p['compra_periodo_'+s])||0,app:{products:[product],settings:{},operations:[]},document:{getElementById:node,querySelector:()=>({after(){}})},norm:s=>String(s).toLowerCase(),num:Number,STORE_IDS:['001','002','003'],STORES:{'001':'Coronel','002':'Correas','003':'Bingen'},STORE_COLORS:{},hiddenProductCodes:()=>new Set(),selectedPriceFamilies:new Set(),priceViewMode:'all',priceSort:{key:'name',dir:1},sameMoney:v=>new Set(v).size===1,esc:String,fmtCurrency:n=>n.toFixed(2),fmtMoney:n=>Math.round(n)+'',fmtQty:n=>String(n),fmtPct:n=>(n*100).toFixed(1)+'%',familyBadge:()=>'',visibilityButton:()=>'',priceStatusBadge:()=>'',empty:t=>t,saveState(){},queueCentralSave(){},periodDays:()=>30,formatDate:d=>d,opKpi:(l,v,s)=>`<div>${l} ${v} ${s}</div>`,opDaysBetween:(a,b)=>Math.round((new Date(b)-new Date(a))/864e5)+1,opDay:(d,o)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+o);return x.toISOString().slice(0,10);},opShort:d=>d,opMonthName:m=>m,opKindOf:()=>'Limpeza',OP_INV_OUT:'000094',OP_INV_IN:'000097',operationMeasureUnit:()=>'kg'});
for(const name of ['priceMargin','buildPriceRow','priceCell'])vm.runInContext(source.match(new RegExp('function '+name+'[^\\n]+'))[0],ctx);
vm.runInContext(fs.readFileSync(__dirname+'/precificacao.js','utf8'),ctx);vm.runInContext(fs.readFileSync(__dirname+'/prices.js','utf8'),ctx);
assert.equal(vm.runInContext('priceMarkup(5,15)',ctx),2);assert.equal(vm.runInContext('priceMargin(5,15)',ctx),2/3);assert.equal(vm.runInContext('priceMargin(0,15)',ctx),null);
vm.runInContext('renderPrices()',ctx);assert.ok(nodes.priceBody.innerHTML.includes('66.7%'));assert.ok(nodes.priceExec.innerHTML.includes('66.7%'),'margem no painel de cima');assert.ok(!nodes.priceKpis.innerHTML.includes('Margem bruta'),'a faixa de filtros não repete a margem');assert.ok(nodes.priceKpis.innerHTML.includes('Abaixo do custo'));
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

// v3.7: margem real (perda do extrato vira custo) e simulador preço × volume
for(const st of ['001','002','003']){product['custo_atual_'+st]=10;product['preco_praticado_'+st]=20;product['venda_periodo_'+st]=st==='001'?100:0;}
ctx.app.period={start:'2026-10-01',end:'2026-10-30'};
ctx.app.operations=[{productCode:'001',store:'001',date:'2026-10-10',category:'sale',quantity:-100},{productCode:'001',store:'001',date:'2026-10-11',category:'loss',quantity:-5,operationCode:'000151'}];
{const R=vm.runInContext('pxReal',ctx)([vm.runInContext('buildPriceRow',ctx)(product)].map(r=>(r.stats=vm.runInContext('priceStoreStats',ctx)(r),r)));
 const l=R.items[0].lojas.find(x=>x.store==='001');assert.equal(Math.round(l.cr*100)/100,10.5,'custo real = 10 × (1 + 5/100)');assert.equal(Math.round(l.mr*1000)/10,47.5,'margem real (20 − 10,5) ÷ 20');}
{ctx.app.operations.push({productCode:'001',store:'001',date:'2026-10-12',category:'production',quantity:-100});const R=vm.runInContext('pxReal',ctx)([vm.runInContext('buildPriceRow',ctx)(product)].map(r=>(r.stats=vm.runInContext('priceStoreStats',ctx)(r),r)));
 assert.equal(Math.round(R.items[0].lojas.find(x=>x.store==='001').cr*1000)/1000,10.25,'peça que vai para a produção: perda ÷ (venda + produção) = 5 ÷ 200');ctx.app.operations.pop();}
vm.runInContext("setPriceDiagnostic('all');pxSetTab('real')",ctx);assert.ok(nodes.priceExec.innerHTML.includes('Margem real'));assert.ok(nodes.priceExec.innerHTML.includes('47.5%'));assert.ok(nodes.priceInsights.hidden,'plano só na visão executiva');
vm.runInContext("pxView.simReal=false;pxView.simPct=-10;pxSetTab('sim')",ctx);assert.ok(nodes.priceExec.innerHTML.includes('125 kg/mês'),'lucro 1.000 ÷ (18 − 10) = 125 kg');
vm.runInContext("pxView.simReal=true;renderPrices()",ctx);assert.ok(nodes.priceExec.innerHTML.includes('126,7 kg/mês'),'com perda: 950 ÷ (18 − 10,5)');
vm.runInContext("pxView.simPct=-50;renderPrices()",ctx);assert.ok(nodes.priceExec.innerHTML.includes('nenhum volume compensa'),'abaixo do custo real');
vm.runInContext("pxView.simPct=0;pxSetTab('exec')",ctx);
console.log('Preços OK: margem real com perda do extrato, simulador preço × volume, margem e markup, filtros clicáveis, custo diferente, abaixo do custo, preço para a meta, plano por prioridade sem repetir produto, ponte do lucro (custo + abaixo do custo + meta) e aviso de custo suspeito.');
