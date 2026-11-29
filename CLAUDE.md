# Compras Gerenciais Rei do Gado — guia do projeto

Painel gerencial de compras do açougue Rei do Gado: visão geral, produtos, famílias, preços, bebidas, molhos e sugestão de compra, a partir de planilhas importadas.

## Arquitetura
- `index.html` é o app inteiro (~90 KB, sem build). Versão em `VERSION` (formato `"2.16.0-2026-11-17"`; também na meta `rdg-version` e no texto "Versão" das telas) — atualizar ao mudar comportamento.
- Telas (`data-page`): `overview`, `purchase`, `products` (Estoque por loja), `prices`, `extras` (Complementos), `count` (Contagem), `operations`, `families`.
- **v3.2 Contagem** (`contagem.js`): `counts/<id>` = {date, store, responsible, title, status open/closed, baseImportedAt, items/<código> {name,family,unit,system,cost,counted,at,by}} e `countLists/<id>` (listas salvas). O "sistema" é o estoque da planilha no momento em que a contagem é criada (fica congelado). Cada número digitado grava só `counts/<id>/items/<código>`. Atalho "Contar estas famílias" em Complementos.
- **v3.1:** Produtos mostra só as linhas da loja; bebidas, molhos e outras famílias de apoio ficam em Complementos. Quais famílias vão para Complementos fica em `app.settings.sideFamilies` (padrão BEBIDAS e MOLHOS COM SAIDA), escolhido na própria aba. `estoque.js` faz as duas abas e a unidade de cada produto (`productMeasureUnit`: `unitCatalog` → `unidade` → nome → família). Itens por unidade são sempre inteiros (`normalizeUnitQuantities` na importação e ao carregar; movimentações arredondadas em `expandOperations`).
- Operações separa as perdas por tipo (Limpeza, Sangue/líquido, Estragado/vencido, Perda na loja); nunca somar tipos numa coluna só sem mostrar o detalhe. **Desde nov/2026 a Alterdata usa operações únicas para todos os produtos** — 000151 LIMPEZA, 000152 LIQUIDO, 000153 PERDA (o produto diz o que foi limpo) — e as antigas por tipo (000108 dia a dia, 000109 churrasco, 000110 coração, 000058 hambúrguer…) continuam nos meses anteriores; as duas somam no mesmo tipo. Operação nova desconhecida cai no tipo pelo nome (`opKindOf`). Produção do burger: 000156/000158/000159; subproduto: 000150/000160. `test-operacoes.cjs` cobre isso.
- v3.4 (29/11/2026): rankings de Operações com barras. Perda: barra empilhada por tipo (cores `OP_KIND_COLORS`: Limpeza #eda100, Sangue/líquido #e34948, Estragado/vencido #6250d6, Perda na loja #eb6834 — validadas; não usar as cores das lojas), tendência dos últimos 6 meses (`opTrend`), % acumulado (Pareto). Inventário: barra divergente falta (#e34948) × sobra (#6250d6), saldo nessas cores (sobra não é "bom": não usar verde), quadradinhos ▲/▼ por mês (recorrência), ordenação por volume/recorrência/falta/sobra e aviso "⚠ compensa perda" quando há perda e sobra no mesmo mês.
- v3.5 (29/11/2026): **meta de perda por loja** (% das vendas) em `app.settings.lossTargets` (padrão 2,5%), digitada na coluna "Meta" do card "Resumo por loja e metas de perda" (logo abaixo do gráfico). A meta do conjunto é a média ponderada pelas vendas. Acima da meta: ▲ vermelho no % perda, no % do gráfico, no indicador "Todas as perdas" e um ponto de atenção 🎯.
- v3.6 (29/11/2026): **precificação** em `precificacao.js` (carregado antes de `prices.js`): painel executivo na aba Produtos e preços (margem bruta, ganho possível, ponte do lucro, quem puxa a margem, margem por família) e plano de ação por prioridade (P1 urgente: abaixo do custo ou margem < 10%; P2 alta: abaixo da meta e ganho ≥ R$ 150/mês; P3 média; P4 custo acima da loja mais barata). Ponte aditiva por produto×loja: abaixo do custo q×(c−p); meta q×(c/(1−meta)−max(p,c)); custo q×(c−cMin). Margem < −100% = cadastro suspeito, fica fora. Ganho supõe o mesmo volume.
- v3.6 padrão de cabeçalho: título sem emoji, filtros num cartão só (`.picker-grid` com rótulo à esquerda, chips de 32 px, ativo = contorno escuro), igual às Operações. A faixa "Base / última importação / Período analisado" (`.sourcebar`) só aparece em Visão geral, Sugestão de compras, Produtos e Complementos (as abas que usam esse período).
- v3.7 (29/11/2026): sub-abas em Produtos e preços (`pxView.tab`: exec · real · sim), tudo em `precificacao.js`. **Margem real**: perda do extrato vira custo — custo real = custo × (1 + perda% + falta%), com perda% = kg perdidos ÷ kg que saíram com uso (venda + produção + transferência 000135; só a venda inflava peças como Alcatra/Patinho/Frango peito, que viram outros cortes); sobra no inventário não reduz o custo. Período = o da planilha se o extrato cobrir ≥ 14 dias dele; senão os últimos 90 dias do extrato. **Simulador**: kg para o mesmo lucro = lucro de hoje ÷ (preço novo − custo); "manter o preço" = kg para lucrar o mesmo que no preço sugerido; compara com o melhor mês de venda do extrato. Margem % não muda com volume.
- v3.3: as movimentações (~3 MB para 6 meses) só são baixadas quando alguém abre Operações ou o detalhe de um produto (`ensureOperations` em store.js). O "Resumo por operação" do PDF pode continuar na página seguinte: o leitor segue até o fim do PDF.
- SheetJS 0.18.5 (cdnjs) para ler as planilhas; Firebase compat 10.12.5 (auth + **Realtime Database**).
- Firebase projeto `motoboy-ddefa` (o mesmo do Caixa Rei do Gado e do RH). Login com Firebase Auth (e-mail/senha).
- **v3 (23/11/2026): base em partes** em `compras_gerencial_v3` (`CENTRAL_PATH`), camada em `store.js`: `core` (produtos, famílias, período, parâmetros), `hiddenProducts/<p+código>`, `productFollowups`, `unitCatalog`, `previousImport`, `operations/<loja>/<AAAA-MM>` (linhas compactas `[dia,código,operação,qtd,preço,valor,doc,calculada]`), `operationProducts`, `operationNames`, `operationsMeta/imports/<id>`. **Nunca** gravar a base inteira nem usar `transaction` na raiz (causava "maxretry"). Cada ação grava só o seu caminho.
- `compras_gerencial_v2/state` é a base antiga, **somente leitura** (backup). A v3 é criada a partir dela na primeira abertura (`migrateLegacy`). Botão "⬇ Backup da base" baixa a v3 em JSON.
- A cópia local (`localStorage` `rdg_compras_gerencial_v3`) não guarda movimentações nem `previousImport`.

## Publicação
- Arquivo estático; publicado pelo GitHub Pages a partir da `main` (confirmar nas configurações do repositório se mudar).
- **Decisão do Marcelo (23/11/2026): toda alteração que passar nos testes (`test-*.cjs` + `test-visual.cjs` e o workflow "validar" do PR) já deve ser publicada** — abrir o PR, esperar o "validar" passar e fazer o merge na `main`, sem pedir confirmação de novo.

## Automações do projeto (28/11/2026)
- **Versão:** nunca editar `VERSION`, meta, rodapé ou `?v=` à mão. `node ferramentas/versao.cjs` sobe o último número e o `?v=` dos `.js` que mudaram em relação à `main` (`3.3.0` para escolher a versão; `--todos` para todos os scripts). `test-versao.cjs` falha se os lugares divergirem ou se um `.js` mudou sem trocar o `?v=` (roda no CI e no gancho `Stop`).
- **Gravação:** `test-gravacao.cjs` falha se algum código gravar/apagar a raiz da base, usar `transaction` copiando o estado inteiro ou escrever na `compras_gerencial_v2`. Para revisão mais completa, o agente `revisor-gravacao`.
- **Dados reais:** `.gitignore` e o gancho `.claude/hooks/bloquear-dados-reais.cjs` (PreToolUse em `git add/commit`) recusam PDF, planilha, CSV, backup e `.env`.
- **Skills:** `/publicar` (versão → testes → PR → "validar" → merge → conferir no ar) e `/conferir-base` (lê só caminhos pequenos do Firebase, nunca grava).
- `.firebaserc` aponta para `motoboy-ddefa`. Ganchos da Impeccable (design) continuam em `.claude/settings.json`.

## Fluxo de trabalho
- Editar → `node --check` no script extraído → testar com um `CENTRAL_PATH` de teste, nunca no estado real → commit em português.
- Mudança de estrutura do estado: migrar de forma compatível, sem apagar o que já foi importado; backup antes.
- Usuário (Marcelo) trabalha em português do Brasil, no Mac, e prefere soluções simples, sem terminal.

## Módulos e visual (17/11/2026)
- Além do `index.html`: `store.js` (gravação/sincronização), `estoque.js` (Produtos e Complementos, unidades), `contagem.js` (Contagem), `extrato.js` (leitor do PDF do extrato, também roda no Node), `operacoes.js` (aba Operações), `prices.js` (Produtos e preços), `product-notes.js` (marcação "comprado nesta semana" e observações). Cada um carregado com `?v=` — ao mudar o arquivo, rodar `node ferramentas/versao.cjs` (não editar à mão). Testes: `node test-versao.cjs`, `node test-gravacao.cjs`, `node test-extrato.cjs`, `node test-estoque.cjs`, `node test-contagem.cjs`, `node test-prices.cjs`, `node test-product-notes.cjs`, `node test-visual.cjs`.
- Extrato: um PDF pode ter as 3 lojas; a loja é lida em cada página. A importação confere a soma das quantidades com o "Resumo por operação" do próprio PDF e substitui só as datas lidas de cada loja. Cores das lojas: Coronel #2563eb, Correas #c026d3, Bingen #0d9488 — ver "Regras que não podem ser desfeitas". Decisão do Marcelo (25/11/2026): manter a magenta da Correas mesmo sem ser segura para daltônicos (protanopia confunde Coronel e Correas), porque ninguém da equipe é daltônico; não voltar ao laranja, que é cor de alerta.
- Não commitar extratos reais nem dados reais (repositório público): testes só com dados fictícios.
- Visual: classes no fim do `<style>` (`.pn-*` marcação compacta em uma linha; `.pk-row/.pk-chip` filtros de preço). Evitar estilos inline grandes dentro das tabelas — cada produto deve caber em ~2 linhas.

## Padrão visual (obrigatório em toda mudança)
Polimento visual feito em 15/11/2026. Para não regredir (o Compras piorou em 16–17/11 por isso):
- **Não colocar estilo solto (`style="..."`) em linhas de tabela, listas ou cartões.** Criar ou reutilizar classes no bloco de CSS do projeto (indicado abaixo). Estilo inline só para valores dinâmicos (cor de loja, largura de barra).
- **Tabelas compactas:** cada linha de produto/cliente/lançamento cabe em ~2 linhas de texto. Controles extras (marcações, botões) ficam pequenos e na mesma linha; detalhes vão para um modal ou para a dica (`title`).
- **Nada passa da largura da tela**, exceto tabelas largas dentro de um contêiner que desliza (com a coluna de nome fixa à esquerda no celular).
- **Celular e tablet:** conferir em 390 px (celular), 820 px (tablet em pé), 1024 px (tablet deitado) e 1440 px (computador). O Marcelo usa o sistema no tablet — nunca esconder a coluna do nome do produto nem quebrar o layout nessas larguras. No celular: navegação numa faixa/barra única, filtros e chips em faixa que desliza, indicadores em 2 colunas, textos sem cortar no meio da palavra.
- **Números** com algarismos alinhados (`font-variant-numeric: tabular-nums`), sem fonte monoespaçada; valores com sinal não quebram linha.
- Reaproveitar as cores, raios, botões e chips que o sistema já usa — não criar um estilo novo para cada tela.

### Regras que não podem ser desfeitas (o teste visual falha se forem quebradas)
Já foram desfeitas por engano mais de uma vez (cores das lojas em 18/11 → 24/11; nome do produto no tablet em 24/11). Antes de mudar cor ou tabela, ler isto:
1. **Cores das lojas (`STORE_COLORS`) nunca em vermelho, laranja, amarelo ou verde** — essas cores são dos alertas (ruptura, estoque negativo, cobertura baixa, ok). Hoje: Coronel azul `#2563eb`, Correas magenta `#c026d3`, Bingen verde-azulado `#0d9488`. Ao trocar, atualizar junto `.store-cN`, `.family-store.cN .sdot` e as faixas `.st-gN`.
2. **Tabelas por loja (Produtos, Complementos) — desenho da v3.2.3 (25/11/2026, pedido do Marcelo):** corpo neutro e igual para Estoque e Vendas da mesma loja (o teste confere que os fundos são iguais); a cor da loja aparece só na faixa no topo do cabeçalho (`th.st-gh`, `--store`). Estoque e Vendas sempre com 2 linhas (estoque + dias de cobertura; vendas + média/dia) para os números ficarem na mesma altura. Situação do estoque = barra de 3 px à esquerda + cor do número (vermelho ruptura/negativo, laranja cobertura baixa, roxo excesso), sem pintar o fundo. Vendas em texto escuro, não na cor da loja.
3. **A coluna do nome do produto aparece em todas as larguras**, inclusive tablet (820 e 1024 px).
4. Linhas de tabela até 110 px; nada passa da largura da tela.

### v2.17 (18/11/2026): ajustes do critique/audit Impeccable
- Sugestão de compras: no celular vira cartões (`.pc-card`) com "Comprar X kg/un" e marcação "Comprado"; parâmetros recolhidos em `<details class="pc-params">`; botão "Enviar no WhatsApp". Itens vendidos por unidade (`unidade`=un) sempre arredondam para cima.
- Importação: prévia + confirmação (`#importModal`); a base anterior fica em `app.previousImport` e volta com "Desfazer última importação".
- Cores das lojas não usam vermelho/laranja/amarelo/verde (reservados a alerta) — ver "Regras que não podem ser desfeitas". Seleção de loja fica salva por aparelho (`rdg_compras_prefs`).
- Acessibilidade: texto mínimo **12 px** (auditoria Impeccable + axe de 25/11/2026: 0 violações WCAG AA), cinza de texto `#667085` (não usar `#98a2b3` em texto), itens com `onclick` ganham foco e Enter automaticamente (exceto `tr` e `article`: linha clicável usa botão no nome + clique delegado, para não ter controle dentro de controle). Texto na cor da loja/família usa `color-mix(... 62–72%, #101828)` para ter contraste.

### Conferência antes de publicar
0. **Rodar `node test-visual.cjs` e só publicar se der "Visual OK".** Abre todas as abas (lidas do menu) com dados fictícios em 390, 820, 1024 e 1440 px; falha se a página estoura a largura, se uma linha de tabela passa de 110 px, se dá erro de script, se o nome do produto some, se Estoque e Vendas da mesma loja ficam com fundos diferentes ou se uma cor de loja cai nas cores de alerta. Ao criar aba nova, ela entra sozinha no teste. `FOTOS=<pasta> node test-visual.cjs` salva uma foto de cada tela para o antes e depois.
1. Abrir o sistema com **dados fictícios** e **sem acesso ao banco real** (veja "Como testar o visual" abaixo).
2. Fotografar as telas alteradas em 390, 1024 e 1440 px (Playwright já instalado no ambiente; Chromium em `/opt/pw-browsers`).
3. Medir que `document.documentElement.scrollWidth` não passa da largura da janela em todas as abas.
4. Mostrar ao Marcelo as fotos de **antes e depois** na resposta e dizer o que não foi testado.

### Onde fica o visual / como testar o visual
- CSS no fim do `<style>` do `index.html` (blocos "v2.7: polimento visual", ".pn-*" marcação de compra e ".pk-row/.pk-chip" filtros de preço). Os módulos `pcp.js`, `prices.js` e `product-notes.js` devem gerar HTML com essas classes, não com estilo inline.
- Teste: Playwright com `addInitScript` definindo `window.firebase` falso (auth + `database().ref(CENTRAL_PATH)` com `once/on/set`) devolvendo ~60 produtos fictícios nas 3 lojas; bloquear `gstatic.com/firebasejs` e `cdnjs`. Navegar clicando nos `.navbtn[data-page]` (todas as 8 abas). Rodar também `node test-*.cjs`.
