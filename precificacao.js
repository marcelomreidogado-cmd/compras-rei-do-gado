/* Painel executivo de precificação v3.6 (29/11/2026) — aba Produtos e preços.
   Para cada produto × loja (custo c, preço p, vendido q no período da planilha) calcula o ganho possível,
   em três passos que somam sem contar duas vezes (ponte do lucro):
     1. Abaixo do custo: preço no mínimo igual ao custo atual   → q × max(0, c − p)
     2. Meta: preço que dá a margem-alvo sobre o custo atual    → q × (max(p, c/(1−meta)) − max(p, c))   (preço sugerido = c/(1−meta))
     3. Custo: comprar pelo custo da loja mais barata           → q × (c − cMin)
   Estimativa com o mesmo volume vendido (não considera perda de venda por aumento de preço).
   Margem abaixo de −100% = cadastro suspeito (custo por caixa/kg × preço por unidade): fica fora das contas. */
const PX_TIERS={
  P1:{label:'P1 · Urgente',cor:'#b42318',acao:'Subir o preço já (vende abaixo do custo ou margem < 10%)'},
  P2:{label:'P2 · Alta',cor:'#b54708',acao:'Reajustar para o preço sugerido nesta semana'},
  P3:{label:'P3 · Média',cor:'#6250d6',acao:'Reajustar no próximo ciclo de preços'},
  P4:{label:'P4 · Custo',cor:'#2563eb',acao:'Negociar o custo ou comprar pela loja mais barata'}
};
let pxView={tier:'all',per:'mes',limit:15};
const pxMes=v=>v/Math.max(1,periodDays())*30;
function pxAnalyze(rows){
  const t=priceTarget(),items=[],tot={rev:0,gross:0,cost:0,below:0,meta:0,suspeitos:new Map()};
  for(const r of rows){
    const st=r.stats||priceStoreStats(r),per=st.per.filter(s=>s.c>0&&s.p>0),valid=per.filter(s=>s.margin>=-1);
    for(const s of per)if(s.margin<-1)tot.suspeitos.set(r.product.codigo_produto,r.product.produto);
    if(!valid.length)continue;
    const cMin=Math.min(...valid.map(s=>s.c));let rev=0,gross=0,gCost=0,gBelow=0,gMeta=0,worst=Infinity,newRev=0;const lojas=[];
    for(const s of valid){rev+=s.q*s.p;gross+=s.q*(s.p-s.c);worst=Math.min(worst,s.margin);
      const db=s.q*Math.max(0,s.c-s.p),alvo=s.c/(1-t),np=Math.max(s.p,alvo),dm=s.q*(np-Math.max(s.p,s.c)),dc=s.q*Math.max(0,s.c-cMin);
      gCost+=dc;gBelow+=db;gMeta+=dm;newRev+=s.q*np;if(s.q>0&&(dc+db+dm)>0.005)lojas.push({store:s.store,c:s.c,p:s.p,np,m:s.margin,q:s.q});}
    tot.rev+=rev;tot.gross+=gross;tot.cost+=gCost;tot.below+=gBelow;tot.meta+=gMeta;
    const gain=gCost+gBelow+gMeta,margin=rev>0?gross/rev:null,newMargin=newRev>0?(gross+gain)/newRev:null;
    const tier=gain<=0.005?null:(gBelow>0||worst<.10)?'P1':(gMeta>0&&pxMes(gMeta+gBelow)>=150)?'P2':(gMeta>0)?'P3':'P4';
    items.push({r,cMin,code:r.product.codigo_produto,name:r.product.produto,fam:r.product.familia,rev,gross,margin,worst,gain,gCost,gBelow,gMeta,newMargin,tier,lojas,gap:Math.max(0,rev*t-gross)});
  }
  tot.margin=tot.rev>0?tot.gross/tot.rev:null;tot.gain=tot.cost+tot.below+tot.meta;tot.target=t;
  return{items,tot};
}
function pxMoney(v){return fmtMoney(pxView.per==='mes'?pxMes(v):v);}
function pxWaterfall(tot){
  const steps=[['Lucro bruto hoje',tot.gross,'base'],['Sair do prejuízo',tot.below,'up'],[`Margem até ${fmtPct(tot.target)}`,tot.meta,'up'],['Custo da loja mais barata',tot.cost,'up'],['Lucro possível',tot.gross+tot.gain,'total']].map(([l,v,k])=>[l,pxView.per==='mes'?pxMes(v):v,k]);
  const max=Math.max(...steps.map(s=>s[1]),1),W=640,H=200,pl=8,pr=8,pt=24,pb=44,bw=(W-pl-pr)/steps.length*.62,step=(W-pl-pr)/steps.length,y=v=>pt+(1-v/max)*(H-pt-pb);
  let acc=0,svg=`<svg class="px-wf" viewBox="0 0 ${W} ${H}" role="img" aria-label="Ponte do lucro bruto: de ${fmtMoney(steps[0][1])} para ${fmtMoney(steps[4][1])}">`;
  svg+=`<line x1="${pl}" x2="${W-pr}" y1="${y(0)}" y2="${y(0)}" class="op3-base"/>`;
  steps.forEach(([l,v,k],i)=>{const x=pl+step*i+(step-bw)/2;let top,bot;if(k==='base'||k==='total'){top=y(v);bot=y(0);acc=k==='base'?v:acc;}else{top=y(acc+v);bot=y(acc);acc+=v;}
    const h=Math.max(2,bot-top);svg+=`<rect x="${x}" y="${top}" width="${bw}" height="${h}" rx="4" class="px-wf-${k}"><title>${esc(l)}: ${fmtCurrency(v)}${pxView.per==='mes'?' por mês':' no período'}</title></rect>`;
    if(i<steps.length-1)svg+=`<line x1="${x+bw}" x2="${x+step}" y1="${k==='base'?top:y(acc)}" y2="${k==='base'?top:y(acc)}" class="px-wf-link"/>`;
    svg+=`<text x="${x+bw/2}" y="${top-6}" text-anchor="middle" class="op3-val">${k==='up'?'+':''}${fmtMoney(v).replace('R$','').trim()}</text>`;
    const words=l.split(' '),mid=Math.ceil(words.length/2);svg+=`<text x="${x+bw/2}" y="${H-pb+16}" text-anchor="middle" class="op3-axis">${esc(words.slice(0,mid).join(' '))}</text><text x="${x+bw/2}" y="${H-pb+30}" text-anchor="middle" class="op3-axis">${esc(words.slice(mid).join(' '))}</text>`;});
  return svg+'</svg>';
}
function pxRenderExec(box,rows){
  const{items,tot}=pxAnalyze(rows),meta=tot.target,per=pxView.per==='mes'?'/mês':'no período',lift=tot.rev>0?(tot.gross+tot.gain)/(tot.rev+tot.below+tot.meta):null;
  const tiers=Object.keys(PX_TIERS).map(k=>{const l=items.filter(i=>i.tier===k);return{k,n:l.length,g:l.reduce((a,i)=>a+i.gain,0)};});
  // quem puxa a margem para baixo: lacuna até a meta, em R$
  const gap=items.filter(i=>i.gap>0).sort((a,b)=>b.gap-a.gap).slice(0,8),gmax=Math.max(...gap.map(i=>i.gap),1);
  // margem por família (mix)
  const fams={};for(const i of items){const f=fams[i.fam]||(fams[i.fam]={rev:0,gross:0,gain:0});f.rev+=i.rev;f.gross+=i.gross;f.gain+=i.gain;}
  const famList=Object.entries(fams).sort((a,b)=>b[1].rev-a[1].rev);
  const periodo=typeof hsPeriodText==='function'?hsPeriodText():`${periodDays()} dias`;
  box.innerHTML=`<div class="px-head"><div><b>Visão executiva de preços</b><span class="op3-muted">vendas da planilha · ${esc(periodo)} · ganho estimado com o mesmo volume vendido</span></div>
  <div class="pk-row px-toggle" role="group" aria-label="Mostrar valores">${[['mes','Por mês'],['periodo','No período']].map(([k,l])=>`<button type="button" class="pk-chip${pxView.per===k?' on':''}" aria-pressed="${pxView.per===k}" onclick="pxView.per='${k}';renderPrices()">${l}</button>`).join('')}</div></div>
  <div class="op3-kpis px-kpis">
    ${opKpi('Margem bruta',tot.margin!=null?fmtPct(tot.margin):'—',`meta ${fmtPct(meta)} · lucro ${pxMoney(tot.gross)} ${per}`,'',tot.margin!=null&&tot.margin<meta?'alert':'')}
    ${opKpi('Ganho possível',`+ ${pxMoney(tot.gain)}`,`${per} · margem iria para ${lift!=null?fmtPct(lift):'—'}`,'',tot.gain>0?'warn':'')}
    ${opKpi('Venda abaixo do custo',pxMoney(tot.below),`${per} · ${tiers[0].n} produto(s) em P1`,'',tot.below>0?'alert':'')}
    ${opKpi('Custo acima da loja mais barata',pxMoney(tot.cost),`${per} · negociar ou comprar junto`)}
    ${opKpi('Produtos a ajustar',items.filter(i=>i.tier).length,`de ${items.length} com venda · ${tot.suspeitos.size} com cadastro suspeito`)}
  </div>
  <div class="px-grid">
    <div class="card"><div class="cardhead"><h2>Ponte do lucro bruto</h2><span>de onde vem o ganho ${per}</span></div><div class="cardbody">${pxWaterfall(tot)}
      <details class="op3-table"><summary>Ver números</summary><table class="op3-tbl"><tbody>${[['Lucro bruto hoje',tot.gross],['+ Tirar do prejuízo (preço ≥ custo)',tot.below],[`+ Levar a margem a ${fmtPct(meta)}`,tot.meta],['+ Comprar pelo custo da loja mais barata',tot.cost],['= Lucro possível',tot.gross+tot.gain]].map(([l,v])=>`<tr><td>${esc(l)}</td><td class="num"><b>${pxMoney(v)}</b></td></tr>`).join('')}</tbody></table></details></div></div>
    <div class="card"><div class="cardhead"><h2>Quem puxa a margem para baixo</h2><span>quanto falta (R$ ${per}) para cada item chegar à meta</span></div><div class="cardbody">${gap.length?`<ol class="px-gap">${gap.map(i=>`<li><button type="button" class="op3-link" onclick="openPriceProduct('${encodeURIComponent(i.code)}')">${esc(i.name)}</button><span class="px-gapbar"><i style="width:${Math.max(3,i.gap/gmax*100)}%"></i></span><b>${pxMoney(i.gap)}</b><small>margem ${fmtPct(i.margin)}</small></li>`).join('')}</ol>`:'<p class="op3-muted">Todos os itens com venda estão na meta. 👍</p>'}</div></div>
  </div>
  <div class="card op3-card"><div class="cardhead"><h2>Margem por família</h2><span>participação na receita · margem × meta · ganho possível ${per}</span></div><div class="cardbody"><div class="tablewrap op3-tw" tabindex="0" aria-label="Tabela (deslize para ver mais)"><table class="op3-tbl px-fam"><thead><tr><th>Família</th><th>Receita</th><th class="num">Margem</th><th>Margem × meta</th><th class="num">Ganho possível</th></tr></thead><tbody>${famList.map(([f,v])=>{const m=v.rev>0?v.gross/v.rev:0;return`<tr><td>${familyBadge(f)}</td><td class="px-share"><span class="px-sharebar"><i style="width:${tot.rev>0?v.rev/tot.rev*100:0}%"></i></span><small>${fmtPct(tot.rev>0?v.rev/tot.rev:0)} · ${pxMoney(v.rev)}</small></td><td class="num"><b class="${m<meta?'pr3-neg':''}">${fmtPct(m)}</b></td><td class="px-meter"><span class="px-meterbar"><i class="${m<meta?'low':'ok'}" style="width:${Math.max(0,Math.min(100,m/.6*100))}%"></i><em style="left:${meta/.6*100}%" title="Meta ${fmtPct(meta)}"></em></span></td><td class="num">${v.gain>0?'+ '+pxMoney(v.gain):'—'}</td></tr>`;}).join('')}</tbody></table></div></div></div>`;
  return{items,tot};
}
/* Plano de ação: uma linha por produto, com prioridade, preço atual → sugerido por loja e ganho. */
function renderPricePlan(rows){
  let box=document.getElementById('priceInsights');if(!box){box=document.createElement('div');box.id='priceInsights';document.querySelector('#page-prices .tablewrap').after(box);}
  box.hidden=pxView.tab!=='exec';if(box.hidden)return;
  const{items,tot}=pxAnalyze(rows),t=tot.target,per=pxView.per==='mes'?'/mês':'no período';
  const all=items.filter(i=>i.tier).sort((a,b)=>Object.keys(PX_TIERS).indexOf(a.tier)-Object.keys(PX_TIERS).indexOf(b.tier)||b.gain-a.gain);
  const list=all.filter(i=>pxView.tier==='all'||i.tier===pxView.tier);
  const chips=`<div class="pk-row op3-inline">${[['all','Todas as prioridades',all.length,all.reduce((a,i)=>a+i.gain,0)],...Object.entries(PX_TIERS).map(([k,v])=>{const l=all.filter(i=>i.tier===k);return[k,v.label,l.length,l.reduce((a,i)=>a+i.gain,0)];})].map(([k,l,n,g])=>`<button type="button" class="pk-chip${pxView.tier===k?' on':''}" aria-pressed="${pxView.tier===k}" onclick="pxView.tier='${k}';pxView.limit=15;renderPrices()">${k!=='all'?`<i class="op3-key" style="background:${PX_TIERS[k].cor}"></i>`:''}${l}<strong>${n}</strong><span class="px-chipg">+${pxMoney(g)}</span></button>`).join('')}</div>`;
  const PR={'001':'Cor','002':'Crr','003':'Bin'};
  const sus=tot.suspeitos.size?`<p class="pr3-sus">⚠ <b>${tot.suspeitos.size} produto(s) com custo muito acima do preço</b> (margem abaixo de −100%: ${[...tot.suspeitos.values()].slice(0,5).map(esc).join(', ')}${tot.suspeitos.size>5?'…':''}). Quase sempre é custo por caixa/kg contra preço por unidade — confira o cadastro antes de mexer no preço. Ficaram fora das contas.</p>`:'';
  const rowsHtml=list.slice(0,pxView.limit).map(i=>{const tier=PX_TIERS[i.tier];
    const acoes=[];if(i.gBelow>0)acoes.push(`<li class="pr3-issue critical"><b>Venda abaixo do custo</b> <span class="op3-muted">em ${i.lojas.filter(l=>l.p<l.c).map(l=>PR[l.store]).join(', ')}</span> → ${fmtCurrency(Math.max(...i.lojas.filter(l=>l.p<l.c).map(l=>l.c-l.p)))} por item</li>`);
    const precos=i.lojas.filter(l=>l.np>l.p+0.005);if(precos.length){const mesmo=precos.every(l=>Math.abs(l.np-precos[0].np)<0.01);acoes.push(`<li class="pr3-issue warning"><b>Margem abaixo de ${fmtPct(t)}</b> <span class="op3-muted">em ${precos.map(l=>`${PR[l.store]} ${fmtPct(l.m)}`).join(', ')}</span> → preço sugerido ${mesmo?fmtCurrency(precos[0].np):precos.map(l=>`${PR[l.store]} ${fmtCurrency(l.np)}`).join(' · ')}</li>`);}
    if(i.gCost>0){const cMin=i.cMin,caras=i.lojas.filter(l=>l.c>cMin+0.01);if(caras.length)acoes.push(`<li class="pr3-issue"><b>Custo acima da loja mais barata</b> <span class="op3-muted">em ${caras.map(l=>PR[l.store]).join(', ')}</span> → ${fmtCurrency(Math.max(...caras.map(l=>l.c-cMin)))} por item</li>`);}
    return`<tr><td><span class="px-tier" style="--t:${tier.cor}">${tier.label}</span><small class="px-acao">${esc(tier.acao)}</small></td><td class="op3-name"><button type="button" class="op3-link" onclick="openPriceProduct('${encodeURIComponent(i.code)}')">${esc(i.name)}</button><small>${esc(i.code)} · ${esc(i.fam)}</small></td><td class="num"><b class="${i.worst<t?'pr3-neg':''}">${fmtPct(i.margin)}</b><small>→ ${i.newMargin!=null?fmtPct(i.newMargin):'—'}</small></td><td><ul class="pr3-issues">${acoes.join('')}</ul></td><td class="num" title="Custo ${fmtCurrency(pxView.per==='mes'?pxMes(i.gCost):i.gCost)} · abaixo do custo ${fmtCurrency(pxView.per==='mes'?pxMes(i.gBelow):i.gBelow)} · meta ${fmtCurrency(pxView.per==='mes'?pxMes(i.gMeta):i.gMeta)}"><b>+ ${pxMoney(i.gain)}</b><small>${per}</small></td></tr>`;}).join('');
  box.innerHTML=`<div class="card op3-card"><div class="cardhead"><h2>🎯 Plano de ação por prioridade</h2><span>${all.length} produto(s) · ganho possível + ${pxMoney(tot.gain)} ${per} · uma linha por produto, lojas juntas</span></div><div class="cardbody">${sus}${chips}${list.length?`<div class="tablewrap op3-tw" tabindex="0" aria-label="Tabela (deslize para ver mais)"><table class="op3-tbl pr3-prio"><thead><tr><th>Prioridade</th><th>Produto</th><th class="num">Margem hoje → depois</th><th>O que acontece → o que fazer</th><th class="num">Ganho</th></tr></thead><tbody>${rowsHtml}</tbody></table></div>${list.length>pxView.limit?`<button class="btn sm op3-more" type="button" onclick="pxView.limit+=20;renderPrices()">Ver mais ${Math.min(20,list.length-pxView.limit)} de ${list.length}</button>`:''}`:'<p class="op3-muted">Nenhuma ocorrência nos produtos filtrados. 👍</p>'}</div></div>`;
}

/* v3.7 (29/11/2026): sub-abas Visão executiva · Margem real · Simulador preço × volume.
   Margem real: a perda do extrato (Operações) vira custo. Por produto × loja, no período da planilha
   (ou nos últimos 90 dias do extrato, se ele cobrir menos de 14 dias da planilha):
     perda% = kg perdidos (limpeza, sangue, estragado, perda na loja) ÷ kg que saíram com uso
              (venda + produção/desossa + transferência para outra loja: peça que vira outros cortes não conta só a venda dela)
     falta% = (falta − sobra no inventário) ÷ essas mesmas saídas, só quando positivo (sobra não barateia o custo)
     custo real = custo × (1 + perda% + falta%)   ·   margem real = (preço − custo real) ÷ preço
   Simulador: lucro igual com outro preço → kg necessários = lucro de hoje ÷ (preço novo − custo). Margem % não muda com volume. */
Object.assign(pxView,{tab:'exec',realLimit:15,sim:'',simStore:'all',simPct:0,simReal:true,simFam:'all',simQ:'',simLimit:12});
let pxSimCand=[];
let pxOpsAsked=false;
const PX_TABS={exec:'Visão executiva',real:'Margem real (com perdas)',sim:'Simulador preço × volume'};
function pxSetTab(k){pxView.tab=k;renderPrices();}
function pxOpsRange(){
  const ops=app.operations||[];if(!ops.length)return null;
  let min=ops[0].date,max=min;for(const o of ops){if(o.date<min)min=o.date;if(o.date>max)max=o.date;}
  const hr=typeof hsRange==='function'&&hsActive()?hsRange():null,s=hr?.start||app.period?.start,e=hr?.end||app.period?.end;
  if(s&&e){const a=s>min?s:min,b=e<max?e:max;if(a<=b&&opDaysBetween(a,b)>=14)return{start:a,end:b,fit:'planilha'};}
  const a=opDay(max,-89);return{start:a<min?min:a,end:max,fit:'extrato'};
}
function pxLossMap(range){
  const map=new Map();
  for(const o of app.operations||[]){if(o.date<range.start||o.date>range.end)continue;
    const key=o.productCode+'|'+o.store;let m=map.get(key);if(!m){m={sale:0,loss:0,inv:0,kinds:{}};map.set(key,m);}
    const q=Math.abs(num(o.quantity));
    if(o.category==='sale'||o.category==='production'||o.operationCode==='000135')m.sale+=q;else if(o.category==='loss'){m.loss+=q;const k=opKindOf(o);m.kinds[k]=(m.kinds[k]||0)+q;}
    else if(o.operationCode===OP_INV_OUT)m.inv+=q;else if(o.operationCode===OP_INV_IN)m.inv-=q;}
  return map;
}
function pxUnit(code){const u=typeof operationMeasureUnit==='function'?operationMeasureUnit({productCode:code}):'kg';return u==='un'?'un':u==='kg'?'kg':'';}
function pxQty(v,u){return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:u==='kg'?1:0}).format(num(v))+(u?' '+u:'');}
/* por produto × loja: custo da planilha, custo real com perdas, margens e impacto */
function pxReal(rows){
  const range=pxOpsRange(),map=range?pxLossMap(range):new Map(),t=priceTarget(),items=[];
  const tot={rev:0,gross:0,real:0,loss:0,inv:0,sobra:0,semExtrato:0,caem:0};
  for(const r of rows){
    const st=r.stats||priceStoreStats(r),code=r.product.codigo_produto,lojas=[];
    let rev=0,gross=0,real=0,loss=0,inv=0,sobra=0,q=0,lossQ=0,saleQ=0,com=false;
    for(const s of st.per){if(!(s.c>0&&s.p>0)||priceMargin(s.c,s.p)<-1)continue;
      const m=map.get(code+'|'+s.store),ok=m&&m.sale>0,lr=ok?Math.min(1,m.loss/m.sale):0,ir=ok?Math.max(-1,Math.min(1,m.inv/m.sale)):0;
      if(ok){com=true;lossQ+=m.loss;saleQ+=m.sale;}
      const cr=s.c*(1+lr+Math.max(0,ir));
      rev+=s.q*s.p;gross+=s.q*(s.p-s.c);real+=s.q*(s.p-cr);loss+=s.q*s.c*lr;inv+=s.q*s.c*Math.max(0,ir);sobra+=s.q*s.c*Math.max(0,-ir);q+=s.q;
      lojas.push({store:s.store,c:s.c,cr,p:s.p,q:s.q,lr,ir,m:priceMargin(s.c,s.p),mr:(s.p-cr)/s.p,pm:cr/(1-t),kinds:m?.kinds||{}});}
    if(!lojas.length||rev<=0)continue;
    if(!com)tot.semExtrato++;
    const mp=gross/rev,mr=real/rev,cai=mp>=t&&mr<t;if(cai)tot.caem++;
    tot.rev+=rev;tot.gross+=gross;tot.real+=real;tot.loss+=loss;tot.inv+=inv;tot.sobra+=sobra;
    items.push({r,code,name:r.product.produto,fam:r.product.familia,rev,gross,real,mp,mr,loss,inv,sobra,impact:loss+inv,q,lr:saleQ>0?lossQ/saleQ:0,lojas,com,cai,unit:pxUnit(code)});
  }
  return{range,items,tot,t};
}
function pxRangeText(range){return range?`extrato de ${opShort(range.start)} a ${opShort(range.end)}${range.fit==='extrato'?' (últimos 90 dias do extrato: ele não cobre o período da planilha)':''}`:'';}
function pxNeedOps(box){
  if(app.operations?.length)return false;
  if(typeof ensureOperations==='function'&&!pxOpsAsked){pxOpsAsked=true;ensureOperations().then(()=>{if(app.operations?.length)renderPrices();});}
  box.insertAdjacentHTML('beforeend',`<div class="card op3-card"><div class="cardbody"><p class="op3-muted">${app.operationsLoading||pxOpsAsked?'Carregando o extrato de produtos (aba Operações)…':'Sem extrato de produtos importado. Importe o PDF do Alterdata na aba Operações para calcular as perdas.'}</p></div></div>`);
  return true;
}
function pxRenderReal(box,rows){
  if(pxNeedOps(box))return;
  const{range,items,tot,t}=pxReal(rows),per=pxView.per==='mes'?'/mês':'no período';
  const mp=tot.rev>0?tot.gross/tot.rev:null,mr=tot.rev>0?tot.real/tot.rev:null;
  const list=items.filter(i=>i.impact>0.005).sort((a,b)=>b.impact-a.impact),shown=list.slice(0,pxView.realLimit);
  const kinds=i=>{const k={};for(const l of i.lojas)for(const[n,v]of Object.entries(l.kinds))k[n]=(k[n]||0)+v;return Object.entries(k).sort((a,b)=>b[1]-a[1]).map(([n,v])=>`${n} ${pxQty(v,i.unit)}`).join(' · ');};
  const lojaTxt=i=>i.lojas.filter(l=>l.lr>0||l.ir>0).map(l=>`${STORE_SHORT[l.store]||STORES[l.store]} ${fmtPct(l.mr)}`).join(', ');
  const pmTxt=i=>{const ps=i.lojas.filter(l=>l.mr<t).map(l=>l.pm);return ps.length?fmtCurrency(Math.max(...ps)):'—';};
  box.insertAdjacentHTML('beforeend',`<div class="px-head"><div><b>Margem real: a perda da operação entra no custo</b><span class="op3-muted">planilha × ${esc(pxRangeText(range))} · perda e falta em kg sobre o que saiu (venda, produção e transferência), por produto e loja · sobra no inventário não reduz o custo</span></div>${pxPerToggle()}</div>
  <div class="op3-kpis px-kpis">
    ${opKpi('Margem da planilha',mp!=null?fmtPct(mp):'—',`meta ${fmtPct(t)} · sem perdas`)}
    ${opKpi('Margem real',mr!=null?fmtPct(mr):'—',mp!=null?`${fmtPct(Math.abs(mp-mr)).replace('%',' p.p.')} a menos que a planilha`:'',''," px-hl")}
    ${opKpi('Perda que vira custo',pxMoney(tot.loss),`${per} · limpeza, sangue, estragado`)}
    ${opKpi('Falta no inventário',pxMoney(tot.inv),`${per} · sobra ${pxMoney(tot.sobra)} fica fora`)}
    ${opKpi('Caem abaixo da meta',tot.caem,`só por causa da perda${tot.semExtrato?` · ${tot.semExtrato} sem extrato`:''}`,'',tot.caem?'alert':'')}
  </div>
  <div class="card op3-card"><div class="cardhead"><h2>Onde a perda come a margem</h2><span>${list.length} produto(s) com perda ou falta · ordenado pelo custo da perda e da falta ${per}</span></div><div class="cardbody">
  ${shown.length?`<div class="tablewrap op3-tw" tabindex="0" aria-label="Tabela (deslize para ver mais)"><table class="op3-tbl px-real"><thead><tr><th>Produto</th><th class="num">Margem planilha → real</th><th>Perda e falta (sobre o que saiu)</th><th class="num">Preço para ${fmtPct(t)} com perda</th><th class="num">Perda + falta</th></tr></thead><tbody>${shown.map(i=>`<tr><td class="op3-name"><button type="button" class="op3-link" onclick="pxView.sim='${encodeURIComponent(i.code)}';pxSetTab('sim')" title="Abrir no simulador">${esc(i.name)}</button><small>${esc(i.code)} · ${esc(i.fam)}</small></td><td class="num"><b>${fmtPct(i.mp)}</b><small>→ <b class="${i.mr<t?'pr3-neg':''}">${fmtPct(i.mr)}</b>${i.cai?' <span class="px-flag" title="Na planilha está na meta; com a perda fica abaixo">abaixo da meta</span>':''}</small></td><td><span class="px-lr">${fmtPct(i.lr)} perda${i.inv>0?` · falta ${pxMoney(i.inv)}`:''}</span><small>${esc(kinds(i))}${lojaTxt(i)?` · real ${esc(lojaTxt(i))}`:''}</small></td><td class="num">${pmTxt(i)}</td><td class="num"><b>− ${pxMoney(i.impact)}</b><small>${per}</small></td></tr>`).join('')}</tbody></table></div>${list.length>pxView.realLimit?`<button class="btn sm op3-more" type="button" onclick="pxView.realLimit+=20;renderPrices()">Ver mais ${Math.min(20,list.length-pxView.realLimit)} de ${list.length}</button>`:''}`:'<p class="op3-muted">Nenhuma perda no extrato para os produtos filtrados. 👍</p>'}
  </div></div>`);
}
const STORE_SHORT={'001':'Cor','002':'Crr','003':'Bin'};
function pxPerToggle(){return`<div class="pk-row px-toggle" role="group" aria-label="Mostrar valores">${[['mes','Por mês'],['periodo','No período']].map(([k,l])=>`<button type="button" class="pk-chip${pxView.per===k?' on':''}" aria-pressed="${pxView.per===k}" onclick="pxView.per='${k}';renderPrices()">${l}</button>`).join('')}</div>`;}
/* melhor mês de venda no extrato (para testar se o volume do empate é realista) */
function pxBestMonth(code,stores){
  const m={};for(const o of app.operations||[])if(o.productCode===code&&o.category==='sale'&&stores.includes(o.store)){const k=o.date.slice(0,7);m[k]=(m[k]||0)+Math.abs(num(o.quantity));}
  const e=Object.entries(m).sort((a,b)=>b[1]-a[1])[0];return e?{month:e[0],q:e[1]}:null;
}
function pxRenderSim(box,rows){
  const R=pxReal(rows),cand=R.items.filter(i=>i.q>0).sort((a,b)=>b.rev-a.rev);
  if(!cand.length){box.insertAdjacentHTML('beforeend','<div class="card op3-card"><div class="cardbody"><p class="op3-muted">Nenhum produto com venda e custo nos filtros.</p></div></div>');return;}
  const code=decodeURIComponent(pxView.sim||''),it=cand.find(i=>i.code===code)||cand[0];pxView.sim=encodeURIComponent(it.code);
  const lojas=it.lojas.filter(l=>pxView.simStore==='all'||l.store===pxView.simStore),L=lojas.length?lojas:it.lojas,Q=L.reduce((a,l)=>a+l.q,0)||1;
  const P=L.reduce((a,l)=>a+l.q*l.p,0)/Q,C=L.reduce((a,l)=>a+l.q*l.c,0)/Q,CR=L.reduce((a,l)=>a+l.q*l.cr,0)/Q,real=pxView.simReal&&app.operations?.length,cu=real?CR:C;
  const Qm=pxMes(Q),u=it.unit||'kg',t=R.t,P2=pxView.simPct?Math.round(P*(1+pxView.simPct/100)*100)/100:P,L0=Qm*(P-cu),u1=P2-cu;
  const need=u1>0?L0/u1:null,sug=cu/(1-t),Lsug=Qm*(sug-cu),needKeep=P-cu>0?Lsug/(P-cu):null;
  const best=app.operations?.length?pxBestMonth(it.code,L.map(l=>l.store)):null;
  const real_=q=>!best||q==null?'':q<=Qm*1.0001?'<span class="px-ok">o volume de hoje já cobre</span>':q<=best.q?`<span class="px-ok">já vendeu ${pxQty(best.q,u)} em ${opMonthName(best.month)}</span>`:`<span class="px-bad">acima do melhor mês (${pxQty(best.q,u)} em ${opMonthName(best.month)})</span>`;
  const mk=(p)=>cu>0?(p-cu)/cu:null,mg=p=>p>0?(p-cu)/p:null,dq=q=>q==null?'—':Math.abs(q-Qm)<Math.max(.05,Qm*.0005)?'igual a hoje':`${q>=Qm?'+':'−'} ${pxQty(Math.abs(q-Qm),u)} (${q>=Qm?'+':'−'}${fmtPct(Math.abs(q/Qm-1))})`;
  const steps=[-10,-5,0,5,10].map(x=>({lab:x?`${x>0?'+':''}${x}%`:'Hoje',p:x?Math.round(P*(1+x/100)*100)/100:P})).concat(sug>P*1.001?[{lab:'Sugerido',p:Math.round(sug*100)/100}]:[]).sort((a,b)=>a.p-b.p);
  box.insertAdjacentHTML('beforeend',`<div class="px-head"><div><b>Simulador preço × volume</b><span class="op3-muted">mesmo lucro em R$ com outro preço · volume da planilha convertido para mês · ${real?'custo com perdas do '+esc(pxRangeText(R.range)):'custo da planilha'}</span></div></div>
  ${pxPickerHtml(cand,it)}
  <div class="card op3-card px-sim"><div class="cardbody">
    <div class="px-sim-sel"><span class="op3-kl">Simulando</span><b>${esc(it.name)}</b><small>${esc(it.code)} · ${esc(it.fam)}</small></div>
    <div class="px-sim-ctl">
      <div class="px-f"><span>Loja</span><div class="pk-row">${[['all','Todas'],...it.lojas.map(l=>[l.store,STORES[l.store]])].map(([k,l])=>`<button type="button" class="pk-chip${pxView.simStore===k?' on':''}" aria-pressed="${pxView.simStore===k}" onclick="pxView.simStore='${k}';renderPrices()">${esc(l)}</button>`).join('')}</div></div>
      <label class="px-f px-chk"><input type="checkbox" ${pxView.simReal?'checked':''} ${app.operations?.length?'':'disabled'} onchange="pxView.simReal=this.checked;renderPrices()"><span>Custo com perdas (Operações)</span></label>
    </div>
    <div class="px-sim-grid">
      <div class="px-sim-now"><span class="op3-kl">Hoje</span><strong>${fmtCurrency(P)}<small>/${u||'un'}</small></strong>
        <dl><dt>Custo${real?' real':''}</dt><dd>${fmtCurrency(cu)}${real&&CR>C+.005?` <small>(planilha ${fmtCurrency(C)})</small>`:''}</dd><dt>Venda no período</dt><dd>${pxQty(Q,u)} <small>${esc(pxShortPeriod())}</small></dd><dt>Venda por mês</dt><dd>${pxQty(Qm,u)}/mês</dd><dt>Lucro bruto</dt><dd>${fmtMoney(L0)}/mês</dd><dt>Margem · markup</dt><dd>${fmtPct(mg(P))} · ${fmtPct(mk(P))}</dd></dl></div>
      <div class="px-sim-new"><label class="op3-kl" for="pxSimRange">Novo preço: <b>${fmtCurrency(P2)}</b> (${pxView.simPct>0?'+':''}${pxView.simPct}%)</label>
        <input id="pxSimRange" type="range" min="-20" max="20" step="1" value="${pxView.simPct}" oninput="pxView.simPct=Number(this.value);renderPriceExec(pxLastRows);document.getElementById('pxSimRange')?.focus()">
        <dl><dt>Margem · markup</dt><dd>${fmtPct(mg(P2))} · ${fmtPct(mk(P2))}</dd><dt>Para manter ${fmtMoney(L0)}/mês</dt><dd>${need==null?'<span class="px-bad">abaixo do custo: nenhum volume compensa</span>':`<b>${pxQty(need,u)}/mês</b> · ${dq(need)}`}</dd><dt></dt><dd>${real_(need)}</dd></dl>
        <p class="px-note">${pxView.simPct<0&&need!=null?`Baixar ${fmtPct(-pxView.simPct/100)} só vale se as vendas subirem pelo menos ${fmtPct(need/Qm-1)}.`:pxView.simPct>0&&need!=null?`Subir ${fmtPct(pxView.simPct/100)} ainda dá o mesmo lucro mesmo que as vendas caiam até ${fmtPct(1-need/Qm)}.`:'Mexa no preço para ver quanto o volume precisa mudar.'}</p></div>
      <div class="px-sim-keep"><span class="op3-kl">Manter o preço e compensar no volume</span>
        ${mg(P)>=t?`<p>Já está na meta de ${fmtPct(t)} com ${real?'custo real':'custo da planilha'}. ✅</p>`:needKeep==null?'<p class="px-bad">Vende abaixo do custo: volume não resolve, é preciso subir o preço.</p>':`<p>No preço sugerido (${fmtCurrency(sug)}, margem ${fmtPct(t)}) o lucro seria <b>${fmtMoney(Lsug)}/mês</b>. Mantendo ${fmtCurrency(P)}, é preciso vender <b>${pxQty(needKeep,u)}/mês</b> · ${dq(needKeep)}.</p><p>${real_(needKeep)}</p><p class="px-note">A margem % continua ${fmtPct(mg(P))}: volume aumenta o lucro em R$, não a margem.</p>`}</div>
    </div>
    <div class="tablewrap op3-tw" tabindex="0" aria-label="Tabela (deslize para ver mais)"><table class="op3-tbl px-steps"><thead><tr><th>Cenário</th><th class="num">Preço</th><th class="num">Margem</th><th class="num">Markup</th><th class="num">Venda para o mesmo lucro</th><th class="num">Variação</th></tr></thead><tbody>${steps.map(s=>{const uu=s.p-cu,q=uu>0?L0/uu:null;return`<tr class="${s.lab==='Hoje'?'px-today':''}"><td>${s.lab}</td><td class="num">${fmtCurrency(s.p)}</td><td class="num ${mg(s.p)<t?'pr3-neg':''}">${fmtPct(mg(s.p))}</td><td class="num">${fmtPct(mk(s.p))}</td><td class="num">${q==null?'—':pxQty(q,u)+'/mês'}</td><td class="num">${s.lab==='Hoje'?'—':dq(q)}</td></tr>`;}).join('')}</tbody></table></div>
  </div></div>`);
}
let pxLastRows=[];
function renderPriceExec(rows){
  const box=document.getElementById('priceExec');if(!box)return;pxLastRows=rows;
  const tabs=`<div class="pk-row px-tabs" role="tablist" aria-label="Análise de preços">${Object.entries(PX_TABS).map(([k,l])=>`<button type="button" role="tab" class="pk-chip${pxView.tab===k?' on':''}" aria-selected="${pxView.tab===k}" onclick="pxSetTab('${k}')">${l}</button>`).join('')}</div>`;
  if(pxView.tab==='exec'){pxRenderExec(box,rows);box.insertAdjacentHTML('afterbegin',tabs);return;}
  box.innerHTML=tabs;
  if(pxView.tab==='real')pxRenderReal(box,rows);else{pxRenderSim(box,rows);pxSimList();}
}

/* v3.11: escolher o produto do simulador sem lista suspensa — família + busca pelo nome + lista com a venda atual */
function pxPickerHtml(cand,it){
  pxSimCand=cand;const fams=[...new Set(cand.map(i=>i.fam))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  return`<div class="card op3-card px-pick"><div class="cardbody">
    <div class="px-pick-row"><span class="px-pl">Família</span><div class="pk-row">${[['all','Todas'],...fams.map(f=>[f,f])].map(([k,l])=>`<button type="button" class="pk-chip${pxView.simFam===k?' on':''}" aria-pressed="${pxView.simFam===k}" onclick="pxView.simFam=decodeURIComponent('${encodeURIComponent(k)}');pxView.simLimit=12;pxSimList()">${esc(l)}</button>`).join('')}</div></div>
    <div class="px-pick-row"><span class="px-pl">Produto</span><div class="search px-psearch"><input type="search" id="pxSimQ" value="${esc(pxView.simQ)}" placeholder="Buscar pelo nome do produto…" aria-label="Buscar produto pelo nome" oninput="pxView.simQ=this.value;pxView.simLimit=12;pxSimList()"></div></div>
    <div id="pxPList" class="px-plist"></div></div></div>`;
}
function pxSimList(){
  const box=document.getElementById('pxPList');if(!box)return;const q=norm(pxView.simQ||''),sel=decodeURIComponent(pxView.sim||''),t=priceTarget();
  if(document.querySelectorAll)document.querySelectorAll('.px-pick .pk-chip').forEach(b=>{const on=b.getAttribute('onclick').includes(`'${encodeURIComponent(pxView.simFam)}'`);b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);});
  const list=pxSimCand.filter(i=>(pxView.simFam==='all'||i.fam===pxView.simFam)&&(!q||norm(i.name).includes(q))),shown=list.slice(0,pxView.simLimit);
  box.innerHTML=shown.length?`<div class="tablewrap op3-tw" tabindex="0" aria-label="Produtos (deslize para ver mais)"><table class="op3-tbl px-ptab"><thead><tr><th>Produto</th><th class="num">Venda no período</th><th class="num">Por mês</th><th class="num">Margem</th><th class="num">Margem real</th></tr></thead><tbody>${shown.map(i=>`<tr class="${i.code===sel?'on':''}"><td class="op3-name"><button type="button" class="op3-link" onclick="pxView.sim='${encodeURIComponent(i.code)}';pxView.simPct=0;renderPrices();document.querySelector('.px-sim')?.scrollIntoView({behavior:'smooth',block:'start'})">${esc(i.name)}</button>${pxView.simFam==='all'?`<small>${esc(i.fam)}</small>`:''}<small class="px-mob">${pxQty(i.q,i.unit)} no período · margem ${fmtPct(i.mp)}${i.com?` · real ${fmtPct(i.mr)}`:''}</small></td><td class="num">${pxQty(i.q,i.unit)}</td><td class="num">${pxQty(pxMes(i.q),i.unit)}</td><td class="num ${i.mp<t?'pr3-neg':''}">${fmtPct(i.mp)}</td><td class="num ${i.mr<t?'pr3-neg':''}">${i.com?fmtPct(i.mr):'—'}</td></tr>`).join('')}</tbody></table></div>${list.length>shown.length?`<button class="btn sm op3-more" type="button" onclick="pxView.simLimit+=20;pxSimList()">Ver mais ${Math.min(20,list.length-shown.length)} de ${list.length}</button>`:''}`:'<p class="op3-muted">Nenhum produto com esse nome nesta família.</p>';
}
function pxShortPeriod(){const a=typeof hsActive==='function'&&hsActive()&&hsAnalysis();if(a)return`${hsFmt(a.range.start)}–${hsFmt(a.range.end)}`;const p=app.period||{};return p.start?`${formatDate(p.start)}–${formatDate(p.end)}`:'';}
