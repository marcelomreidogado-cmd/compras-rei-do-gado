/* Histórico de vendas por período (v3.8, 29/11/2026).
   A planilha COMPRAS do Alterdata traz o TOTAL vendido no período escolhido na hora de tirar o relatório,
   sem a data de cada venda. Por isso cada importação vira um BLOCO com início e fim obrigatórios:
     compras_gerencial_v3/salesBlocks/<início>_<fim> = {start,end,file,importedAt,importedBy,s:{<fbKey>:[001,002,003]},c:{…compras}}
   Regras (nunca soma o mesmo dia duas vezes, nunca apaga sem avisar):
     • mesmo período de novo → substitui aquele bloco;
     • período que engloba blocos menores (ex.: a semana depois de importar os dias) → substitui os que ficam dentro;
     • período que CRUZA um bloco (parte dentro, parte fora) → só grava se a pessoa escolher substituir o bloco antigo
       (os dias dele fora do novo período ficam sem venda e aparecem como "falta importar"),
       ou, se o novo cabe inteiro dentro de um bloco maior, só atualiza estoque, custo e preço;
     • período antigo (termina antes do último) → entra no histórico sem mexer no estoque, custo e preço atuais.
   As abas somam os blocos do período escolhido (Última importação, 7/30/90 dias, Tudo ou datas).
   Bloco que entra só em parte no período é proporcional aos dias e aparece como estimado.
   Estoque, custo e preço vêm sempre da importação mais recente (core.products). */
const HS_VIEWS={last:'Última importação',d7:'7 dias',d30:'30 dias',d90:'90 dias',all:'Tudo',custom:'Escolher datas'};
let hsView=(()=>{try{return{mode:'last',start:'',end:'',...JSON.parse(localStorage.getItem('rdg_analise_vendas')||'{}')};}catch(e){return{mode:'last',start:'',end:''};}})();
let hsCache=null,hsPending=null;
const hsDay=(d,o)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+o);return x.toISOString().slice(0,10);};
const hsDays=(a,b)=>Math.round((new Date(b+'T12:00:00Z')-new Date(a+'T12:00:00Z'))/864e5)+1;
const hsFmt=d=>d?d.slice(8,10)+'/'+d.slice(5,7)+(d.slice(0,4)!==String(new Date().getFullYear())?'/'+d.slice(2,4):''):'—';
const hsToday=()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);};
function hsBlocks(){return Object.entries(app.salesBlocks||{}).filter(([,b])=>b&&b.start&&b.end).map(([id,b])=>({id,...b})).sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));}
function hsActive(){return hsBlocks().length>0;}
function hsLatest(){let m=null;for(const b of hsBlocks())if(!m||b.end>m.end||(b.end===m.end&&b.start>m.start))m=b;return m;}
function hsTouch(){app.salesBlocksVersion=(app.salesBlocksVersion||0)+1;hsCache=null;if(typeof hsSumCache!=='undefined')hsSumCache.clear();}
function hsRange(){
  const bl=hsBlocks();if(!bl.length)return null;const last=hsLatest(),end=last.end,m=hsView.mode;
  if(m==='last')return{start:last.start,end};
  if(m==='all')return{start:bl[0].start,end};
  if(m==='custom'&&hsView.start&&hsView.end&&hsView.start<=hsView.end)return{start:hsView.start,end:hsView.end};
  const n={d7:7,d30:30,d90:90}[m]||30;return{start:hsDay(end,-(n-1)),end};
}
const hsSumCache=new Map();
/* soma os blocos de um intervalo qualquer (proporcional quando o bloco entra só em parte) */
function hsSum(range){
  const key=JSON.stringify([range.start,range.end,app.salesBlocksVersion||0,Object.keys(app.salesBlocks||{}).length]);if(hsSumCache.has(key))return hsSumCache.get(key);
  const sales=new Map(),purch=new Map(),covered=new Set(),partial=[],used=[];
  const add=(map,obj,f)=>{for(const[k,v]of Object.entries(obj||{})){const t=map.get(k)||[0,0,0];(v||[]).forEach((x,i)=>{t[i]+=num(x)*f;});map.set(k,t);}};
  for(const b of hsBlocks()){
    const a=b.start>range.start?b.start:range.start,z=b.end<range.end?b.end:range.end;if(a>z)continue;
    const f=hsDays(a,z)/hsDays(b.start,b.end);used.push(b);if(f<0.9999)partial.push({...b,inDays:hsDays(a,z),days:hsDays(b.start,b.end)});
    for(let d=a;d<=z;d=hsDay(d,1))covered.add(d);
    add(sales,b.s,f);add(purch,b.c,f);
  }
  const gaps=[];let g=null;for(let d=range.start;d<=range.end;d=hsDay(d,1)){if(!covered.has(d)){if(!g)g={start:d,end:d};else g.end=d;}else if(g){gaps.push(g);g=null;}}if(g)gaps.push(g);
  const r={key,range,days:hsDays(range.start,range.end),covered:covered.size,gaps,partial,used,sales,purch};
  if(hsSumCache.size>40)hsSumCache.clear();hsSumCache.set(key,r);return r;
}
function hsAnalysis(){const range=hsRange();return range?hsSum(range):null;}
/* período anterior do mesmo tamanho (para "semana contra semana anterior"); só quando está todo importado */
function hsPrev(){const a=hsActive()&&hsAnalysis();if(!a)return null;const r={start:hsDay(a.range.start,-a.days),end:hsDay(a.range.start,-1)},p=hsSum(r);return p.covered===p.days?p:null;}
/* últimos 7 dias do período (para a tendência da Sugestão de compras); só quando estão todos importados */
function hsLast7(){const a=hsActive()&&hsAnalysis();if(!a||a.days<=7)return null;const r={start:hsDay(a.range.end,-6),end:a.range.end},p=hsSum(r);return p.covered===7?p:null;}
function hsVal(sum,product,store){const v=sum?.sales.get(fbKey(product.codigo_produto));return v?v[STORE_IDS.indexOf(store)]:0;}
/* venda e compra do período escolhido (sem histórico: o que veio na última planilha) */
function hsSales(product,store){if(!hsActive())return num(product['venda_periodo_'+store]);const v=hsAnalysis().sales.get(fbKey(product.codigo_produto));return v?v[STORE_IDS.indexOf(store)]:0;}
function hsPurchases(product,store){if(!hsActive())return num(product['compra_periodo_'+store]);const v=hsAnalysis().purch.get(fbKey(product.codigo_produto));return v?v[STORE_IDS.indexOf(store)]:0;}
function hsPeriodDays(){const a=hsActive()&&hsAnalysis();return a?Math.max(1,a.covered):null;}
function hsPeriodText(){const a=hsActive()&&hsAnalysis();if(a)return`${hsFmt(a.range.start)} a ${hsFmt(a.range.end)} (${a.covered} dia${a.covered>1?'s':''} com venda importada)`;return app.period?.start?`${formatDate(app.period.start)} a ${formatDate(app.period.end)} (${periodDays()} dias)`:`${periodDays()} dias`;}
function hsSetView(mode,start,end){hsView={mode,start:start??hsView.start,end:end??hsView.end};if(mode==='custom'&&(!hsView.start||!hsView.end)){const r=hsRange();if(r){hsView.start=hsView.start||r.start;hsView.end=hsView.end||r.end;}}try{localStorage.setItem('rdg_analise_vendas',JSON.stringify(hsView));}catch(e){}hsCache=null;renderAll();}

/* ---------- planejar uma importação ---------- */
function hsPlan(start,end){
  const conflicts=hsBlocks().filter(b=>b.start<=end&&b.end>=start),latest=hsLatest();
  return{conflicts,same:conflicts.find(b=>b.start===start&&b.end===end)||null,
    contained:conflicts.filter(b=>b.start>=start&&b.end<=end),cross:conflicts.filter(b=>!(b.start>=start&&b.end<=end)),
    inside:conflicts.find(b=>b.start<=start&&b.end>=end&&!(b.start===start&&b.end===end))||null,
    isLatest:!latest||end>=latest.end,next:latest?hsDay(latest.end,1):'',
    trimmable:conflicts.filter(b=>!(b.start>=start&&b.end<=end)&&!(b.start<start&&b.end>end))};
}
function hsTrimRange(b,start,end){return b.start<start?{start:b.start,end:hsDay(start,-1)}:{start:hsDay(end,1),end:b.end};}
function hsPlanText(start,end){
  if(!start||!end)return{html:'<p class="hs-msg">Informe o período que você escolheu no Alterdata ao tirar o relatório.</p>',ok:false};
  if(end<start)return{html:'<p class="hs-msg bad">A data final precisa ser igual ou depois da inicial.</p>',ok:false};
  if(end>hsToday())return{html:'<p class="hs-msg bad">A data final não pode ser depois de hoje.</p>',ok:false};
  const p=hsPlan(start,end),dias=hsDays(start,end),list=bs=>bs.map(b=>`<b>${hsFmt(b.start)} a ${hsFmt(b.end)}</b>`).join(', ');
  let h=`<p class="hs-msg">Vendas de <b>${hsFmt(start)} a ${hsFmt(end)}</b> (${dias} dia${dias>1?'s':''}) entram no histórico${p.isLatest?' e o estoque, custo e preço passam a ser os deste relatório.':'. É um período antigo: o estoque, custo e preço atuais não mudam, e depois de importar a tela passa a mostrar estas datas.'}</p>`;
  if(p.same&&!p.cross.length)h+=`<p class="hs-msg warn">Este período já foi importado: a importação anterior dele é substituída (não soma).</p>`;
  const menores=p.contained.filter(b=>b!==p.same);if(menores.length)h+=`<p class="hs-msg warn">Substitui ${menores.length} importação(ões) que ficam dentro deste período: ${list(menores)}.</p>`;
  if(p.cross.length){
    h+=`<p class="hs-msg bad">Cruza com ${list(p.cross)}. A planilha traz só o total do período, então os dias em comum contariam duas vezes.${p.next&&p.next<=end&&p.next>start?` Para não cruzar, tire o relatório a partir de <b>${hsFmt(p.next)}</b>.`:''}</p>
    ${p.trimmable.length===p.cross.length?`<label class="hs-opt"><input type="radio" name="hsAction" value="trim" checked> <span><b>Já marcado:</b> os dias em comum passam a valer só deste relatório; encurtar ${list(p.cross)} para ${p.cross.map(b=>{const t=hsTrimRange(b,start,end);return`${hsFmt(t.start)}–${hsFmt(t.end)}`;}).join(', ')}, tirando a venda dos dias em comum na proporção dos dias (fica marcado como estimado)</span></label>`:''}
    <label class="hs-opt"><input type="radio" name="hsAction" value="replace"> Substituir ${p.cross.length>1?'essas importações':'essa importação'} por esta <b class="hs-danger">— as vendas de ${p.cross.map(b=>{const t=hsTrimRange(b,start,end);return b.start<start&&b.end>end?`${hsFmt(b.start)}–${hsFmt(hsDay(start,-1))} e ${hsFmt(hsDay(end,1))}–${hsFmt(b.end)}`:`${hsFmt(t.start)}–${hsFmt(t.end)}`;}).join(', ')} saem do histórico</b></label>
    ${p.inside?`<label class="hs-opt"><input type="radio" name="hsAction" value="snapshot"> Só atualizar estoque, custo e preço (as vendas destes dias já estão em ${list([p.inside])})</label>`:''}`;
    return{html:h,ok:false,needChoice:true};
  }
  return{html:h,ok:true};
}
/* v3.36: 28/12 a 03/01 com o ano do início igual ao do fim (o campo de data guarda o ano) → o início volta um ano */
function hsFixYear(a,z){if(!a||!z||z>=a)return a;const b=(Number(a.slice(0,4))-1)+a.slice(4);return b<=z&&hsDays(b,z)<=62?b:a;}
/* v3.37 (29/12/2026, Marcelo): a importação NÃO pede data. Vendas e estoque da planilha valem na hora como
   "Última importação" (bloco marcado semData; conta 7 dias para a venda por dia, que é a semana que ele costuma tirar).
   O que cruza com importações anteriores é encurtado (só vale o novo). Data só se ele quiser, pelo ✎ do período. */
function hsUndated(){const end=hsToday(),start=hsDay(end,-6),p=hsPlan(start,end);
  const action=p.cross.length?(p.trimmable.length===p.cross.length?'trim':'replace'):'save';return{start,end,action,semData:true,...p};}
function hsAskPeriod(fileName,products){
  return new Promise(resolve=>{
    const end=hsToday(); /* v3.36: datas livres e sem obrigação (ex.: segunda a segunda, ou os dias do ano passado) */
    let modal=document.getElementById('hsModal');if(!modal){modal=document.createElement('div');modal.id='hsModal';modal.className='modalback';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');document.body.appendChild(modal);}
    modal.innerHTML=`<div class="modal"><div class="modalhead"><h2>Período do relatório</h2></div><div class="modalbody">
      <p>Se quiser, informe o período que você escolheu no Alterdata ao tirar <b>${esc(fileName)}</b> (ex.: de segunda a segunda, ou os mesmos dias do ano passado). Pode deixar em branco.</p>
      <div class="hs-dates"><label>Início <input type="date" id="hsStart" value=""></label><label>Fim <input type="date" id="hsEnd" value="" max="${end}"></label></div>
      <div id="hsPlanBox" class="hs-plan"></div></div>
      <div class="modalfoot"><button class="btn" id="hsCancel" type="button">Cancelar</button><button class="btn primary" id="hsOk" type="button">Continuar</button></div></div>`;
    const imp=products?new Map(Object.entries(hsBlockFrom(products,{start:'',end:''},{}).s)):null,names=products?new Map(products.map(p=>[fbKey(p.codigo_produto),p.produto])):null;
    const $=id=>document.getElementById(id),upd=()=>{let a=$('hsStart').value,z=$('hsEnd').value;const fx=hsFixYear(a,z);if(fx!==a){$('hsStart').value=a=fx;}if(!a&&!z){$('hsPlanBox').innerHTML='<p class="hs-msg">Sem datas: o estoque, o custo e o preço passam a ser os desta planilha; as vendas analisadas continuam as da última importação com datas.</p>';$('hsOk').disabled=false;return;}const t=hsPlanText(a,z);$('hsPlanBox').innerHTML=t.html+(imp&&a&&z&&z>=a?(app.operations?.length?hsCheckHtml(hsCheckExtrato(imp,a,z,names),a,z):app.operationsLoading?'<p class="hs-msg hs-muted">Conferindo com o extrato…</p>':''):'');const chk=()=>{$('hsOk').disabled=!(t.ok||(t.needChoice&&modal.querySelector('input[name=hsAction]:checked')));};modal.querySelectorAll('input[name=hsAction]').forEach(r=>r.onchange=chk);chk();};
    const finish=v=>{modal.classList.remove('open');resolve(v);};
    $('hsStart').onchange=$('hsEnd').onchange=upd;$('hsStart').oninput=$('hsEnd').oninput=upd;
    $('hsCancel').onclick=()=>finish(null);
    $('hsOk').onclick=()=>{const s=$('hsStart').value,e=$('hsEnd').value;if(!s&&!e)return finish({start:'',end:'',action:'none',isLatest:true});const a=modal.querySelector('input[name=hsAction]:checked')?.value||'save';finish({start:s,end:e,action:a,...hsPlan(s,e)});};
    upd();modal.classList.add('open');$('hsStart').focus();
    if(imp&&!app.operations?.length&&typeof ensureOperations==='function'){app.operationsLoading=true;ensureOperations().then(()=>{if(modal.classList.contains('open'))upd();}).catch(()=>{app.operationsLoading=false;});}
  });
}

/* ---------- conferência planilha × extrato (v3.10) ----------
   A planilha e o extrato (aba Operações) trazem a venda dos mesmos dias. Se o período informado na importação
   estiver errado, a venda da planilha fica bem diferente da do extrato. Compara a quantidade vendida por loja
   (só produtos que estão nos dois) e avisa acima de 15% de diferença. Não bloqueia nada. */
const hsChkCache=new Map();
function hsCheckExtrato(sales,start,end,names){
  const ops=app.operations||[];if(!ops.length)return{status:'sem'};
  let tot=0;for(const v of sales.values())for(const x of v)tot+=num(x);const key=[start,end,ops.length,app.salesBlocksVersion||0,sales.size,Math.round(tot*1000)].join('|');if(hsChkCache.has(key))return hsChkCache.get(key);
  const bounds={},ext=new Map();
  for(const o of ops){const b=bounds[o.store]||(bounds[o.store]={min:o.date,max:o.date});if(o.date<b.min)b.min=o.date;if(o.date>b.max)b.max=o.date;
    if(o.category==='sale'&&o.date>=start&&o.date<=end){const k=fbKey(o.productCode),t=ext.get(k)||[0,0,0],i=STORE_IDS.indexOf(o.store);if(i>=0){t[i]+=Math.abs(num(o.quantity));ext.set(k,t);}}}
  const lojas=STORE_IDS.filter(st=>bounds[st]&&bounds[st].min<=start&&bounds[st].max>=end);
  let res;
  if(!lojas.length){const mx=Object.values(bounds).map(b=>b.max).sort().pop();res={status:'fora',max:mx};}
  else{
    const keys=[...sales.keys()].filter(k=>ext.has(k)),per=lojas.map(st=>{const i=STORE_IDS.indexOf(st);let p=0,e=0;for(const k of keys){p+=num(sales.get(k)[i]);e+=ext.get(k)[i];}return{store:st,p,e,r:e>0?p/e-1:null};});
    const P=per.reduce((a,x)=>a+x.p,0),E=per.reduce((a,x)=>a+x.e,0),r=E>0?P/E-1:null;
    const top=keys.map(k=>{let p=0,e=0;for(const st of lojas){const i=STORE_IDS.indexOf(st);p+=num(sales.get(k)[i]);e+=ext.get(k)[i];}return{k,name:names?.get(k)||k,p,e,d:p-e};}).filter(x=>Math.abs(x.d)>Math.max(3,.3*Math.max(x.p,x.e))).sort((a,b)=>Math.abs(b.d)-Math.abs(a.d)).slice(0,3);
    res={status:r!=null&&Math.abs(r)>.15||per.some(x=>x.r!=null&&Math.abs(x.r)>.25&&x.e>20)?'diverge':'ok',P,E,r,per,top,lojas,faltam:STORE_IDS.filter(st=>!lojas.includes(st))};
  }
  if(hsChkCache.size>20)hsChkCache.clear();hsChkCache.set(key,res);return res;
}
function hsNames(){return new Map((app.products||[]).map(p=>[fbKey(p.codigo_produto),p.produto]));}
function hsCheckHtml(c,start,end){
  if(!c||c.status==='sem')return'';
  if(c.status==='fora')return`<p class="hs-msg hs-muted">Conferência com o extrato: o extrato vai até ${hsFmt(c.max)}, então não dá para conferir ${hsFmt(start)}–${hsFmt(end)}. Importe o extrato na aba Operações para conferir.</p>`;
  const pct=x=>x==null?'—':Math.abs(x)<.005?'igual':`${x>0?'+':'−'}${fmtPct(Math.abs(x))}`,lojas=c.per.map(x=>`${STORES[x.store]} ${pct(x.r)}`).join(' · ');
  if(c.status==='ok')return`<p class="hs-msg ok">✓ Confere com o extrato: venda da planilha ${fmtQty(Math.round(c.P))} × extrato ${fmtQty(Math.round(c.E))} (${pct(c.r)}).${c.faltam.length?` ${c.faltam.map(s=>STORES[s]).join(', ')} sem extrato nesses dias.`:''}</p>`;
  return`<p class="hs-msg bad">⚠ A venda da planilha está ${pct(c.r)} em relação ao extrato nesses dias (${lojas}). Confira se o período informado é o mesmo que você escolheu no Alterdata.${c.top.length?` Maiores diferenças: ${c.top.map(x=>`${esc(x.name)} ${fmtQty(Math.round(x.p))} × ${fmtQty(Math.round(x.e))}`).join(' · ')}.`:''}</p>`;
}
/* monta o bloco a partir dos produtos importados e prepara a gravação (multi-caminho, junto com o core) */
function hsBlockFrom(products,per,meta){
  const r=v=>Math.round(num(v)*1000)/1000,blk={start:per.start,end:per.end,file:meta?.sourceFile||'',importedAt:meta?.importedAt||new Date().toISOString(),importedBy:(typeof currentUser!=='undefined'&&currentUser?.email)||meta?.importedBy||'',s:{},c:{}};if(per.semData)blk.semData=true;
  for(const p of products){const k=fbKey(p.codigo_produto),s=STORE_IDS.map(st=>r(p['venda_periodo_'+st])),c=STORE_IDS.map(st=>r(p['compra_periodo_'+st]));if(s.some(Boolean))blk.s[k]=s;if(c.some(Boolean))blk.c[k]=c;}
  return blk;
}
function hsApply(per,products,meta){
  app.salesBlocks=app.salesBlocks||{};const before={},upd={};
  if(per.action!=='snapshot'){
    const id=per.start+'_'+per.end,rm=[...per.contained,...(per.action==='replace'||per.action==='trim'?per.cross:[])];
    if(per.action==='trim')for(const b of per.cross){const t=hsTrimRange(b,per.start,per.end),f=hsDays(t.start,t.end)/hsDays(b.start,b.end),nid=t.start+'_'+t.end,sc=o=>Object.fromEntries(Object.entries(o||{}).map(([k,v])=>[k,(v||[]).map(x=>Math.round(num(x)*f*1000)/1000)]));
      const nb={...app.salesBlocks[b.id],start:t.start,end:t.end,s:sc(b.s),c:sc(b.c),est:`encurtada de ${hsFmt(b.start)}–${hsFmt(b.end)}`};if(!(nid in before))before[nid]=app.salesBlocks[nid]||null;app.salesBlocks[nid]=nb;upd['salesBlocks/'+nid]=nb;}
    for(const b of rm)if(b.id!==id){if(!(b.id in before))before[b.id]=app.salesBlocks[b.id]||null;delete app.salesBlocks[b.id];upd['salesBlocks/'+b.id]=null;}
    before[id]=app.salesBlocks[id]||null;app.salesBlocks[id]=hsBlockFrom(products,per,meta);upd['salesBlocks/'+id]=app.salesBlocks[id];
  }
  hsTouch();hsPending=upd;return before;
}
/* desfazer: volta cada bloco mexido para como estava; devolve o "antes" para poder refazer */
function hsRestore(before){
  if(!before)return null;app.salesBlocks=app.salesBlocks||{};const back={},upd={};
  for(const[id,b]of Object.entries(before)){back[id]=app.salesBlocks[id]||null;if(b)app.salesBlocks[id]=b;else delete app.salesBlocks[id];upd['salesBlocks/'+id]=b||null;}
  hsTouch();hsPending=upd;return back;
}
function hsTakePending(){const p=hsPending||{};hsPending=null;return p;}
/* primeira vez: registrar o período da base que já está no sistema (sem importar de novo) */
async function hsRegisterCurrent(){
  const s=document.getElementById('hsRegStart')?.value,e=document.getElementById('hsRegEnd')?.value;
  if(!s||!e||e<s)return showToast('Período inválido','Informe o início e o fim do relatório que está na base.','error');
  const id=s+'_'+e,blk=hsBlockFrom(app.products,{start:s,end:e},app.meta);app.salesBlocks={...(app.salesBlocks||{}),[id]:blk};app.period={start:s,end:e};hsTouch();saveState();renderAll();
  try{await dbRef('salesBlocks/'+id).set(cleanJson(blk));showToast('Período registrado',`Vendas de ${hsFmt(s)} a ${hsFmt(e)} guardadas no histórico.`);}catch(error){showToast('Registrado só neste computador',firebaseErrorMessage(error),'error');}
}
/* ---------- barra "Vendas analisadas" (Visão geral, Sugestão, Produtos, Produtos e preços, Complementos) ---------- */
const HS_PAGES=['overview','purchase','products','prices','extras'];
/* v3.15: o período fica como a primeira linha do cartão de filtros (.fbar-period) e a linha cinza de baixo (.fbar-info)
   junta o que antes ficava na faixa "Base / última importação": planilha, quando e por quem, avisos e Desfazer. */
/* v3.23: a linha de baixo do cartão de filtros mostra só o PERÍODO SELECIONADO, grande e no centro
   (com as datas para escolher quando for "Escolher datas") e o Desfazer. Avisos só os que mudam decisão:
   importação atrasada, dias sem importar e planilha × extrato. Detalhes da planilha ficam na dica (title). */
function hsBigPeriod(a,custom){
  const fmt=d=>d?`${d.slice(8,10)}/${d.slice(5,7)}/${d.slice(0,4)}`:'—';
  const ult=typeof hsLatest==='function'&&hsLatest(),semData=!custom&&hsView.mode==='last'&&ult?.semData;
  if(semData)return`<div class="pbig"><span class="pbig-l">Última importação</span><span class="pbig-v"><b>sem data</b></span><span class="pbig-n">conta ${a.covered} dias</span>${hsFixLink()}</div>`;
  const datas=custom?`<label class="pbig-d"><span class="sr-only">De</span><input type="date" value="${a.range.start}" onchange="hsPickDate(this,'start')"></label><span class="pbig-a">a</span><label class="pbig-d"><span class="sr-only">Até</span><input type="date" value="${a.range.end}" onchange="hsPickDate(this,'end')"></label>`:`<b>${fmt(a.range.start)}</b><span class="pbig-a">a</span><b>${fmt(a.range.end)}</b>`;
  return`<div class="pbig"><span class="pbig-l">Período selecionado</span><span class="pbig-v">${datas}</span><span class="pbig-n">${a.covered} dia${a.covered>1?'s':''}</span>${hsFixLink()}</div>`;
}
/* v3.33: importou um período que não é o mais recente (ex.: Natal do ano passado) → a tela passa a mostrar
   exatamente esse período; antes continuava na "Última importação" e parecia que a data não tinha sido aceita. */
function hsShowImported(per){if(!per||!per.start||!per.end)return;if(per.isLatest&&per.action!=='snapshot'){if(hsView.mode==='custom')hsSetView('last');return;}hsSetView('custom',per.start,per.end);}
function hsPickDate(el,which){const v=el.value;if(!/^(19|20)\d\d-\d\d-\d\d$/.test(v))return;
  let a=which==='start'?v:hsView.start,z=which==='end'?v:hsView.end;if(a&&z&&a>z){if(which==='start')z=a;else a=z;}hsSetView('custom',a,z);}
function hsMonthBack(d){const x=new Date(d+'T12:00:00Z');const day=x.getUTCDate();x.setUTCDate(1);x.setUTCMonth(x.getUTCMonth()-1);const last=new Date(Date.UTC(x.getUTCFullYear(),x.getUTCMonth()+1,0,12)).getUTCDate();x.setUTCDate(Math.min(day,last));return x.toISOString().slice(0,10);}
/* v3.26: corrigir o período da última importação (quando foi registrada com as datas erradas) */
function hsFixPlan(id,start,end){
  const others=hsBlocks().filter(b=>b.id!==id&&b.start<=end&&b.end>=start);
  return{contained:others.filter(b=>b.start>=start&&b.end<=end),cross:others.filter(b=>!(b.start>=start&&b.end<=end))};
}
function hsFixLatest(){
  const last=hsLatest();if(!last)return;
  let modal=document.getElementById('hsModal');if(!modal){modal=document.createElement('div');modal.id='hsModal';modal.className='modalback';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');document.body.appendChild(modal);}
  modal.innerHTML=`<div class="modal"><div class="modalhead"><h2>Corrigir período da última importação</h2></div><div class="modalbody">
    <p>A planilha <b>${esc(last.file||'')}</b> foi guardada como <b>${hsFmt(last.start)} a ${hsFmt(last.end)}</b>. Informe o período certo do relatório tirado no Alterdata. As vendas não mudam, só os dias a que pertencem.</p>
    <div class="hs-dates"><label>Início <input type="date" id="hsFixStart" value="${hsMonthBack(last.end)}"></label><label>Fim <input type="date" id="hsFixEnd" value="${last.end}"></label></div>
    <div id="hsFixBox" class="hs-plan"></div></div>
    <div class="modalfoot"><button class="btn" id="hsFixCancel" type="button">Cancelar</button><button class="btn primary" id="hsFixOk" type="button">Corrigir</button></div></div>`;
  const $=i=>document.getElementById(i),list=bs=>bs.map(b=>`<b>${hsFmt(b.start)} a ${hsFmt(b.end)}</b>`).join(', ');
  const upd=()=>{const a=$('hsFixStart').value,z=$('hsFixEnd').value;let h='',ok=true;
    if(!a||!z||z<a){h='<p class="hs-msg bad">A data final precisa ser igual ou depois da inicial.</p>';ok=false;}
    else if(z>hsToday()){h='<p class="hs-msg bad">A data final não pode ser depois de hoje.</p>';ok=false;}
    else{const p=hsFixPlan(last.id,a,z),d=hsDays(a,z);h=`<p class="hs-msg">Passa a valer de <b>${hsFmt(a)} a ${hsFmt(z)}</b> (${d} dia${d>1?'s':''}).</p>`;
      if(p.contained.length)h+=`<p class="hs-msg warn">Substitui ${list(p.contained)}, que fica(m) dentro deste período.</p>`;
      if(p.cross.length)h+=`<p class="hs-msg warn">${list(p.cross)} será(ão) encurtada(s) para não contar os dias em comum duas vezes (proporcional, fica marcado como estimado).</p>`;}
    $('hsFixBox').innerHTML=h;$('hsFixOk').disabled=!ok;};
  $('hsFixStart').onchange=$('hsFixEnd').onchange=$('hsFixStart').oninput=$('hsFixEnd').oninput=upd;
  $('hsFixCancel').onclick=()=>modal.classList.remove('open');
  $('hsFixOk').onclick=async()=>{const a=$('hsFixStart').value,z=$('hsFixEnd').value,w=hsFixApply(last.id,a,z);modal.classList.remove('open');
    if(!w)return;saveState();renderAll();
    try{await dbRef().update(cleanJson(w));showToast('Período corrigido',`A última importação agora vale de ${hsFmt(a)} a ${hsFmt(z)}.`);}catch(error){showToast('Corrigido só neste computador',firebaseErrorMessage(error),'error');}};
  upd();modal.classList.add('open');$('hsFixStart').focus();
}
/* devolve as gravações (multi-caminho, nunca a raiz) */
function hsFixApply(id,start,end){
  const b=app.salesBlocks?.[id];if(!b||!start||!end||end<start)return null;const nid=start+'_'+end,p=hsFixPlan(id,start,end),w={};
  for(const o of p.contained){delete app.salesBlocks[o.id];w['salesBlocks/'+o.id]=null;}
  for(const o of p.cross){const t=hsTrimRange(o,start,end),f=hsDays(t.start,t.end)/hsDays(o.start,o.end),tid=t.start+'_'+t.end,sc=x=>Object.fromEntries(Object.entries(x||{}).map(([k,v])=>[k,(v||[]).map(n=>Math.round(num(n)*f*1000)/1000)]));
    const nb={...app.salesBlocks[o.id],start:t.start,end:t.end,s:sc(o.s),c:sc(o.c),est:`encurtada de ${hsFmt(o.start)}–${hsFmt(o.end)}`};delete app.salesBlocks[o.id];w['salesBlocks/'+o.id]=null;app.salesBlocks[tid]=nb;w['salesBlocks/'+tid]=nb;}
  const nb={...b,start,end};delete nb.semData;if(nid!==id){delete app.salesBlocks[id];w['salesBlocks/'+id]=null;}app.salesBlocks[nid]=nb;w['salesBlocks/'+nid]=nb;
  if(app.period&&app.period.end===b.end){app.period={start,end};w['core/period']={start,end};}
  hsTouch();return w;
}
/* v3.27: discreto (ícone) no dia a dia; vira aviso só quando a última importação parece errada (1–2 dias) */
function hsFixSuspect(){const l=hsLatest();return l&&hsDays(l.start,l.end)<=2?l:null;}
function hsFixLink(){const l=hsLatest();return l?`<button type="button" class="fbar-link pbig-fix" onclick="hsFixLatest()" aria-label="Corrigir período da última importação" title="Corrigir período da última importação (${hsFmt(l.start)} a ${hsFmt(l.end)})">✎</button>`:'';}
function hsUndoLink(){return app.previousImport?.products?.length?`<button type="button" class="fbar-link pbig-undo" onclick="undoImport()" title="Volta para a base que existia antes da última importação">Desfazer última importação</button>`:'';}
function hsParts(){
  if(!hsActive()){const p=app.period||{};return{row:`<span class="fbar-lab">Período</span><span class="hs-info">Registre o período da base atual:</span><label class="hs-d">de <input type="date" id="hsRegStart" value="${esc(p.start||'')}"></label><label class="hs-d">a <input type="date" id="hsRegEnd" value="${esc(p.end||'')}"></label><button type="button" class="btn sm primary" onclick="hsRegisterCurrent()">Registrar período</button>`,info:''};}
  const a=hsAnalysis(),last=hsLatest(),warn=[];
  const late=hsDays(last.end,hsToday())-1;if(late>7)warn.push(`<span class="hs-w bad" title="A sugestão de compras usa a venda importada">Última venda importada: ${hsFmt(last.end)} (há ${late} dias)</span>`);
  {const sus=hsFixSuspect();if(sus){const d=hsDays(sus.start,sus.end);warn.push(`<button type="button" class="hs-w bad hs-w-btn" onclick="hsFixLatest()" title="O relatório mensal ficou guardado com poucos dias">A última importação ficou com ${d} dia${d>1?'s':''} (${hsFmt(sus.start)}${d>1?' a '+hsFmt(sus.end):''}) — corrigir período</button>`);}}
  if(a.gaps.length)warn.push(`<span class="hs-w bad" title="Importe o relatório destes dias para completar">Falta importar: ${a.gaps.slice(0,3).map(g=>g.start===g.end?hsFmt(g.start):`${hsFmt(g.start)}–${hsFmt(g.end)}`).join(', ')}${a.gaps.length>3?` e mais ${a.gaps.length-3}`:''}</span>`);
  if(app.operations?.length){const c=hsCheckExtrato(a.sales,a.range.start,a.range.end,hsNames());if(c.status==='diverge')warn.push(`<span class="hs-w bad" title="${esc(hsCheckHtml(c,a.range.start,a.range.end).replace(/<[^>]+>/g,''))}">Planilha × extrato: ${c.r>0?'+':'−'}${fmtPct(Math.abs(c.r||0))} na venda</span>`);}
  const chips=Object.entries(HS_VIEWS).map(([k,l])=>`<button type="button" class="pk-chip${hsView.mode===k?' on':''}" aria-pressed="${hsView.mode===k}" onclick="hsSetView('${k}')">${l}</button>`).join('');
  const m=app.meta||{},tip=`Estoque, custo e preço de ${hsFmt(last.end)} · planilha ${m.sourceFile||''} · importada ${m.importedAt?formatImportMoment(m.importedAt):''}${m.importedBy?' por '+m.importedBy:''}`;
  return{row:`<span class="fbar-lab">Período</span><div class="pk-row">${chips}</div>`,
    info:`<div class="pbig-row" title="${esc(tip)}">${hsBigPeriod(a,hsView.mode==='custom')}${hsUndoLink()}</div>${warn.length?`<div class="pbig-warn">${warn.join('')}</div>`:''}`};
}
function renderHsBars(){
  const {row,info}=hsParts();
  for(const pg of HS_PAGES){const sec=document.getElementById('page-'+pg);if(!sec)continue;const r=sec.querySelector('.fbar-period'),i=sec.querySelector('.fbar-per')||sec.querySelector('.fbar-info');if(r)r.innerHTML=row;if(i)i.innerHTML=info;}
  if(typeof fbarRefresh==='function')fbarRefresh();
}
if(typeof module!=='undefined')module.exports={hsDay,hsDays,hsMonthBack,hsFixPlan,hsFixApply,hsShowImported,hsFixYear,hsUndated};
