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
function renderPriceExec(rows){
  const box=document.getElementById('priceExec');if(!box)return;
  const{items,tot}=pxAnalyze(rows),meta=tot.target,per=pxView.per==='mes'?'/mês':'no período',lift=tot.rev>0?(tot.gross+tot.gain)/(tot.rev+tot.below+tot.meta):null;
  const tiers=Object.keys(PX_TIERS).map(k=>{const l=items.filter(i=>i.tier===k);return{k,n:l.length,g:l.reduce((a,i)=>a+i.gain,0)};});
  // quem puxa a margem para baixo: lacuna até a meta, em R$
  const gap=items.filter(i=>i.gap>0).sort((a,b)=>b.gap-a.gap).slice(0,8),gmax=Math.max(...gap.map(i=>i.gap),1);
  // margem por família (mix)
  const fams={};for(const i of items){const f=fams[i.fam]||(fams[i.fam]={rev:0,gross:0,gain:0});f.rev+=i.rev;f.gross+=i.gross;f.gain+=i.gain;}
  const famList=Object.entries(fams).sort((a,b)=>b[1].rev-a[1].rev);
  const periodo=app.period?.start?`${formatDate(app.period.start)} a ${formatDate(app.period.end)} (${periodDays()} dias)`:`${periodDays()} dias`;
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
