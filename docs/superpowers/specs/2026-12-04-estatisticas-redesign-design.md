# Redesign da Aba Estatísticas — Design Doc

**Data:** 2026-12-04
**Escopo:** Refazer `frontend/src/components/EstatisticasView.jsx`, `frontend/src/utils/estatisticas.js` e os estilos de estatísticas em `frontend/src/styles.css`, mantendo 100% compatibilidade com os dados e API existentes.

---

## 1. Intenção e Porquê
A aba **Estatísticas** existe para responder de forma imediata, sem ruído visual:
1. **Quando termino de pagar minhas dívidas?**
2. **Como meu saldo evolui nos próximos meses conforme meu salário entra e minhas dívidas/fixas saem?** (atualizado ao vivo com o que entra e sai no mês atual)
3. **O que entra e o que sai em cada mês** — visível direto na ponta do mouse sobre o gráfico, sem precisar olhar para outro bloco distante.
4. **Onde meu dinheiro está indo** (comprometimento do salário + categorias de saída com visual limpo e cores harmônicas).

## 2. Objetivos, Não-Objetivos e Anti-Objetivos
- **Objetivos:**
  - Página limpa em **3 camadas** (resumo superior, 1 card protagonista de gráfico, 2 cards compactos lado a lado abaixo).
  - Gráfico principal **Saldo × Dívidas** maior, respirando, com **tooltip flutuante acompanhando o mês sob o mouse** (e acessível por toque/clique no celular).
  - Atualização em tempo real do mês atual e da projeção futura conforme lançamentos são adicionados/pagos/removidos (incluindo salários reais maiores ou menores que o fixo).
  - Marcador visual no gráfico apontando o mês de **quitação das dívidas** (quando houver).
  - Paleta de categorias refinada e coesa (fim do arco-íris saturado).
- **Não-Objetivos:**
  - Não alterar endpoints do backend nem schema do banco.
  - Não redesenhar outras abas do app nesta entrega.
- **Anti-Objetivos (o que evitar):**
  - Empilhar dois gráficos grandes um em cima do outro.
  - Exibir painel "Raio-X do mês" desconectado acima do gráfico.
  - Cores neon/berrantes no ranking de categorias.

## 3. Abordagens Consideradas
- **Opção A — Só a curva (ultra-minimalista):** remove totalmente o gráfico de barras mensais. Mais simples, mas perde a visão comparativa de colunas caso o usuário queira isolar *Já entrou × Previsto × Vai sair*.
- **Opção B — 1 card protagonista com alternador `[ Curva | Barras ]` *(Escolhida)*:** mantém exatamente a mesma limpeza visual (sempre apenas **1 gráfico** visível na tela, abrindo em **Saldo × Dívidas**), mas preserva o modo **Barras** em uma aba discreta no cabeçalho do próprio gráfico para flexibilidade quando desejado.

## 4. Desenho da Interface (3 Camadas)

### Camada 1 — Faixa Superior (3 Cards Essenciais)
1. **Fim das dívidas:** mês/ano da última parcela pendente + quantos meses faltam (ou *"Sem dívidas!"* em verde).
2. **Saldo hoje:** `resumoGeral.saldoReal` atualizado ao vivo + subtítulo do mês atual (`Entrou R$ X · Saiu R$ Y`).
3. **Projeção (em 6 ou 12 meses, seguindo o horizonte escolhido):** saldo acumulado estimado no final do período + subtítulo `Salário − Fixas/mês` (ou banner compacto de convite se não houver salário fixo cadastrado).

### Camada 2 — Card Protagonista do Gráfico (1 visualização por vez)
- **Cabeçalho enxuto:**
  - Esquerda: título (`Saldo × Dívidas` no modo Curva; `Fluxo mensal` no modo Barras) + `InfoTip`.
  - Direita: controles limpos e agrupados:
    - Seletor de modo: **`Curva | Barras`** (padrão: `Curva`).
    - Seletor de horizonte: **`6m | 12m`** (padrão: `12m`).
    - Chips de série discretos (`Saldo` / `Dívidas` na Curva; `Já entrou` / `Previsto` / `Vai sair` nas Barras).
- **Modo Curva (padrão):**
  - Gráfico SVG mais alto e espaçoso com linhas suaves (`Saldo acumulado` em verde esmeralda e `Dívida restante` em coral tracejado), grade horizontal sutil e linha vertical no mês em foco.
  - **Marcador de quitação:** badge discreto no ponto do mês em que a dívida chega a `R$ 0` (se ocorrer dentro do horizonte).
  - **Tooltip flutuante posicionado sobre o gráfico** (vira automaticamente para esquerda/direita para nunca cortar na borda; no mobile/clique fixa no mês tocado):
    - Cabeçalho: `Dezembro de 2026` (+ selo `Mês atual` no índice 0).
    - Bloco principal: **Saldo acumulado** e **Dívida restante**.
    - Divisória fina + fluxo do mês:
      - **Entrou** (se > 0) e/ou **Previsto entrar** (se > 0 — ou `R$ 0,00` se ambos zero).
      - **Saiu** (se > 0) e **Vai sair** (dívidas + fixas + saídas pendentes).
      - **Resultado do mês** (`+` / `−`).
- **Modo Barras (alternativo, no mesmo card):**
  - Colunas agrupadas limpas respeitando o horizonte (`6m` ou `12m`) e os 3 filtros (`Já entrou`, `Previsto entrar`, `Vai sair`), com eixo Y, tooltip flutuante ao passar o mouse e linha compacta de totais no rodapé.

### Camada 3 — Dois Cards de Apoio Lado a Lado (Desktop 2 colunas, Mobile 1 coluna)
1. **Esquerda — Comprometimento mensal (Salário × Fixas + Dívidas):**
   - Mostra, para o mês atual (base = salário real recebido no mês se > 0, senão salário fixo configurado), uma barra horizontal limpa dividindo **Despesas fixas**, **Dívidas do mês** e **Livre**, com o percentual comprometido e quanto sobra livre.
   - Se não houver salário cadastrado, exibe atalho limpo para configurar.
2. **Direita — Onde vai seu dinheiro (`Por categoria` repaginado):**
   - Alternador discreto `Tudo | Mês atual`.
   - Top 5 categorias com barras finas elegantes (`6px`), alinhamento tabular limpo e botão `"Ver todas (N)"` expansível quando houver mais de 5.
   - **Paleta harmônica editorial** (substituindo o arco-íris saturado): tons equilibrados de petróleo (`#0f766e`), cobalto (`#3b82f6`), ardósia (`#64748b`), âmbar quente (`#d97706`), coral suave (`#e15b64`), índigo suave (`#6366f1`) e sálvia (`#10b981`) — consistentes com o tema claro e escuro.

## 5. Decisões do Autor (propostas para validação)
- **Horizonte `6m | 12m`** sincronizado com o card de Projeção do topo (quando troca para `6m`, o card mostra *Projeção (6 meses)*).
- **Card "Comprometimento mensal"** ao lado de **Por categoria** para responder rapidamente *"quanto do meu salário já está preso em fixas + parcelas este mês?"*.
- **Tooltip no próprio gráfico** substituindo completamente o antigo bloco "Raio-X do mês".
- **Top 5 expansível + paleta editorial sóbria** no card de categorias.

## 6. Validação
- Atualizar/manter testes unitários em `backend/test/estatisticas.test.js` cobrindo o cálculo de comprometimento mensal, horizonte 6m/12m e mês de quitação.
- Validar `node --test` (100% passando) e `npm.cmd --prefix frontend run build` sem erros.
