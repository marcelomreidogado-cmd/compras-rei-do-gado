// Testa as contas da Contagem (contagem.js): leitura do número digitado, diferença e totais.
const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
const ctx=vm.createContext({app:{},num:v=>Number(v)||0,document:{},STORES:{'001':'Coronel','002':'Correas','003':'Bingen'},norm:x=>String(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),esc:String});
vm.runInContext(fs.readFileSync(__dirname+'/contagem.js','utf8'),ctx);
const parse=vm.runInContext('parseCountInput',ctx);
assert.equal(parse('12','un'),12);assert.equal(parse('3,6','un'),4,'unidade sempre inteira');assert.equal(parse('3,456','kg'),3.456);assert.equal(parse('1.234,5','kg'),1234.5);
assert.equal(parse('','kg'),null,'vazio = não contado');assert.equal(parse('abc','kg'),undefined,'texto inválido é recusado');
const c={items:{a:{name:'A',unit:'un',system:22,cost:28.5,counted:12},b:{name:'B',unit:'un',system:-2,cost:61.7,counted:4},c:{name:'C',unit:'kg',system:5,cost:40,counted:5.002},d:{name:'D',unit:'kg',system:3,cost:10,counted:null}}};
const st=vm.runInContext('countStats',ctx)(c);
assert.equal(st.total,4);assert.equal(st.counted,3);assert.equal(st.withDiff,2,'diferença de 2 g em kg não conta');
assert.equal(Math.round(st.out),285);assert.equal(Math.round(st.inn),370);
// v3.12: arquivo TXT para o inventário do Alterdata: código|quantidade com 3 casas sem vírgula, só os contados, CRLF
{const c={store:'002',date:'2026-11-30',items:{'000221':{name:'PATINHO PECA',family:'DIA A DIA',unit:'kg',system:10,counted:12.5},'056001':{name:'HEINEKEN',family:'BEBIDAS',unit:'un',system:5,counted:7},'000999':{name:'NAO CONTADO',family:'X',unit:'kg',system:3,counted:null}}};ctx.__c=c;
 const txt=vm.runInContext('countTxt(__c)',ctx);assert.equal(txt.replace(/\r\n/g,'\n').trim().split('\n').sort().join(';'),'000221|12500;056001|7000');assert.ok(txt.includes('\r\n'),'fim de linha do Windows');
 assert.equal(vm.runInContext('countTxtName(__c)',ctx),'inventario_correas_2026-11-30.txt');}
console.log('Contagem OK: arquivo TXT para o Alterdata, número digitado (vírgula, milhar, unidade inteira), diferença e totais de falta e sobra.');
