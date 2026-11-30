// Testa as contas da Contagem (contagem.js): leitura do número digitado, diferença e totais.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({fmtMoney:v=>'R$ '+Number(v).toFixed(2),formatDate:d=>d,unitQty:(v,u)=>u==='un'?String(Math.round(v)):String(Math.round(v*1000)/1000).replace('.',','),app:{},num:v=>Number(v)||0,document:{},STORES:{'001':'Coronel','002':'Correas','003':'Bingen'},norm:x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),esc:String});
vm.runInContext(fs.readFileSync(__dirname+'/contagem.js','utf8'),ctx);
const parse=vm.runInContext('parseCountInput',ctx);
assert.equal(parse('12','un'),12);assert.equal(parse('3,6','un'),4,'unidade sempre inteira');assert.equal(parse('3,456','kg'),3.456);assert.equal(parse('1.234,5','kg'),1234.5);
assert.equal(parse('','kg'),null,'vazio = não contado');assert.equal(parse('abc','kg'),undefined,'texto inválido é recusado');
const c={items:{a:{name:'A',unit:'un',system:22,cost:28.5,counted:12},b:{name:'B',unit:'un',system:-2,cost:61.7,counted:4},c:{name:'C',unit:'kg',system:5,cost:40,counted:5.002},d:{name:'D',unit:'kg',system:3,cost:10,counted:null}}};
const st=vm.runInContext('countStats',ctx)(c);
assert.equal(st.total,4);assert.equal(st.counted,3);assert.equal(st.withDiff,2,'diferença de 2 g em kg não conta');
assert.equal(Math.round(st.out),285);assert.equal(Math.round(st.inn),370);
// v3.12: arquivo TXT para o inventário do Alterdata: código|quantidade com 3 casas sem vírgula, só os contados, CRLF
{const c={store:'002',date:'2026-11-30',items:{'000221':{name:'PATINHO PECA',family:'DIA A DIA',unit:'kg',system:10,counted:12.5},'056001':{name:'HEINEKEN',family:'BEBIDAS',unit:'un',system:5,counted:7},'7894900531008':{name:'AGUA',family:'BEBIDAS',unit:'un',system:1,counted:null},'000999':{name:'NAO CONTADO',family:'X',unit:'kg',system:3,counted:null}}};ctx.__c=c;
 const txt=vm.runInContext('countTxt(__c)',ctx);const ls=txt.split('\r\n').filter(Boolean).sort();assert.deepEqual(ls,['000221        0000012500','056001        0000007000']);assert.ok(ls.every(l=>l.length===24),'colunas fixas: código 1–13, quantidade 15–24');assert.equal(ls[0].slice(14,24),'0000012500');assert.equal(ls[0].slice(0,13).trim(),'000221');assert.ok(txt.includes('\r\n'),'fim de linha do Windows');
 c.items['7894900531008'].counted=3;assert.ok(vm.runInContext('countTxt(__c)',ctx).includes('7894900531008 0000003000'),'código de barras de 13 ocupa as colunas 1–13');
 assert.equal(vm.runInContext('countTxtName(__c)',ctx),'inventario_correas_2026-11-30.txt');}
// v3.13: contagem completa no WhatsApp (contado e diferença por produto, não contados no fim)
{const c={store:'001',date:'2026-11-30',responsible:'Ana',status:'closed',items:{'1':{name:'ALCATRA',family:'DIA A DIA',unit:'kg',system:10,counted:10,cost:30},'2':{name:'PATINHO',family:'DIA A DIA',unit:'kg',system:10,counted:9.5,cost:30},'3':{name:'HEINEKEN',family:'BEBIDAS',unit:'un',system:5,counted:7,cost:5},'4':{name:'FRALDINHA',family:'DIA A DIA',unit:'kg',system:3,counted:null}}};ctx.__w=c;
 const t=vm.runInContext('countWhatsText(__w)',ctx);
 assert.ok(t.includes('✅ ALCATRA — 10 kg'));assert.ok(t.includes('🔻 PATINHO — 9,5 kg (sistema 10 · −0,5)'));assert.ok(t.includes('🔺 HEINEKEN — 7 un (sistema 5 · +2)'));
 assert.ok(t.includes('⏳ Não contados (1): FRALDINHA'));assert.ok(t.includes('Contados: 3 de 4 · Com diferença: 2'));assert.ok(t.includes('*DIA A DIA*')&&t.includes('*BEBIDAS*'));}
console.log('Contagem OK: contagem completa no WhatsApp, arquivo TXT para o Alterdata, número digitado (vírgula, milhar, unidade inteira), diferença e totais de falta e sobra.');
