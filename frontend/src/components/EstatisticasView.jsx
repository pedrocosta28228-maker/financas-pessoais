import { useMemo, useState } from 'react';
import InfoTip from './InfoTip.jsx';
import { calcularAnaliseEstatisticas } from '../utils/estatisticas.js';

const CORES_CATEGORIA = {
  'Cartão de crédito': '#a855f7',
  Parcelamento: '#ef4444',
  Empréstimo: '#f97316',
  Financiamento: '#ec4899',
  'Boleto atrasado': '#e11d48',
  Moradia: '#3b82f6',
  Contas: '#06b6d4',
  Assinaturas: '#8b5cf6',
  Alimentação: '#f59e0b',
  Transporte: '#14b8a6',
  Saúde: '#10b981',
  Educação: '#6366f1',
  Lazer: '#d946ef',
  Geral: '#64748b',
  Outros: '#94a3b8',
};

const PALETA_FALLBACK = [
  '#3b82f6',
  '#a855f7',
  '#ef4444',
  '#14b8a6',
  '#f97316',
  '#ec4899',
  '#6366f1',
  '#06b6d4',
];

const SERIES_FLUXO = [
  {
    id: 'jaEntrou',
    label: 'Já entrou',
    campo: 'entradasRecebidasMes',
    cor: '#10b981',
    classeBarra: 'recebido',
    prefixoTooltip: 'Já entrou',
  },
  {
    id: 'previstoEntrar',
    label: 'Previsto entrar',
    campo: 'entradasPrevistasMes',
    cor: '#3b82f6',
    classeBarra: 'previsto',
    prefixoTooltip: 'Previsto entrar',
  },
  {
    id: 'vaiSair',
    label: 'Vai sair',
    campo: 'saidasPrevistasMes',
    cor: '#ef4444',
    classeBarra: 'divida',
    prefixoTooltip: 'Vai sair',
  },
];

function corDaCategoria(nome, indice) {
  return CORES_CATEGORIA[nome] || PALETA_FALLBACK[indice % PALETA_FALLBACK.length];
}

function formatarMoeda(valor) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(valor || 0);
}

function formatarMoedaCurta(valor) {
  const abs = Math.abs(valor || 0);
  const sinal = valor < 0 ? '-' : '';
  if (abs >= 1000) {
    return `${sinal}R$ ${(abs / 1000).toFixed(1).replace('.', ',')}k`;
  }
  return `${sinal}R$ ${Math.round(abs)}`;
}

/**
 * Aba de Estatísticas e Projeção Futura (próximos 12 meses):
 * - Destaca o que já entrou no mês atual, quando acabam as dívidas e a projeção em 12 meses
 * - Gráfico 1 (Colunas filtráveis): Já entrou × Previsto entrar × Vai sair mês a mês
 * - Gráfico 2 (Linhas filtráveis): Evolução do saldo acumulado × Dívida restante
 * - Ranking por categoria (geral ou mês selecionado)
 */
export default function EstatisticasView({
  lancamentosTodos,
  resumoGeral,
  salarioConfig,
  despesasFixas = [],
  onConfigurarSalario,
}) {
  const [mesSelecionadoIdx, setMesSelecionadoIdx] = useState(0);
  const [filtrosFluxo, setFiltrosFluxo] = useState({
    jaEntrou: true,
    previstoEntrar: true,
    vaiSair: true,
  });
  const [filtrosLinha, setFiltrosLinha] = useState({
    saldo: true,
    divida: true,
  });
  const [escopoCategorias, setEscopoCategorias] = useState('geral'); // 'geral' | 'mes'

  const analise = useMemo(
    () =>
      calcularAnaliseEstatisticas({
        lancamentosTodos,
        resumoGeral,
        salarioConfig,
        despesasFixas,
      }),
    [lancamentosTodos, resumoGeral, salarioConfig, despesasFixas]
  );

  const mesFoco = analise.meses[mesSelecionadoIdx] || analise.meses[0];
  const mesAtualDados = analise.meses[0];

  const seriesAtivas = SERIES_FLUXO.filter((s) => filtrosFluxo[s.id]);
  const todosFiltrosFluxoAtivos = seriesAtivas.length === SERIES_FLUXO.length;

  function alternarFiltroFluxo(id) {
    setFiltrosFluxo((atual) => {
      const proximo = { ...atual, [id]: !atual[id] };
      const qtdAtivos = Object.values(proximo).filter(Boolean).length;
      if (qtdAtivos === 0) {
        return { jaEntrou: true, previstoEntrar: true, vaiSair: true };
      }
      return proximo;
    });
  }

  function ativarTodosFiltrosFluxo() {
    setFiltrosFluxo({ jaEntrou: true, previstoEntrar: true, vaiSair: true });
  }

  function alternarFiltroLinha(id) {
    setFiltrosLinha((atual) => {
      const proximo = { ...atual, [id]: !atual[id] };
      if (!proximo.saldo && !proximo.divida) {
        return { saldo: true, divida: true };
      }
      return proximo;
    });
  }

  // Escala dinâmica do gráfico de colunas baseada apenas nas séries visíveis
  const maxBarra = Math.max(
    ...analise.meses.flatMap((m) => seriesAtivas.map((s) => m[s.campo] || 0)),
    100
  );

  // Geometria do Gráfico de Linha duplo (Saldo Acumulado × Dívida Restante)
  const svgW = 760;
  const svgH = 235;
  const padX = 56;
  const padTop = 20;
  const padBottom = 34;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBottom;

  const valoresLinhaVisiveis = analise.meses.flatMap((m) => {
    const vals = [];
    if (filtrosLinha.saldo) vals.push(m.saldoAcumulado);
    if (filtrosLinha.divida) vals.push(m.dividaRestante);
    return vals;
  });
  const minLinha = Math.min(...valoresLinhaVisiveis, 0);
  const maxLinha = Math.max(...valoresLinhaVisiveis, 100);
  const rangeLinha = Math.max(maxLinha - minLinha, 1);

  const mapY = (v) => padTop + plotH - ((v - minLinha) / rangeLinha) * plotH;

  const pontosLinha = analise.meses.map((m, idx) => {
    const x = padX + (idx / (analise.meses.length - 1)) * plotW;
    return {
      x,
      ySaldo: mapY(m.saldoAcumulado),
      yDivida: mapY(m.dividaRestante),
      ...m,
      idx,
    };
  });

  const pathSaldo = pontosLinha
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.ySaldo.toFixed(1)}`)
    .join(' ');
  const pathDivida = pontosLinha
    .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.yDivida.toFixed(1)}`)
    .join(' ');
  const baseY = padTop + plotH;
  const pathAreaSaldo = `${pathSaldo} L ${pontosLinha[pontosLinha.length - 1].x.toFixed(1)} ${baseY} L ${pontosLinha[0].x.toFixed(1)} ${baseY} Z`;
  const pathAreaDivida = `${pathDivida} L ${pontosLinha[pontosLinha.length - 1].x.toFixed(1)} ${baseY} L ${pontosLinha[0].x.toFixed(1)} ${baseY} Z`;

  const categoriasExibidas =
    escopoCategorias === 'mes' && mesFoco
      ? analise.categoriasPorMes[mesFoco.iso] || []
      : analise.categorias;
  const maxCategoriaExibida = Math.max(...categoriasExibidas.map((c) => c.valor), 1);

  return (
    <div className="stats-view">
      {/* Cards de resumo histórico e futuro */}
      <section className="summary-grid stats-kpi-grid">
        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">
              Já entrou ({mesAtualDados?.curto || 'mês atual'})
            </span>
            <InfoTip texto="Soma das entradas já recebidas neste mês (como seu salário real). Abaixo aparece o acumulado histórico." />
          </div>
          <strong className="card-value positive">
            {formatarMoeda(mesAtualDados?.entradasRecebidasMes || 0)}
          </strong>
          <span className="card-sub">
            Total histórico: {formatarMoeda(resumoGeral.entradasRecebidas)}
          </span>
        </div>

        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Fim das dívidas</span>
            <InfoTip texto="Mês de vencimento da última parcela de dívida pendente cadastrada." />
          </div>
          <strong
            className={`card-value ${analise.mesQuitacao ? 'negative' : 'positive'}`}
          >
            {analise.mesQuitacao ? analise.mesQuitacao.texto : 'Sem dívidas!'}
          </strong>
          {analise.mesQuitacao ? (
            <span className="card-sub">
              {analise.mesQuitacao.mesesRestantes === 0
                ? 'Última parcela vence neste mês'
                : `Faltam ${analise.mesQuitacao.mesesRestantes} ${
                    analise.mesQuitacao.mesesRestantes === 1 ? 'mês' : 'meses'
                  }`}
            </span>
          ) : (
            <span className="card-sub">Nenhuma parcela pendente</span>
          )}
        </div>

        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Projeção (12 meses)</span>
            <InfoTip texto="Saldo acumulado estimado daqui a 12 meses somando seu salário fixo e descontando dívidas e despesas fixas." />
          </div>
          <strong
            className={`card-value ${analise.saldoEm12Meses >= 0 ? 'positive' : 'negative'}`}
          >
            {formatarMoeda(analise.saldoEm12Meses)}
          </strong>
          {salarioConfig && (
            <span className="card-sub">
              {analise.totalFixasMensal > 0
                ? `Salário ${formatarMoeda(salarioConfig.valor)} − fixas ${formatarMoeda(analise.totalFixasMensal)}/mês`
                : `Salário ${formatarMoeda(salarioConfig.valor)}/mês`}
            </span>
          )}
        </div>
      </section>

      {!salarioConfig && (
        <div className="stats-banner">
          <span>
            Cadastre seu <strong>salário fixo</strong> para ver a curva real de quanto você vai juntar mês a mês pagando suas dívidas!
          </span>
          <button
            type="button"
            className="btn-small-primary"
            onClick={onConfigurarSalario}
          >
            + Adicionar salário fixo
          </button>
        </div>
      )}

      {/* Inspetor interativo do mês selecionado nos gráficos */}
      {mesFoco && (
        <section className="panel focus-month-bar">
          <div className="focus-month-head">
            <div className="focus-month-title-group">
              <span className="focus-label">Raio-X do mês selecionado</span>
              <div className="focus-month-name-row">
                <strong>{mesFoco.completo}</strong>
                {mesFoco.ehMesAtual && (
                  <span className="focus-current-badge">Mês atual</span>
                )}
              </div>
            </div>

            <div className="focus-month-nav" aria-label="Trocar mês inspecionado">
              <button
                type="button"
                className="month-arrow"
                onClick={() => setMesSelecionadoIdx((i) => Math.max(0, i - 1))}
                disabled={mesSelecionadoIdx === 0}
                title="Mês anterior"
                aria-label="Mês anterior"
              >
                ‹
              </button>
              <button
                type="button"
                className="month-arrow"
                onClick={() =>
                  setMesSelecionadoIdx((i) => Math.min(analise.meses.length - 1, i + 1))
                }
                disabled={mesSelecionadoIdx === analise.meses.length - 1}
                title="Próximo mês"
                aria-label="Próximo mês"
              >
                ›
              </button>
            </div>
          </div>

          <div className="focus-metrics-grid">
            <div className="focus-metric-tile recebido">
              <span>Já entrou</span>
              <strong className="positive">
                + {formatarMoeda(mesFoco.entradasRecebidasMes)}
              </strong>
            </div>

            <div className="focus-metric-tile previsto">
              <span>Previsto entrar</span>
              <strong className="info">
                + {formatarMoeda(mesFoco.entradasPrevistasMes)}
              </strong>
            </div>

            <div className="focus-metric-tile sair">
              <span>
                {mesFoco.fixasPrevistasMes > 0 ? 'Vai sair (dívidas + fixas)' : 'Vai sair'}
              </span>
              <strong className="negative">
                − {formatarMoeda(mesFoco.saidasPrevistasMes)}
              </strong>
              {mesFoco.saidasPagasMes > 0 && (
                <small>Já saiu: {formatarMoeda(mesFoco.saidasPagasMes)}</small>
              )}
            </div>

            <div className="focus-metric-tile">
              <span>Balanço do mês</span>
              <strong className={mesFoco.sobraMes >= 0 ? 'positive' : 'negative'}>
                {mesFoco.sobraMes >= 0 ? '+' : '−'}{' '}
                {formatarMoeda(Math.abs(mesFoco.sobraMes))}
              </strong>
            </div>

            <div className="focus-metric-tile">
              <span>Saldo acumulado</span>
              <strong
                className={mesFoco.saldoAcumulado >= 0 ? 'positive' : 'negative'}
              >
                {formatarMoeda(mesFoco.saldoAcumulado)}
              </strong>
              {mesFoco.dividaRestante > 0 && (
                <small>Dívida restante: {formatarMoeda(mesFoco.dividaRestante)}</small>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Gráfico 1: Fluxo mensal com filtros (Já entrou × Previsto entrar × Vai sair) */}
      <section className="panel chart-panel">
        <div className="chart-header">
          <div className="title-with-tip">
            <h2>Fluxo mensal (12 meses)</h2>
            <InfoTip
              alinhamento="left"
              texto="Veja o dinheiro que já entrou de verdade em cada mês, a previsão do que ainda vai entrar e o que vai sair. Clique nos filtros para isolar ou combinar."
            />
          </div>

          <div className="stats-filter-bar" role="group" aria-label="Filtrar séries do fluxo mensal">
            {!todosFiltrosFluxoAtivos && (
              <button
                type="button"
                className="stats-filter-chip reset"
                onClick={ativarTodosFiltrosFluxo}
              >
                Todos
              </button>
            )}
            {SERIES_FLUXO.map((serie) => {
              const ativo = filtrosFluxo[serie.id];
              return (
                <button
                  key={serie.id}
                  type="button"
                  className={ativo ? `stats-filter-chip active ${serie.id}` : 'stats-filter-chip'}
                  aria-pressed={ativo}
                  onClick={() => alternarFiltroFluxo(serie.id)}
                >
                  <i
                    className="legend-dot"
                    style={{ backgroundColor: serie.cor }}
                    aria-hidden="true"
                  />
                  <span>{serie.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="columns-chart-shell">
          <div className="columns-y-axis" aria-hidden="true">
            <span>{formatarMoedaCurta(maxBarra)}</span>
            <span>{formatarMoedaCurta(maxBarra / 2)}</span>
            <span>R$ 0</span>
          </div>

          <div className="columns-chart-scroll">
            <div className="columns-grid-lines" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>

            <div className="columns-chart">
              {analise.meses.map((m, idx) => {
                const ativo = idx === mesSelecionadoIdx;
                const larguraBarra =
                  seriesAtivas.length === 1 ? 22 : seriesAtivas.length === 2 ? 14 : 10;

                // Mostra valor curto acima quando há só 1 filtro ativo (se > 0) ou no mês focado
                const unicaSerie = seriesAtivas.length === 1 ? seriesAtivas[0] : null;
                const valorDestaque = unicaSerie ? m[unicaSerie.campo] : 0;

                return (
                  <button
                    key={m.iso}
                    type="button"
                    className={[
                      'col-group',
                      ativo ? 'active' : '',
                      m.ehMesAtual ? 'is-current' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    onMouseEnter={() => setMesSelecionadoIdx(idx)}
                    onClick={() => setMesSelecionadoIdx(idx)}
                    aria-pressed={ativo}
                  >
                    <div className="col-value-slot">
                      {unicaSerie && valorDestaque > 0 ? (
                        <span className="col-top-value">
                          {formatarMoedaCurta(valorDestaque)}
                        </span>
                      ) : (
                        <span className="col-top-value placeholder" aria-hidden="true">
                          &nbsp;
                        </span>
                      )}
                    </div>

                    <div className="col-bars">
                      {seriesAtivas.map((serie) => {
                        const valor = m[serie.campo] || 0;
                        const altura =
                          valor > 0 ? Math.max(5, (valor / maxBarra) * 100) : 0;
                        return (
                          <div
                            key={serie.id}
                            className={`col-bar ${serie.classeBarra}`}
                            style={{
                              height: `${altura}%`,
                              width: `${larguraBarra}px`,
                            }}
                            title={`${m.completo} • ${serie.prefixoTooltip}: ${formatarMoeda(valor)}`}
                          />
                        );
                      })}
                    </div>

                    <span className="col-label">{m.curto}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="chart-totals-strip">
          <span className="chart-totals-caption">Soma nos 12 meses:</span>
          {filtrosFluxo.jaEntrou && (
            <span className="chart-total-pill recebido">
              Já entrou: <strong>{formatarMoeda(analise.totais12Meses.jaEntrou)}</strong>
            </span>
          )}
          {filtrosFluxo.previstoEntrar && (
            <span className="chart-total-pill previsto">
              Previsto entrar:{' '}
              <strong>{formatarMoeda(analise.totais12Meses.previstoEntrar)}</strong>
            </span>
          )}
          {filtrosFluxo.vaiSair && (
            <span className="chart-total-pill sair">
              Vai sair: <strong>{formatarMoeda(analise.totais12Meses.vaiSair)}</strong>
            </span>
          )}
        </div>
      </section>

      {/* Gráfico 2: Evolução do Saldo Acumulado × Dívida Restante (12 meses) */}
      <section className="panel chart-panel">
        <div className="chart-header">
          <div className="title-with-tip">
            <h2>Saldo × Dívidas (12 meses)</h2>
            <InfoTip
              alinhamento="left"
              texto="Acompanhe seu saldo acumulado subindo enquanto o total restante de dívidas cai mês a mês."
            />
          </div>

          <div className="stats-filter-bar" role="group" aria-label="Filtrar linhas do gráfico">
            <button
              type="button"
              className={
                filtrosLinha.saldo ? 'stats-filter-chip active jaEntrou' : 'stats-filter-chip'
              }
              aria-pressed={filtrosLinha.saldo}
              onClick={() => alternarFiltroLinha('saldo')}
            >
              <i className="legend-dot" style={{ backgroundColor: '#10b981' }} aria-hidden="true" />
              <span>Saldo acumulado</span>
            </button>
            <button
              type="button"
              className={
                filtrosLinha.divida ? 'stats-filter-chip active vaiSair' : 'stats-filter-chip'
              }
              aria-pressed={filtrosLinha.divida}
              onClick={() => alternarFiltroLinha('divida')}
            >
              <i className="legend-dot" style={{ backgroundColor: '#ef4444' }} aria-hidden="true" />
              <span>Dívida restante</span>
            </button>
          </div>
        </div>

        <div className="svg-scroll">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="line-chart-svg"
            role="img"
            aria-label="Gráfico comparando evolução do saldo e dívida restante nos próximos 12 meses"
          >
            <defs>
              <linearGradient id="saldoAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#10b981" stopOpacity="0.02" />
              </linearGradient>
              <linearGradient id="dividaAreaGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ef4444" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#ef4444" stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Linhas de grade horizontais */}
            {[0, 0.5, 1].map((t) => {
              const y = padTop + plotH * t;
              const val = maxLinha - rangeLinha * t;
              return (
                <g key={t}>
                  <line
                    x1={padX}
                    y1={y}
                    x2={svgW - padX}
                    y2={y}
                    stroke="var(--chart-grid)"
                    strokeDasharray="4 4"
                  />
                  <text x={padX - 8} y={y + 4} textAnchor="end" className="svg-axis-label">
                    {formatarMoedaCurta(val)}
                  </text>
                </g>
              );
            })}

            {/* Linha guia vertical no mês selecionado */}
            {pontosLinha[mesSelecionadoIdx] && (
              <line
                x1={pontosLinha[mesSelecionadoIdx].x}
                y1={padTop}
                x2={pontosLinha[mesSelecionadoIdx].x}
                y2={baseY}
                stroke="#3b82f6"
                strokeOpacity="0.45"
                strokeDasharray="3 3"
              />
            )}

            {/* Área e linha da Dívida Restante */}
            {filtrosLinha.divida && (
              <>
                <path d={pathAreaDivida} fill="url(#dividaAreaGrad)" />
                <path
                  d={pathDivida}
                  fill="none"
                  stroke="#ef4444"
                  strokeWidth="2.8"
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Área e linha do Saldo Acumulado */}
            {filtrosLinha.saldo && (
              <>
                <path d={pathAreaSaldo} fill="url(#saldoAreaGrad)" />
                <path
                  d={pathSaldo}
                  fill="none"
                  stroke="#10b981"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </>
            )}

            {/* Pontos interativos por mês */}
            {pontosLinha.map((p) => {
              const ativo = p.idx === mesSelecionadoIdx;
              return (
                <g
                  key={p.iso}
                  className="svg-point-group"
                  onMouseEnter={() => setMesSelecionadoIdx(p.idx)}
                  onClick={() => setMesSelecionadoIdx(p.idx)}
                >
                  <rect
                    x={p.x - 24}
                    y={padTop}
                    width={48}
                    height={plotH + padBottom}
                    fill="transparent"
                  />
                  {filtrosLinha.divida && (
                    <circle
                      cx={p.x}
                      cy={p.yDivida}
                      r={ativo ? 6 : 3.5}
                      fill="#ef4444"
                      stroke="var(--chart-point-stroke)"
                      strokeWidth="2"
                    />
                  )}
                  {filtrosLinha.saldo && (
                    <circle
                      cx={p.x}
                      cy={p.ySaldo}
                      r={ativo ? 6.5 : 4}
                      fill={p.saldoAcumulado >= 0 ? '#10b981' : '#dc2626'}
                      stroke="var(--chart-point-stroke)"
                      strokeWidth="2"
                    />
                  )}
                  <text
                    x={p.x}
                    y={svgH - 10}
                    textAnchor="middle"
                    className={ativo ? 'svg-axis-label active' : 'svg-axis-label'}
                  >
                    {p.curto}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </section>

      {/* Ranking por Categoria */}
      <section className="panel">
        <div className="panel-header stats-cat-header">
          <div className="title-with-tip">
            <h2>Por categoria</h2>
            <InfoTip
              alinhamento="left"
              texto="Total de gastos e dívidas agrupados por categoria — veja o acumulado geral ou filtre pelo mês selecionado acima."
            />
          </div>

          <div className="period-segmented small">
            <button
              type="button"
              className={escopoCategorias === 'geral' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setEscopoCategorias('geral')}
            >
              Tudo
            </button>
            <button
              type="button"
              className={escopoCategorias === 'mes' ? 'seg-btn active' : 'seg-btn'}
              onClick={() => setEscopoCategorias('mes')}
            >
              {mesFoco?.curto || 'Mês'}
            </button>
          </div>
        </div>

        {categoriasExibidas.length === 0 ? (
          <p className="empty-state">
            {escopoCategorias === 'mes' && mesFoco
              ? `Nenhuma saída ou dívida registrada em ${mesFoco.completo}.`
              : 'Nenhuma saída ou dívida registrada ainda.'}
          </p>
        ) : (
          <div className="stats-bars">
            {(() => {
              const totalCategorias = categoriasExibidas.reduce(
                (acc, c) => acc + c.valor,
                0
              );
              return categoriasExibidas.map((cat, idx) => {
                const pctBarra = Math.max(5, (cat.valor / maxCategoriaExibida) * 100);
                const pctTotal =
                  totalCategorias > 0
                    ? Math.round((cat.valor / totalCategorias) * 100)
                    : 0;
                const cor = corDaCategoria(cat.categoria, idx);

                return (
                  <div key={cat.categoria} className="stat-bar-row">
                    <div className="stat-bar-top">
                      <span className="stat-cat-label">
                        <i
                          className="legend-dot"
                          style={{ backgroundColor: cor }}
                        />
                        {cat.categoria}
                      </span>
                      <span className="stat-cat-value">
                        <strong>{formatarMoeda(cat.valor)}</strong>
                        <span className="stat-cat-pct">{pctTotal}%</span>
                      </span>
                    </div>
                    <div className="stat-bar-track">
                      <div
                        className="stat-bar-fill"
                        style={{ width: `${pctBarra}%`, background: cor }}
                      />
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        )}
      </section>
    </div>
  );
}
