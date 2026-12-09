// Login: "marcelo" vira "marcelo@reidogado.com.br" (igual ao Caixa) e as mensagens de erro saem em português.
const fs=require('fs'),assert=require('assert'),s=fs.readFileSync(__dirname+'/index.html','utf8');
const f=n=>s.match(new RegExp('function '+n+'\\([^\\n]+'))[0];eval(f('emailDeUsuario'));
const fe=s.slice(s.indexOf('function firebaseErrorMessage('));eval(fe.slice(0,fe.indexOf('\n}')+2));
assert.equal(emailDeUsuario(' Marcelo '),'marcelo@reidogado.com.br');assert.equal(emailDeUsuario('caixa@reidogado.com.br'),'caixa@reidogado.com.br');assert.equal(emailDeUsuario(''),'');
assert.ok(/Usuário inválido/.test(firebaseErrorMessage({code:'auth/invalid-email',message:'Firebase: The email address is badly formatted. (auth/invalid-email).'})));
assert.ok(!/badly|Firebase:/.test(firebaseErrorMessage({code:'auth/internal-error',message:'Firebase: An internal error (auth/internal-error).'})));
console.log('login OK');
