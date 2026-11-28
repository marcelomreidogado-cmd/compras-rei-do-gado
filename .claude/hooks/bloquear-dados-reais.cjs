#!/usr/bin/env node
/* Gancho PreToolUse (Bash): impede commit de dados reais no repositório público.
   Bloqueia `git add`/`git commit` quando há extrato, planilha, CSV ou backup da base envolvidos. */
const { execSync } = require('child_process');
let entrada = '';
process.stdin.on('data', d => (entrada += d)).on('end', () => {
  let cmd = '';
  try { cmd = JSON.parse(entrada).tool_input?.command || ''; } catch { process.exit(0); }
  if (!/\bgit\b[^;&|]*\b(add|commit)\b/.test(cmd)) process.exit(0);
  const PROIBIDO = /\.(pdf|xlsx?|xlsm|csv|ods)$|(^|\/)backup-[^/]*\.json$|(^|\/)\.env/i;
  const nomes = cmd.split(/\s+/).filter(t => PROIBIDO.test(t.replace(/^["']|["']$/g, '')));
  let staged = [];
  try { staged = execSync('git diff --cached --name-only', { cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(), stdio: ['ignore', 'pipe', 'ignore'] }).toString().split('\n').filter(f => PROIBIDO.test(f)); } catch {}
  const achados = [...new Set([...nomes, ...staged])];
  if (!achados.length) process.exit(0);
  process.stderr.write(`Bloqueado: o repositório é público e não pode receber dados reais (extrato, planilha, CSV, backup ou .env):\n  ${achados.join('\n  ')}\nTire esses arquivos com \`git restore --staged <arquivo>\` e use só dados fictícios nos testes.\n`);
  process.exit(2);
});
