---
name: conferir-base
description: Confere, só lendo, a base central do Compras Gerenciais no Firebase (motoboy-ddefa) — versão da base, extratos importados por loja e se fecharam com o resumo do PDF, última planilha, produtos ocultos, contagens abertas. Use depois de publicar, de importar extrato/planilha, ou quando o Marcelo perguntar "subiu certo?", "gravou?", "a base está ok?".
---

# Conferir a base central (somente leitura)

**Nunca grave nada aqui.** Esta skill só lê. Para gravar, o caminho é o próprio sistema.

Ferramenta: `realtimedatabase_get_data` do Firebase (no Mac do Marcelo, via remote-devices), sempre com
`databaseUrl: https://motoboy-ddefa-default-rtdb.firebaseio.com` — o projeto padrão do Firebase dele é outro (fini-lancamentos).

**Leia só caminhos pequenos** (a base inteira tem vários MB e enche a conversa). Faça as leituras em paralelo:

| Caminho | O que mostra |
|---|---|
| `/compras_gerencial_v3/migratedFrom` | quando e por quem a base v3 foi criada (a v2 é o backup) |
| `/compras_gerencial_v3/core/meta` | última planilha: arquivo, data, quem importou, nº de produtos |
| `/compras_gerencial_v3/core/syncUpdatedAt` e `/core/syncUpdatedBy` | última alteração de produtos/famílias/parâmetros |
| `/compras_gerencial_v3/operationsMeta` | extratos por loja: período, linhas, `checkOk` (fechou com o resumo do PDF) |
| `/compras_gerencial_v3/hiddenProducts` | produtos ocultos |
| `/compras_gerencial_v3/unitCatalog` | unidades definidas à mão (kg/un) |
| `/compras_gerencial_v3/countLists` | listas de contagem salvas |

Para contagens, **não** leia `/counts` inteiro se houver muitas: leia `/compras_gerencial_v3/counts` só se o Marcelo pedir, ou uma contagem específica `/counts/<id>`.

Nunca leia `/compras_gerencial_v3/operations` (MB de movimentações) nem `/compras_gerencial_v2/state` inteiro.

## Resposta
Em português, curta, em lista: base criada em…, última planilha…, extratos por loja (✓ conferido / ⚠ não fechou), ocultos, algo estranho (ex.: loja sem extrato no mês, `checkOk:false`, planilha com mais de 7 dias). Datas no horário de Brasília.
