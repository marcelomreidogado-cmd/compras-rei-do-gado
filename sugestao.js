/* Sugestão de compras v3.9 (29/11/2026).
   • Itens só de produção (ex.: BLEND BURGER DO REI): ficam fora da sugestão — servem só para conferir o que foi produzido.
     Lista em app.settings.noBuy (códigos); escolhida nos Parâmetros da aba.
   • Tendência: quando o período analisado tem mais de 7 dias e os últimos 7 estão importados, a venda diária usada
     é metade a média do período e metade a média dos últimos 7 dias (reage a venda subindo ou caindo).
     Desliga em Parâmetros (app.settings.trend=false). */
const NOBUY_DEFAULT=/BLEND BURGER DO REI/;
function noBuySet(){if(!Array.isArray(app.settings.noBuy))app.settings.noBuy=(app.products||[]).filter(p=>NOBUY_DEFAULT.test(p.produto||'')).map(p=>String(p.codigo_produto));return new Set(app.settings.noBuy.map(String));}
function noBuyToggle(code,on){const s=noBuySet();code=String(code);if(on)s.add(code);else s.delete(code);app.settings.noBuy=[...s];saveState();renderPurchase();queueCentralSave('purchase_settings');}
function noBuyAdd(input){const v=norm(input.value);if(!v)return;const p=app.products.find(x=>norm(x.produto)===v||String(x.codigo_produto)===input.value.trim())||app.products.find(x=>norm(x.produto).includes(v));input.value='';if(!p)return showToast('Produto não encontrado','Digite o nome ou o código como está na planilha.','error');noBuyToggle(p.codigo_produto,true);}
function renderNoBuy(){
  const box=document.getElementById('noBuyBox');if(!box)return;const s=noBuySet(),list=app.products.filter(p=>s.has(String(p.codigo_produto)));
  box.innerHTML=`<span class="field-label">Só produção (fora da sugestão)</span><div class="family-chips">${list.map(p=>`<button type="button" class="family-chip on" title="Voltar para a sugestão" onclick="noBuyToggle('${esc(String(p.codigo_produto))}',false)">${esc(p.produto)} <span aria-hidden="true">×</span></button>`).join('')||'<span class="op3-muted">nenhum</span>'}</div>
  <input class="nb-input" list="noBuyList" placeholder="Adicionar produto…" onchange="noBuyAdd(this)" aria-label="Adicionar produto só de produção"><datalist id="noBuyList">${app.products.filter(p=>!s.has(String(p.codigo_produto))).map(p=>`<option value="${esc(p.produto)}">`).join('')}</datalist>
  <label class="nb-trend"><input type="checkbox" ${app.settings.trend!==false?'checked':''} onchange="app.settings.trend=this.checked;saveState();renderPurchase();queueCentralSave('purchase_settings')"> Considerar a tendência dos últimos 7 dias</label>`;
}
/* venda diária usada na compra (com tendência quando possível) */
function purchaseDaily(product,store,sales,days){
  const base=sales/days;if(app.settings.trend===false||typeof hsLast7!=='function')return{daily:base,trend:null};
  const l7=hsLast7();if(!l7)return{daily:base,trend:null};const d7=hsVal(l7,product,store)/7;
  if(base<=0&&d7<=0)return{daily:0,trend:null};const ch=base>0?d7/base-1:1;
  return{daily:(base+d7)/2,trend:Math.abs(ch)>=.2?ch:null};
}
