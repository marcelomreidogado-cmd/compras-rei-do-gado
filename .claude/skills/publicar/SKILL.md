---
name: publicar
description: Publica uma alteração do Compras Gerenciais no GitHub Pages — sobe a versão, roda todos os testes, abre o PR, espera o "validar" e faz o merge. Use sempre que uma mudança no sistema estiver pronta ("pode subir", "publica", "manda pro ar").
---

# Publicar o Compras Gerenciais

Decisão do Marcelo (23/11/2026): **alteração que passa nos testes é publicada direto**, sem pedir confirmação de novo. Se algum teste falhar, não publique: corrija ou explique o que falhou.

## Passos (nesta ordem)

1. **Branch:** se estiver na `main`, crie uma branch com nome curto em português (`git checkout -b v3.3-nome-da-mudanca`). Nunca commite direto na `main`.
2. **Versão:** `git fetch -q origin main && node ferramentas/versao.cjs` — sobe o último número (3.2.4 → 3.2.5) e o `?v=` só dos `.js` que mudaram. Mudança grande: `node ferramentas/versao.cjs 3.3.0`. Nunca editar `VERSION`, meta, rodapé ou `?v=` à mão.
3. **Testes** (todos precisam passar):
   ```bash
   for t in test-*.cjs; do [ "$t" = test-visual.cjs ] || node "$t" || exit 1; done
   CHROMIUM_PATH=$(ls -d /opt/pw-browsers/chromium-*/chrome-linux*/chrome | head -1) node test-visual.cjs
   ```
   No ambiente de nuvem o Playwright pode precisar de `NODE_PATH` apontando para a instalação global. `FOTOS=<pasta>` salva fotos para mostrar antes e depois.
4. **Commit** em português, explicando o que muda para quem usa o sistema, com as linhas de atribuição pedidas pela sessão. Não commitar dados reais (o gancho `bloquear-dados-reais` recusa PDF, planilha, CSV e backup).
5. **PR:** `git push -u origin <branch>` e abrir o PR (`gh api repos/marcelomreidogado-cmd/compras-rei-do-gado/pulls -f title=... -f head=<branch> -f base=main -F body=@arquivo`).
6. **Esperar o "validar"** (até ~6 min):
   ```bash
   gh api repos/marcelomreidogado-cmd/compras-rei-do-gado/commits/<branch>/check-runs --jq '[.check_runs[]|select(.name=="validar")|.status+":"+(.conclusion//"")]|join(",")'
   ```
   Só siga com `completed:success`. Se falhar, abra o log do workflow, corrija, suba de novo.
7. **Merge:** `gh api -X PUT repos/marcelomreidogado-cmd/compras-rei-do-gado/pulls/<n>/merge -f merge_method=merge`.
8. **Conferir no ar** depois de ~1–2 min: a meta `rdg-version` da página deve trazer a nova versão (o rodapé fica escondido). A página fica guardada em cache por alguns minutos; se ainda mostrar a anterior, diga isso e peça ao Marcelo para recarregar com Cmd + Shift + R.

## Resposta ao Marcelo
Curta, em português: o que mudou para ele, a versão publicada, o que foi testado (abas e larguras) e o que não deu para testar (ex.: Firebase real). Uma foto do antes/depois quando a mudança for visual.
