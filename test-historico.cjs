// Testa o histórico de vendas por período (historico.js) com dados FICTÍCIOS:
// nunca soma o mesmo dia duas vezes, substitui o mesmo período, avisa quando cruza, desfazer volta como estava.
const fs = require('fs'), vm = require('vm'), assert = require('node:assert/strict');
const store = {};
const ctx = vm.createContext({
  app: { salesBlocks: {}, period: {}, products: [] }, STORE_IDS: ['001', '002', '003'], num: v => Number(v) || 0,
  fbKey: c => 'p' + encodeURIComponent(String(c)).replace(/\./g, '%2E'), esc: String, formatDate: d => d, periodDays: () => 1,
  localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, renderAll() {}, saveState() {}, showToast() {}
});
vm.runInContext(fs.readFileSync(__dirname + '/historico.js', 'utf8'), ctx);
const run = c => vm.runInContext(c, ctx);
const prod = (v) => ({ codigo_produto: '000221', venda_periodo_001: v, venda_periodo_002: 0, venda_periodo_003: 0, compra_periodo_001: 0 });
const importar = (start, end, v, action = 'save') => { const per = { start, end, action, ...run(`hsPlan('${start}','${end}')`) }; ctx.__p = [prod(v)]; ctx.__per = per; return run('hsApply(__per,__p,{sourceFile:"x.xls"})'); };
const ord = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
const venda = () => run(`hsSales(${JSON.stringify(prod(0))},'001')`);

// 1. primeira importação: 7 dias
importar('2026-11-01', '2026-11-07', 70);
assert.equal(venda(), 70); assert.equal(run('hsPeriodDays()'), 7);
// 2. mesmo período de novo: substitui, não soma
importar('2026-11-01', '2026-11-07', 75);
assert.equal(venda(), 75, 'reimportar o mesmo período substitui');
assert.equal(Object.keys(ctx.app.salesBlocks).length, 1);
// 3. semana seguinte: soma só quando o período escolhido pega as duas
importar('2026-11-08', '2026-11-14', 140);
assert.equal(venda(), 140, '"Última importação" mostra só a semana nova');
run("hsSetView('all')"); assert.equal(venda(), 215, '"Tudo" soma as duas semanas sem repetir dia'); assert.equal(run('hsPeriodDays()'), 14);
// 4. dias soltos e depois a semana que engloba os dias: a semana substitui os dias
importar('2026-11-15', '2026-11-15', 20); importar('2026-11-16', '2026-11-16', 22);
let p = run("hsPlan('2026-11-15','2026-11-21')"); assert.equal(p.contained.length, 2); assert.equal(p.cross.length, 0);
importar('2026-11-15', '2026-11-21', 150); assert.equal(venda(), 215 + 150, 'a semana substituiu os dias 15 e 16');
assert.equal(Object.keys(ctx.app.salesBlocks).length, 3);
// 5. período que cruza: precisa de escolha; o texto sugere a data certa
const t = run("hsPlanText('2026-11-20','2026-11-27')"); assert.equal(t.ok, false); assert.ok(t.needChoice); assert.ok(t.html.includes('22/11'), 'sugere começar no dia seguinte à última importação');
// 6. período antigo (preencher histórico) não muda o estoque/preço atual
p = run("hsPlan('2026-10-25','2026-10-31')"); assert.equal(p.isLatest, false); assert.equal(p.conflicts.length, 0);
// 7. falta importar (buraco) aparece; período parcial é proporcional e marcado
run("hsSetView('custom','2026-11-04','2026-11-10')"); const a = run('hsAnalysis()');
assert.equal(Math.round(venda()), Math.round(75 * 4 / 7 + 140 * 3 / 7), 'blocos que entram em parte são proporcionais');
assert.equal(a.partial.length, 2);
delete ctx.app.salesBlocks['2026-11-08_2026-11-14']; run('hsTouch()'); run("hsSetView('all')");
assert.equal(run('hsAnalysis()').gaps.length, 1, 'o buraco de 08 a 14/11 aparece como falta importar');
// 8. substituir um bloco que cruza e depois desfazer: volta exatamente como estava
ctx.app.salesBlocks['2026-11-08_2026-11-14'] = { start: '2026-11-08', end: '2026-11-14', s: { p000221: [140, 0, 0] } }; run('hsTouch()');
const antes = ord(ctx.app.salesBlocks);
const before = importar('2026-11-20', '2026-11-27', 80, 'replace');
assert.ok(!ctx.app.salesBlocks['2026-11-15_2026-11-21'], 'o bloco que cruzava saiu (escolha da pessoa)');
assert.equal(run('hsTakePending()')['salesBlocks/2026-11-15_2026-11-21'], null, 'a gravação apaga só aquele bloco');
ctx.__b = before; run('hsRestore(__b)'); assert.equal(ord(ctx.app.salesBlocks), antes, 'desfazer devolve os blocos como estavam');
// 9. só atualizar estoque/preço (período dentro de um bloco maior) não mexe nas vendas
importar('2026-11-09', '2026-11-10', 999, 'snapshot'); assert.equal(ord(ctx.app.salesBlocks), antes);
// 10. caso real: base grande 01/06–29/11 e depois a semana 23/11–30/11 → encurta a base para 01/06–22/11 (proporcional)
for (const k of Object.keys(ctx.app.salesBlocks)) delete ctx.app.salesBlocks[k]; run('hsTouch()');
importar('2026-06-01', '2026-11-29', 1820);
p = run("hsPlan('2026-11-23','2026-11-30')"); assert.equal(p.trimmable.length, 1);
assert.ok(run("hsPlanText('2026-11-23','2026-11-29')").html.includes('Já marcado'));
const b10 = importar('2026-11-23', '2026-11-30', 80, 'trim');
assert.ok(ctx.app.salesBlocks['2026-06-01_2026-11-22'], 'base encurtada até o dia anterior');
assert.equal(ctx.app.salesBlocks['2026-06-01_2026-11-22'].s.p000221[0], 1750, '1820 × 175/182 dias');
assert.ok(!ctx.app.salesBlocks['2026-06-01_2026-11-29']);
run("hsSetView('all')"); assert.equal(Math.round(venda()), 1830, 'sem dia repetido: 1750 + 80'); assert.equal(run('hsAnalysis()').gaps.length, 0);
ctx.__b = b10; run('hsRestore(__b)'); assert.ok(ctx.app.salesBlocks['2026-06-01_2026-11-29'] && !ctx.app.salesBlocks['2026-06-01_2026-11-22'], 'desfazer volta a base inteira');
// 11. Sugestão (sugestao.js): tendência dos últimos 7 dias e itens só de produção
Object.assign(ctx, { saveState() {}, renderPurchase() {}, queueCentralSave() {}, norm: x => String(x).toLowerCase() });
vm.runInContext(fs.readFileSync(__dirname + '/sugestao.js', 'utf8'), ctx);
for (const k of Object.keys(ctx.app.salesBlocks)) delete ctx.app.salesBlocks[k]; run('hsTouch()');
importar('2026-11-01', '2026-11-07', 70); importar('2026-11-08', '2026-11-14', 70); importar('2026-11-15', '2026-11-21', 140);
run("hsSetView('all')"); ctx.app.settings = {};
const pd = run(`purchaseDaily(${JSON.stringify(prod(0))},'001',${venda()},hsPeriodDays())`);
assert.equal(Math.round(pd.daily * 100) / 100, Math.round((280 / 21 + 20) / 2 * 100) / 100, 'metade média do período, metade últimos 7 dias');
assert.equal(Math.round(pd.trend * 100), 50, 'últimos 7 dias 50% acima da média');
ctx.app.settings.trend = false; assert.equal(run(`purchaseDaily(${JSON.stringify(prod(0))},'001',280,21)`).daily, 280 / 21, 'tendência desligada = média do período');
ctx.app.settings = {}; ctx.app.products = [{ codigo_produto: '001604', produto: 'BLEND BURGER DO REI HAMBURGUERIA' }, { codigo_produto: '1', produto: 'PICANHA' }];
assert.deepEqual([...run('noBuySet()')], ['001604'], 'Blend burger fica fora da sugestão por padrão');
run("noBuyToggle('001604',false)"); assert.equal(run('noBuySet()').size, 0, 'pode voltar para a sugestão');
// 12. conferência planilha × extrato: período certo confere; período errado (planilha com o dobro) avisa
Object.assign(ctx, { STORES: { '001': 'Coronel', '002': 'Correas', '003': 'Bingen' }, fmtPct: x => Math.round(x * 100) + '%', fmtQty: String });
ctx.app.operations = []; for (let d = 1; d <= 14; d++) ctx.app.operations.push({ store: '001', productCode: '000221', date: '2026-11-' + String(d).padStart(2, '0'), category: 'sale', quantity: -10 });
ctx.__m = new Map([['p000221', [70, 0, 0]]]);
assert.equal(run("hsCheckExtrato(__m,'2026-11-08','2026-11-14')").status, 'ok', '70 kg na planilha = 7 dias × 10 kg no extrato');
ctx.__m = new Map([['p000221', [140, 0, 0]]]);
const chk = run("hsCheckExtrato(__m,'2026-11-08','2026-11-14')"); assert.equal(chk.status, 'diverge'); assert.equal(Math.round(chk.r * 100), 100);
assert.ok(run("hsCheckHtml(hsCheckExtrato(__m,'2026-11-08','2026-11-14'),'2026-11-08','2026-11-14')").includes('Confira se o período'));
assert.equal(run("hsCheckExtrato(__m,'2026-11-10','2026-11-20')").status, 'fora', 'extrato não cobre o período: não confere');
// v3.26: relatório mensal sugere 1 mês; corrigir o período da última importação (caso 06/12–06/12 que era 06/11–06/12)
assert.equal(run("hsMonthBack('2026-12-06')"), '2026-11-06'); assert.equal(run("hsMonthBack('2026-03-31')"), '2026-02-28');
ctx.app.salesBlocks = { '2026-10-20_2026-11-10': { start: '2026-10-20', end: '2026-11-10', s: { p1: [22, 0, 0] } }, '2026-11-20_2026-11-26': { start: '2026-11-20', end: '2026-11-26', s: { p1: [7, 0, 0] } }, '2026-12-06_2026-12-06': { start: '2026-12-06', end: '2026-12-06', s: { p1: [300, 0, 0] } } };
ctx.app.period = { start: '2026-12-06', end: '2026-12-06' }; run('hsTouch()');
const w = run("hsFixApply('2026-12-06_2026-12-06','2026-11-06','2026-12-06')");
assert.equal(JSON.stringify(Object.keys(ctx.app.salesBlocks).sort()), JSON.stringify(['2026-10-20_2026-11-05', '2026-11-06_2026-12-06']));
assert.equal(w['salesBlocks/2026-12-06_2026-12-06'], null); assert.equal(w['salesBlocks/2026-11-20_2026-11-26'], null);
assert.equal(ctx.app.salesBlocks['2026-10-20_2026-11-05'].s.p1[0], 17, 'encurta o mês anterior na proporção');
assert.equal(ctx.app.salesBlocks['2026-11-06_2026-12-06'].s.p1[0], 300, 'vendas não mudam, só as datas');
assert.equal(JSON.stringify(w['core/period']), JSON.stringify({ start: '2026-11-06', end: '2026-12-06' })); assert.ok(!Object.keys(w).some(k => k === '' || k === '/'), 'nunca grava a raiz');
run("hsSetView('custom','2026-11-06','2026-12-06')"); assert.equal(run('hsAnalysis().covered'), 31); assert.equal(run('hsAnalysis().gaps.length'), 0);
// v3.33: importar o Natal do ano passado (período antigo) → a tela passa a mostrar esse período (reclamação de 16/12/2026)
{ const vendaAtual = run("hsSetView('last'); hsRange().end");
  const per = { start: '2025-12-22', end: '2025-12-28', action: 'save', ...run("hsPlan('2025-12-22','2025-12-28')") };
  assert.equal(per.isLatest, false, 'Natal do ano passado é período antigo');
  ctx.__p = [prod(300)]; ctx.__per = per; run('hsApply(__per,__p,{sourceFile:"natal.xls"})'); run('hsShowImported(__per)');
  assert.deepEqual(JSON.parse(JSON.stringify(run('hsRange()'))), { start: '2025-12-22', end: '2025-12-28' }, 'a tela mostra 22/12 a 28/12 depois de importar');
  assert.equal(venda(), 300, 'as vendas mostradas são as do relatório de Natal');
  const now = { start: hsDayPlus(vendaAtual, 1), end: hsDayPlus(vendaAtual, 7) };
  function hsDayPlus(d, n) { return run(`hsDay('${d}',${n})`); }
  const per2 = { ...now, action: 'save', ...run(`hsPlan('${now.start}','${now.end}')`) }; ctx.__per = per2; ctx.__p = [prod(50)];
  run('hsApply(__per,__p,{sourceFile:"semana.xls"})'); run('hsShowImported(__per)');
  assert.equal(run('hsView.mode'), 'last', 'importar a semana mais nova volta para "Última importação"'); assert.equal(venda(), 50); }
// v3.34: Ano Novo (28/12–03/01) cruza o Natal (22/12–28/12) no dia 28 → "encurtar" já vem marcado e o Natal não some
{ const h = run("hsPlanText('2025-12-28','2026-01-03')").html;
  assert.ok(/value="trim" checked/.test(h), 'encurtar já vem marcado quando cruza');
  const per = { start: '2025-12-28', end: '2026-01-03', action: 'trim', ...run("hsPlan('2025-12-28','2026-01-03')") };
  ctx.__p = [prod(500)]; ctx.__per = per; run('hsApply(__per,__p,{sourceFile:"ano novo.xls"})');
  const ids = Object.keys(ctx.app.salesBlocks);
  assert.ok(ids.includes('2025-12-22_2025-12-27'), 'Natal fica de 22/12 a 27/12'); assert.ok(ids.includes('2025-12-28_2026-01-03'));
  assert.ok(!ids.includes('2025-12-22_2025-12-28'));
  run("hsSetView('custom','2025-12-28','2026-01-03')"); assert.equal(venda(), 500, 'o período do Ano Novo mostra só o relatório do Ano Novo'); }
// v3.36: datas livres — 28/12 a 03/01 digitado com o mesmo ano vira 28/12 do ano anterior; sem datas é permitido
assert.equal(run("hsFixYear('2026-12-28','2026-01-03')"), '2025-12-28');
assert.equal(run("hsFixYear('2026-12-21','2026-12-28')"), '2026-12-21', 'segunda a segunda não muda');
assert.equal(run("hsFixYear('2026-06-01','2026-01-03')"), '2026-06-01', 'erro grande não é "consertado"');
// v3.37: importação sem data — vale na hora como "Última importação", 7 dias, e a tela volta para ela mesmo se estava em outras datas
{ run("hsSetView('custom','2025-12-28','2026-01-06')"); const per = run('hsUndated()');
  assert.ok(per.semData && per.isLatest); assert.equal(run(`hsDays('${per.start}','${per.end}')`), 7);
  ctx.__p = [prod(777)]; ctx.__per = per; run('hsApply(__per,__p,{sourceFile:"semana.xls"})'); run("hsSetView('last')");
  assert.equal(venda(), 777, 'as vendas da planilha aparecem na hora'); assert.equal(run('hsPeriodDays()'), 7);
  assert.ok(run('hsLatest().semData')); }
console.log('Histórico OK: confere planilha × extrato, tendência de 7 dias e itens só de produção na sugestão, encurta a base quando a semana nova cruza, substitui o mesmo período, a semana engloba os dias, nunca soma dia repetido, avisa quando cruza, buraco e parcial aparecem, desfazer volta igual.');
