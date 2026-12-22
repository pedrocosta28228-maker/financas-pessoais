import { useMemo, useState } from 'react';
import InfoTip from './InfoTip.jsx';
import { calcularEstatisticasMes } from '../utils/estatisticas.js';

const PALETA_EDITORIAL = [
  '#3b82f6', // Cobalto sóbrio
  '#0d9488', // Verde-petróleo
  '#d97706', // Âmbar quente
  '#e05a63', // Coral suave
  '#6366f1', // Índigo moderado
  '#64748b', // Ardósia
  '#10b981', // Esmeralda
  '#8b7cf6', // Lavanda discreta
];

function corEditorial(indice) {
  return PALETA_EDITORIAL[indice % PALETA_EDITORIAL.length];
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
 * Painel "Estatísticas do mês":
 * 1) Barra de estatísticas mensais (Total gasto + vs mês anterior, Maior setor, Média/dia + pico, Balanço)
 * 2) Gráfico interativo de gastos por dia (barras proporcionais; 0 gasto = sem barra) + painel do dia clicado
 * 3) Dois cards de apoio: Gastos por setor (clicável para filtrar) + Raio-X / Destaques do mês
 */
export default function EstatisticasMensaisPanel({
  lancamentosTodos,
  mesIso,
}) {
  const [diaSelecionadoIso, setDiaSelecionadoIso] = useState(null);
  const [diaHoverIso, setDiaHoverIso] = useState(null);
  const [categoriaFiltro, setCategoriaFiltro] = useState(null);
  const [mostrarTodasCats, setMostrarTodasCats] = useState(false);

  const dados = useMemo(
    () =>
      calcularEstatisticasMes({
        lancamentosTodos,
        mesIso,
        categoriaFiltro,
      }),
    [lancamentosTodos, mesIso, categoriaFiltro]
  );

  const [anoSelecionado] = dados.mesIso.split('-');

  // Garante que dia selecionado pertence ao mês atual (ao trocar de mês, limpa visualmente)
  const diaSelecionadoObj = useMemo(() => {
    if (!diaSelecionadoIso || !diaSelecionadoIso.startsWith(dados.mesIso)) return null;
    return dados.dias.find((d) => d.iso === diaSelecionadoIso) || null;
  }, [dados.dias, dados.mesIso, diaSelecionadoIso]);

  const diaHoverObj = useMemo(() => {
    if (!diaHoverIso || !diaHoverIso.startsWith(dados.mesIso)) return null;
    return dados.dias.find((d) => d.iso === diaHoverIso) || null;
  }, [dados.dias, dados.mesIso, diaHoverIso]);

  const escalaMax = dados.maxGastoDiaGrafico > 0 ? dados.maxGastoDiaGrafico : 100;
  const pctLinhaMedia =
    dados.mediaDiariaGrafico > 0 && dados.maxGastoDiaGrafico > 0
      ? Math.min(96, Math.max(4, (dados.mediaDiariaGrafico / escalaMax) * 100))
      : null;

  // Posição horizontal (%) do tooltip rápido de hover sobre a barra
  const pctXHover = diaHoverObj
    ? ((diaHoverObj.dia - 0.5) / dados.qtdDias) * 100
    : 0;
  const alinhamentoHover =
    pctXHover < 18 ? 'align-left' : pctXHover > 82 ? 'align-right' : 'align-center';

  const categoriasVisiveis = mostrarTodasCats
    ? dados.categoriasMes
    : dados.categoriasMes.slice(0, 5);
  const maxCatValor = Math.max(...dados.categoriasMes.map((c) => c.valor), 1);

  const corSetorPrincipal = dados.setorPrincipal ? corEditorial(0) : null;
  const pctDiasSemGasto =
    dados.diasAvaliadosSemGasto > 0
      ? Math.round((dados.diasSemGasto / dados.diasAvaliadosSemGasto) * 100)
      : 0;
  const pctSaidas =
    dados.totalGasto > 0 ? Math.round((dados.totalSaidas / dados.totalGasto) * 100) : 0;
  const pctDividas = dados.totalGasto > 0 ? 100 - pctSaidas : 0;

  const itensDiaSelecionado = diaSelecionadoObj
    ? categoriaFiltro
      ? diaSelecionadoObj.itensGrafico
      : diaSelecionadoObj.itens
    : [];

  function selecionarDiaPorIndice(indice) {
    if (indice < 0 || indice >= dados.dias.length) return;
    setDiaSelecionadoIso(dados.dias[indice].iso);
  }

  function alternarFiltroCategoria(cat) {
    setCategoriaFiltro((atual) => (atual === cat ? null : cat));
  }

  return (
    <div className="stats-month-view">
      {/* CAMADA 1: Barra de Estatísticas Mensais */}
      <section className="summary-grid cols-4 stats-month-kpi-grid">
        {/* Card 1: Total gasto no mês */}
        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Gasto em {dados.labelCurto}</span>
            <InfoTip texto="Soma de todas as saídas e parcelas de dívidas registradas neste mês." />
          </div>
          <strong className={`card-value ${dados.totalGasto > 0 ? 'negative' : ''}`}>
            {formatarMoeda(dados.totalGasto)}
          </strong>
          <div className="stats-kpi-meta">
            {dados.comparativoAnterior.variacaoPct !== null && (
              <span
                className={`stats-delta-pill ${
                  dados.comparativoAnterior.variacaoPct > 0
                    ? 'up'
                    : dados.comparativoAnterior.variacaoPct < 0
                      ? 'down'
                      : 'flat'
                }`}
              >
                {dados.comparativoAnterior.variacaoPct > 0
                  ? `↑ ${dados.comparativoAnterior.variacaoPct}%`
                  : dados.comparativoAnterior.variacaoPct < 0
                    ? `↓ ${Math.abs(dados.comparativoAnterior.variacaoPct)}%`
                    : '0%'}{' '}
                vs {dados.comparativoAnterior.labelCurto}
              </span>
            )}
            <span className="card-sub">
              {dados.totalGastoPendente > 0
                ? `Pago ${formatarMoeda(dados.totalGastoPago)} · A pagar ${formatarMoeda(dados.totalGastoPendente)}`
                : dados.qtdGastos > 0
                  ? `${dados.qtdGastos} ${dados.qtdGastos === 1 ? 'gasto registrado' : 'gastos registrados'}`
                  : 'Nenhum gasto neste mês'}
            </span>
          </div>
        </div>

        {/* Card 2: Setor que mais gastou */}
        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Setor que mais gastou</span>
            <InfoTip texto="Categoria com o maior total de saídas e dívidas no mês selecionado." />
          </div>
          {dados.setorPrincipal ? (
            <>
              <strong className="card-value stats-sector-value" title={dados.setorPrincipal.categoria}>
                <i
                  className="stats-sector-dot"
                  style={{ backgroundColor: corSetorPrincipal }}
                  aria-hidden="true"
                />
                <span>{dados.setorPrincipal.categoria}</span>
              </strong>
              <span className="card-sub">
                {formatarMoeda(dados.setorPrincipal.valor)} · {dados.setorPrincipal.percentual}% dos gastos
              </span>
            </>
          ) : (
            <>
              <strong className="card-value">Sem gastos</strong>
              <span className="card-sub">Nenhuma categoria movimentada</span>
            </>
          )}
        </div>

        {/* Card 3: Média diária & dia de pico */}
        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Média por dia</span>
            <InfoTip texto="Média de gasto diário no mês (no mês atual considera os dias já decorridos quando não há lançamentos futuros)." />
          </div>
          <strong className="card-value">{formatarMoeda(dados.mediaDiaria)}</strong>
          <span className="card-sub">
            {dados.diaPico
              ? `Pico em ${dados.diaPico.diaMes}: ${formatarMoeda(dados.diaPico.gastoTotal)}`
              : `Base de ${dados.diasBaseMedia} ${dados.diasBaseMedia === 1 ? 'dia' : 'dias'}`}
          </span>
        </div>

        {/* Card 4: Balanço do mês (Entrou - Gastou) */}
        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Balanço do mês</span>
            <InfoTip texto="Diferença entre o total de entradas e o total de gastos (saídas e dívidas) neste mês." />
          </div>
          <strong
            className={`card-value ${
              dados.balancoMes > 0
                ? 'positive'
                : dados.balancoMes < 0
                  ? 'negative'
                  : ''
            }`}
          >
            {dados.balancoMes > 0 ? '+ ' : dados.balancoMes < 0 ? '− ' : ''}
            {formatarMoeda(Math.abs(dados.balancoMes))}
          </strong>
          <span className="card-sub">
            {dados.totalEntradas > 0
              ? dados.taxaEconomia !== null && dados.taxaEconomia >= 0
                ? `Entrou ${formatarMoeda(dados.totalEntradas)} · Sobrou ${dados.taxaEconomia}%`
                : `Entrou ${formatarMoeda(dados.totalEntradas)} · Acima das entradas`
              : 'Nenhuma entrada registrada no mês'}
          </span>
        </div>
      </section>

      {/* CAMADA 2: Gráfico Protagonista de Gastos por Dia + Detalhe do Dia Clicado */}
      <section className="panel stats-hero-chart stats-daily-card">
        <div className="stats-hero-header">
          <div className="title-with-tip">
            <h2>
              Gastos por dia
              {categoriaFiltro ? ` — ${categoriaFiltro}` : ''}
            </h2>
            <InfoTip
              alinhamento="left"
              texto="Cada barra cresce proporcionalmente ao que você gastou naquele dia. Dias sem gastos ficam zerados. Clique em qualquer dia para ver o que saiu ou entrou."
            />
          </div>

          <div className="stats-daily-legend">
            {categoriaFiltro && (
              <button
                type="button"
                className="stats-filter-chip active vaiSair"
                onClick={() => setCategoriaFiltro(null)}
              >
                <span>Setor: {categoriaFiltro}</span>
                <span aria-hidden="true">×</span>
              </button>
            )}
            <span className="daily-legend-item">
              <i className="daily-legend-swatch gasto" aria-hidden="true" />
              Gasto no dia
            </span>
            {dados.mediaDiariaGrafico > 0 && (
              <span className="daily-legend-item">
                <i className="daily-legend-swatch media" aria-hidden="true" />
                Média ({formatarMoedaCurta(dados.mediaDiariaGrafico)})
              </span>
            )}
            {!categoriaFiltro && dados.qtdEntradas > 0 && (
              <span className="daily-legend-item">
                <i className="daily-legend-swatch entrada" aria-hidden="true" />
                Teve entrada
              </span>
            )}
          </div>
        </div>

        <figure className="daily-chart-figure">
          <div
            className="daily-chart-shell"
            onMouseLeave={() => setDiaHoverIso(null)}
          >
            {/* Eixo Y */}
            <div className="daily-y-axis" aria-hidden="true">
              <span>{formatarMoedaCurta(escalaMax)}</span>
              <span>{formatarMoedaCurta(escalaMax / 2)}</span>
              <span>R$ 0</span>
            </div>

            {/* Área das barras */}
            <div className="daily-chart-scroll">
              <div className="daily-chart-canvas">
                {/* Tooltip rápido de hover */}
                {diaHoverObj && (
                  <div
                    className={`daily-hover-pill ${alinhamentoHover}`}
                    style={{ left: `${pctXHover}%` }}
                    aria-hidden="true"
                  >
                    <strong>
                      {diaHoverObj.diaSemanaCurto}, {diaHoverObj.diaMes}
                    </strong>
                    <span className={diaHoverObj.gastoGrafico > 0 ? 'negative' : 'muted'}>
                      {diaHoverObj.gastoGrafico > 0
                        ? `− ${formatarMoeda(diaHoverObj.gastoGrafico)}`
                        : 'Sem gastos'}
                    </span>
                    {!categoriaFiltro && diaHoverObj.entradasTotal > 0 && (
                      <span className="positive">
                        + {formatarMoeda(diaHoverObj.entradasTotal)}
                      </span>
                    )}
                  </div>
                )}

                {/* Linhas horizontais de grade + linha tracejada da média diária */}
                <div className="daily-plot-overlay" aria-hidden="true">
                  <div className="daily-grid-lines">
                    <span />
                    <span />
                    <span />
                  </div>
                  {pctLinhaMedia !== null && (
                    <div
                      className="daily-avg-line"
                      style={{ bottom: `${pctLinhaMedia}%` }}
                    />
                  )}
                </div>

                {/* Colunas de cada dia do mês */}
                <div
                  className="daily-bars-grid"
                  style={{
                    gridTemplateColumns: `repeat(${dados.qtdDias}, minmax(22px, 1fr))`,
                  }}
                >
                  {dados.dias.map((d) => {
                    const selecionado = diaSelecionadoObj?.iso === d.iso;
                    const temGasto = d.gastoGrafico > 0;
                    const alturaPct = temGasto
                      ? Math.max(3.5, (d.gastoGrafico / escalaMax) * 100)
                      : 0;
                    const ehPico =
                      dados.diaPicoGrafico?.iso === d.iso && d.gastoGrafico > 0;
                    const apenasPendente =
                      !categoriaFiltro && d.gastoPago === 0 && d.gastoPendente > 0;
                    const temEntrada = !categoriaFiltro && d.entradasTotal > 0;

                    const partesAria = [
                      `Dia ${d.diaMes} (${d.diaSemanaCompleto})`,
                      temGasto
                        ? `gastou ${formatarMoeda(d.gastoGrafico)}`
                        : 'sem gastos',
                    ];
                    if (temEntrada) {
                      partesAria.push(`entrou ${formatarMoeda(d.entradasTotal)}`);
                    }

                    return (
                      <button
                        key={d.iso}
                        type="button"
                        className={[
                          'daily-bar-col',
                          selecionado ? 'selected' : '',
                          d.ehHoje ? 'is-today' : '',
                          ehPico ? 'is-peak' : '',
                          temGasto ? 'has-spend' : 'no-spend',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                        aria-pressed={selecionado}
                        aria-label={partesAria.join(', ')}
                        onMouseEnter={() => setDiaHoverIso(d.iso)}
                        onFocus={() => setDiaHoverIso(d.iso)}
                        onBlur={() =>
                          setDiaHoverIso((atual) => (atual === d.iso ? null : atual))
                        }
                        onClick={() =>
                          setDiaSelecionadoIso((atual) =>
                            atual === d.iso ? null : d.iso
                          )
                        }
                      >
                        <div className="daily-bar-track" aria-hidden="true">
                          {temGasto && (
                            <div
                              className={[
                                'daily-bar-fill',
                                ehPico ? 'peak' : '',
                                apenasPendente ? 'pending' : '',
                              ]
                                .filter(Boolean)
                                .join(' ')}
                              style={{ height: `${alturaPct}%` }}
                            />
                          )}
                        </div>
                        <div className="daily-bar-foot">
                          <span className="daily-bar-day">{d.dia}</span>
                          <span
                            className={
                              temEntrada
                                ? 'daily-income-dot visible'
                                : 'daily-income-dot'
                            }
                            aria-hidden="true"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
          <figcaption className="visually-hidden">
            Gráfico de barras de gastos diários em {dados.labelCompleto}. Total gasto:{' '}
            {formatarMoeda(dados.totalGastoGrafico)}.
          </figcaption>
        </figure>

        {/* Painel interativo de movimentações do dia clicado */}
        {diaSelecionadoObj ? (
          <div className="daily-detail-box" aria-live="polite">
            <div className="daily-detail-header">
              <div className="daily-detail-title">
                <span className="daily-detail-kicker">
                  {diaSelecionadoObj.diaSemanaCompleto}
                  {diaSelecionadoObj.ehHoje ? ' · Hoje' : ''}
                  {categoriaFiltro ? ` · Setor: ${categoriaFiltro}` : ''}
                </span>
                <h3>
                  Movimentações de {diaSelecionadoObj.diaMes}/{anoSelecionado}
                </h3>
              </div>

              <div className="daily-detail-actions">
                <div className="daily-detail-pills">
                  {!categoriaFiltro && diaSelecionadoObj.entradasTotal > 0 && (
                    <span className="daily-sum-pill entrada">
                      Entrou + {formatarMoeda(diaSelecionadoObj.entradasTotal)}
                    </span>
                  )}
                  {diaSelecionadoObj.gastoGrafico > 0 && (
                    <span className="daily-sum-pill saida">
                      Gastou − {formatarMoeda(diaSelecionadoObj.gastoGrafico)}
                    </span>
                  )}
                </div>

                <div className="daily-detail-nav">
                  <button
                    type="button"
                    className="month-arrow"
                    disabled={diaSelecionadoObj.dia <= 1}
                    onClick={() => selecionarDiaPorIndice(diaSelecionadoObj.dia - 2)}
                    aria-label="Dia anterior"
                    title="Dia anterior"
                  >
                    ‹
                  </button>
                  <button
                    type="button"
                    className="month-arrow"
                    disabled={diaSelecionadoObj.dia >= dados.qtdDias}
                    onClick={() => selecionarDiaPorIndice(diaSelecionadoObj.dia)}
                    aria-label="Próximo dia"
                    title="Próximo dia"
                  >
                    ›
                  </button>
                  <button
                    type="button"
                    className="btn-small"
                    onClick={() => setDiaSelecionadoIso(null)}
                  >
                    Fechar
                  </button>
                </div>
              </div>
            </div>

            {itensDiaSelecionado.length === 0 ? (
              <p className="daily-detail-empty">
                {categoriaFiltro
                  ? `Nenhum gasto em "${categoriaFiltro}" no dia ${diaSelecionadoObj.diaMes}.`
                  : `Nenhuma movimentação registrada em ${diaSelecionadoObj.diaMes} — dia sem gastos!`}
              </p>
            ) : (
              <ul className="daily-detail-list" role="list">
                {itensDiaSelecionado.map((item) => {
                  const ehEntrada = item.tipo === 'entrada';
                  return (
                    <li key={item.id} className="daily-detail-item">
                      <div className="daily-detail-item-main">
                        <strong className="daily-detail-item-title">
                          {item.titulo}
                        </strong>
                        <div className="daily-detail-item-meta">
                          <span className={`badge ${item.tipo}`}>
                            {item.tipo === 'entrada'
                              ? 'Entrada'
                              : item.tipo === 'divida'
                                ? 'Dívida'
                                : 'Saída'}
                          </span>
                          <span className="daily-cat-chip">
                            {item.categoria || 'Geral'}
                          </span>
                          {item.origem_divida && (
                            <span className="origin-pill">{item.origem_divida}</span>
                          )}
                          <span className={`status-dot ${item.status}`}>
                            {item.status === 'pago'
                              ? ehEntrada
                                ? 'Recebido'
                                : 'Pago'
                              : 'Pendente'}
                          </span>
                        </div>
                      </div>

                      <strong
                        className={`daily-detail-amount ${
                          ehEntrada
                            ? 'positive'
                            : item.status === 'pendente'
                              ? 'warning'
                              : 'negative'
                        }`}
                      >
                        {ehEntrada ? '+ ' : '− '}
                        {formatarMoeda(item.valor)}
                      </strong>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : (
          <div className="daily-detail-prompt">
            <span>
              Clique em qualquer barra ou dia acima para ver o que foi gasto ou recebido naquela data.
            </span>
            {dados.diaPicoGrafico && (
              <button
                type="button"
                className="btn-link daily-peak-shortcut"
                onClick={() => setDiaSelecionadoIso(dados.diaPicoGrafico.iso)}
              >
                Ver maior gasto ({dados.diaPicoGrafico.diaMes} ·{' '}
                {formatarMoeda(dados.diaPicoGrafico.gastoGrafico)})
              </button>
            )}
          </div>
        )}
      </section>

      {/* CAMADA 3: Apoio Mensal (Gastos por Setor + Destaques do Mês) */}
      <div className="stats-bottom-grid">
        {/* Esquerda: Gastos por setor no mês */}
        <section className="panel stats-support-card">
          <div className="stats-support-header">
            <div className="title-with-tip">
              <h2>Gastos por setor</h2>
              <InfoTip
                alinhamento="left"
                texto="Clique em qualquer setor abaixo para filtrar o gráfico diário e ver exatamente em quais dias você gastou nele."
              />
            </div>
            {categoriaFiltro && (
              <button
                type="button"
                className="btn-link"
                onClick={() => setCategoriaFiltro(null)}
              >
                Mostrar todos
              </button>
            )}
          </div>

          {dados.categoriasMes.length === 0 ? (
            <p className="empty-state">
              Nenhuma saída ou dívida registrada em {dados.labelCompleto}.
            </p>
          ) : (
            <>
              <div className="stats-bars clean">
                {categoriasVisiveis.map((cat, idx) => {
                  const pctBarra = Math.max(4, (cat.valor / maxCatValor) * 100);
                  const cor = corEditorial(idx);
                  const ativa = categoriaFiltro === cat.categoria;

                  return (
                    <button
                      key={cat.categoria}
                      type="button"
                      className={
                        ativa
                          ? 'stat-bar-row stat-bar-btn active'
                          : 'stat-bar-row stat-bar-btn'
                      }
                      aria-pressed={ativa}
                      onClick={() => alternarFiltroCategoria(cat.categoria)}
                    >
                      <div className="stat-bar-top">
                        <span className="stat-cat-label">
                          <i
                            className="legend-dot"
                            style={{ backgroundColor: cor }}
                            aria-hidden="true"
                          />
                          <span>{cat.categoria}</span>
                          <small className="stat-cat-count">
                            {cat.quantidade}{' '}
                            {cat.quantidade === 1 ? 'item' : 'itens'}
                          </small>
                        </span>
                        <span className="stat-cat-value">
                          <strong>{formatarMoeda(cat.valor)}</strong>
                          <span className="stat-cat-pct">{cat.percentual}%</span>
                        </span>
                      </div>
                      <div className="stat-bar-track thin">
                        <div
                          className="stat-bar-fill"
                          style={{ width: `${pctBarra}%`, background: cor }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {dados.categoriasMes.length > 5 && (
                <button
                  type="button"
                  className="btn-link stats-show-more"
                  onClick={() => setMostrarTodasCats((v) => !v)}
                >
                  {mostrarTodasCats
                    ? 'Mostrar menos'
                    : `Ver todos os setores (${dados.categoriasMes.length})`}
                </button>
              )}
            </>
          )}
        </section>

        {/* Direita: Raio-X / Destaques do mês */}
        <section className="panel stats-support-card">
          <div className="stats-support-header">
            <div className="title-with-tip">
              <h2>Destaques de {dados.labelCompleto}</h2>
              <InfoTip
                alinhamento="left"
                texto="Resumo rápido dos seus hábitos no mês: dias sem gastar, pico diário, maior compra individual e divisão entre saídas comuns e dívidas."
              />
            </div>
            <span className="stats-base-chip">
              {dados.diasComGasto}{' '}
              {dados.diasComGasto === 1 ? 'dia com gasto' : 'dias com gasto'}
            </span>
          </div>

          <div className="month-highlights">
            {/* Disciplina: dias sem gastar */}
            <div className="month-highlight-block">
              <div className="month-highlight-top">
                <span className="month-highlight-label">Dias sem gastar</span>
                <strong className="positive">
                  {dados.diasSemGasto} de {dados.diasAvaliadosSemGasto} dias ({pctDiasSemGasto}%)
                </strong>
              </div>
              <div className="stat-bar-track thin">
                <div
                  className="stat-bar-fill"
                  style={{ width: `${pctDiasSemGasto}%`, background: '#10b981' }}
                />
              </div>
            </div>

            <ul className="month-highlight-list" role="list">
              <li>
                <span className="month-highlight-label">Dia de maior gasto</span>
                {dados.diaPico ? (
                  <button
                    type="button"
                    className="btn-link month-highlight-link"
                    onClick={() => {
                      setCategoriaFiltro(null);
                      setDiaSelecionadoIso(dados.diaPico.iso);
                    }}
                  >
                    {dados.diaPico.diaMes} ({dados.diaPico.diaSemanaCurto}) ·{' '}
                    <strong>{formatarMoeda(dados.diaPico.gastoTotal)}</strong>
                  </button>
                ) : (
                  <strong className="muted">—</strong>
                )}
              </li>

              <li>
                <span className="month-highlight-label">Maior gasto único</span>
                {dados.maiorLancamento ? (
                  <div className="month-highlight-right">
                    <strong>{formatarMoeda(dados.maiorLancamento.valor)}</strong>
                    <small>
                      {dados.maiorLancamento.titulo} ({dados.maiorLancamento.data.slice(8, 10)}/
                      {dados.maiorLancamento.data.slice(5, 7)})
                    </small>
                  </div>
                ) : (
                  <strong className="muted">—</strong>
                )}
              </li>

              <li>
                <span className="month-highlight-label">
                  Comparado a {dados.comparativoAnterior.labelCurto}
                </span>
                {dados.comparativoAnterior.totalAnterior > 0 ? (
                  <div className="month-highlight-right">
                    <strong
                      className={
                        dados.comparativoAnterior.diferenca > 0
                          ? 'negative'
                          : dados.comparativoAnterior.diferenca < 0
                            ? 'positive'
                            : ''
                      }
                    >
                      {dados.comparativoAnterior.diferenca > 0 ? '+ ' : dados.comparativoAnterior.diferenca < 0 ? '− ' : ''}
                      {formatarMoeda(Math.abs(dados.comparativoAnterior.diferenca))}
                    </strong>
                    <small>
                      {dados.comparativoAnterior.labelCurto}:{' '}
                      {formatarMoeda(dados.comparativoAnterior.totalAnterior)}
                    </small>
                  </div>
                ) : (
                  <small className="muted">Sem gastos em {dados.comparativoAnterior.labelCurto}</small>
                )}
              </li>
            </ul>

            {/* Divisão Saídas avulsas vs Dívidas */}
            {dados.totalGasto > 0 && (
              <div className="month-split-block">
                <div className="month-highlight-top">
                  <span className="month-highlight-label">Saídas × Dívidas</span>
                  <small className="muted">
                    {pctSaidas}% saídas · {pctDividas}% dívidas
                  </small>
                </div>
                <div className="commit-bar" aria-label="Proporção entre saídas e dívidas no mês">
                  {pctSaidas > 0 && (
                    <div
                      className="commit-seg dividas"
                      style={{ width: `${pctSaidas}%` }}
                      title={`Saídas: ${formatarMoeda(dados.totalSaidas)} (${pctSaidas}%)`}
                    />
                  )}
                  {pctDividas > 0 && (
                    <div
                      className="commit-seg dividas-parcelas"
                      style={{ width: `${pctDividas}%` }}
                      title={`Dívidas: ${formatarMoeda(dados.totalDividas)} (${pctDividas}%)`}
                    />
                  )}
                </div>
                <div className="month-split-legend">
                  <span>
                    <i className="legend-dot" style={{ backgroundColor: '#e05a63' }} />
                    Saídas: <strong>{formatarMoeda(dados.totalSaidas)}</strong>
                  </span>
                  <span>
                    <i className="legend-dot" style={{ backgroundColor: '#d97706' }} />
                    Dívidas: <strong>{formatarMoeda(dados.totalDividas)}</strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
