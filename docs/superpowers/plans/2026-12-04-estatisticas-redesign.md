# Redesign da Aba Estatísticas Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Statistics tab into a clean 3-layer view (3 top KPIs, 1 hero chart with `Curva | Barras`, `6m | 12m`, payoff milestone, and in-chart floating tooltip, plus 2 side-by-side support cards for monthly commitment and editorial-palette categories).

**Architecture:** Pure projection calculations live in `frontend/src/utils/estatisticas.js` (tested via `node --test`), consumed by a clean `EstatisticasView.jsx` component styled in `frontend/src/styles.css` with full light/dark mode support.

**Tech Stack:** React 19, Vite, vanilla CSS variables, Node.js `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-04-estatisticas-redesign-design.md`

## Global Constraints
- Zero new npm dependencies; zero backend API or DB schema changes.
- All text in `pt-BR`, `BRL` currency (`tabular-nums`), light & dark themes preserved.
- Only 1 chart visible at a time (default `Curva: Saldo × Dívidas`); no disconnected top Raio-X block.

## Review Focus
- No fixed salary configured (`salarioConfig = null`) must render gracefully without NaN or broken bars.
- Zero pending debts (`dividasPendentes = 0`) must omit the payoff marker and show "Sem dívidas!".
- Payoff date beyond 12 months must keep `indiceQuitacao = null` while still showing the real payoff month in the top KPI card.
- Monthly commitment when fixed expenses were already launched as paid `saida` in the current month must not double-count them.
- Hover tooltip near right edge of chart must flip left so it never clips horizontally.

---

### Task 1: Projection Helpers (`indiceQuitacao`, `comprometimentoAtual`) — TDD
**Files:**
- Modify: `frontend/src/utils/estatisticas.js`
- Test: `backend/test/estatisticas.test.js`

- [ ] Add failing unit tests for `indiceQuitacao` (within 12m, zero debts, beyond 12m) and `comprometimentoAtual` (real salary received, fixed + debts commitment %, zero salary).
- [ ] Run `node --test backend/test/estatisticas.test.js` to confirm RED.
- [ ] Implement `indiceQuitacao` and `comprometimentoAtual` in `frontend/src/utils/estatisticas.js`.
- [ ] Re-run `node --test backend/test/estatisticas.test.js` to confirm GREEN.

### Task 2: Rebuild `EstatisticasView.jsx` and Styles (`styles.css`)
**Files:**
- Modify: `frontend/src/components/EstatisticasView.jsx`
- Modify: `frontend/src/styles.css`

- [ ] Implement 3-layer layout: 3 KPI cards, 1 hero chart panel (`Curva | Barras`, `6m | 12m`, in-chart floating tooltip, debt-free marker), and 2 side-by-side cards (`Comprometimento do mês` + `Por categoria` with editorial palette & Top 5 expand).
- [ ] Style cleanly for both light and dark modes, desktop and mobile, respecting `prefers-reduced-motion`.

### Task 3: Verify, Build, Commit & Deploy Live
- [ ] Run full test suite (`node --test backend/test/*.test.js`) and `npm.cmd --prefix frontend run build`.
- [ ] Commit spec, plan, code, and tests and push to `origin/main` (triggers Render auto-deploy).
