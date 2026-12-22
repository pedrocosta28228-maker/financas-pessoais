import { useMemo, useRef, useState } from 'react';
import InfoTip from './InfoTip.jsx';
import EstatisticasMensaisPanel from './EstatisticasMensaisPanel.jsx';
import {
  calcularAnaliseEstatisticas,
  formatarMesIsoLabel,
  moverMesIso,
} from '../utils/estatisticas.js';

// Paleta editorial sóbria e harmônica (sem arco-íris saturado) para modo claro e escuro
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

const SERIES_BARRAS = [
  {
    id: 'jaEntrou',
    label: 'Já entrou',
    campo: 'entradasRecebidasMes',
    cor: '#10b981',
    classeBarra: 'recebido',
  },
  {
    id: 'previstoEntrar',
    label: 'Previsto',
    campo: 'entradasPrevistasMes',
    cor: '#3b82f6',
    classeBarra: 'previsto',
  },
  {
    id: 'vaiSair',
    label: 'Vai sair',
    campo: 'saidasPrevistasMes',
    cor: '#e05a63',
    classeBarra: 'divida',
  },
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
 * Aba de Estatísticas e Projeção (3 camadas limpas):
 * 1) Resumo superior: Fim das dívidas · Saldo hoje · Projeção (6m ou 12m)
 * 2) Card protagonista (1 gráfico por vez): Curva Saldo × Dívidas (padrão) ou Barras,
 *    com tooltip flutuante direto sobre o ponto do mês e marcador de quitação
 * 3) Dois cards de apoio: Comprometimento do mês + Por categoria (paleta editorial)
 */
export default function EstatisticasView({
  lancamentosTodos,
  resumoGeral,
  salarioConfig,
  despesasFixas = [],
  onConfigurarSalario,
}) {
  const [visao, setVisao] = useState('projecao'); // 'projecao' | 'mensal'
  const tabProjecaoRef = useRef(null);
  const tabMensalRef = useRef(null);
  const [modoGrafico, setModoGrafico] = useState('curva'); // 'curva' | 'barras'
  const [horizonte, setHorizonte] = useState(12); // 6 | 12
  const [mesHoverIdx, setMesHoverIdx] = useState(null);
  const [mesFixoIdx, setMesFixoIdx] = useState(null);
  const [filtrosLinha, setFiltrosLinha] = useState({
    saldo: true,
    divida: true,
  });
  const [filtrosBarras, setFiltrosBarras] = useState({
    jaEntrou: true,
    previstoEntrar: true,
    vaiSair: true,
  });
  const [escopoCategorias, setEscopoCategorias] = useState('geral'); // 'geral' | 'mes_atual'
  const [mostrarTodasCats, setMostrarTodasCats] = useState(false);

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

  const [mesMensal, setMesMensal] = useState(() => analise.mesAtualStr);
  const labelMesMensal = formatarMesIsoLabel(mesMensal);

  function aoPressionarTeclaTab(e) {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const proxima = visao === 'projecao' ? 'mensal' : 'projecao';
      setVisao(proxima);
      (proxima === 'projecao' ? tabProjecaoRef : tabMensalRef).current?.focus();
    } else if (e.key === 'Home') {
      e.preventDefault();
      setVisao('projecao');
      tabProjecaoRef.current?.focus();
    } else if (e.key === 'End') {
      e.preventDefault();
      setVisao('mensal');
      tabMensalRef.current?.focus();
    }
  }

  const mesesVisiveis = analise.meses.slice(0, horizonte);
  const mesAtualDados = analise.meses[0];
  const saldoProjetadoHorizonte =
    mesesVisiveis[mesesVisiveis.length - 1]?.saldoAcumulado ?? resumoGeral.saldoReal;

  const idxTooltipBruto = mesHoverIdx !== null ? mesHoverIdx : mesFixoIdx;
  const idxTooltip =
    idxTooltipBruto !== null && idxTooltipBruto < mesesVisiveis.length
      ? idxTooltipBruto
      : null;
  const mesTooltip = idxTooltip !== null ? mesesVisiveis[idxTooltip] : null;

  function trocarHorizonte(novo) {
    setHorizonte(novo);
    setMesHoverIdx(null);
    setMesFixoIdx((atual) => (atual !== null && atual >= novo ? null : atual));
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

  function alternarFiltroBarras(id) {
    setFiltrosBarras((atual) => {
      const proximo = { ...atual, [id]: !atual[id] };
      if (!Object.values(proximo).some(Boolean)) {
        return { jaEntrou: true, previstoEntrar: true, vaiSair: true };
      }
      return proximo;
    });
  }

  // Geometria da Curva (Saldo Acumulado × Dívida Restante)
  const svgW = 800;
  const svgH = 285;
  const padX = 58;
  const padTop = 26;
  const padBottom = 38;
  const plotW = svgW - padX * 2;
  const plotH = svgH - padTop - padBottom;

  const valoresLinhaVisiveis = mesesVisiveis.flatMap((m) => {
    const vals = [];
    if (filtrosLinha.saldo) vals.push(m.saldoAcumulado);
    if (filtrosLinha.divida) vals.push(m.dividaRestante);
    return vals;
  });
  const minLinha = Math.min(...valoresLinhaVisiveis, 0);
  const maxLinha = Math.max(...valoresLinhaVisiveis, 100);
  const rangeLinha = Math.max(maxLinha - minLinha, 1);

  const mapY = (v) => padTop + plotH - ((v - minLinha) / rangeLinha) * plotH;

  const pontosLinha = mesesVisiveis.map((m, idx) => {
    const x =
      mesesVisiveis.length > 1
        ? padX + (idx / (mesesVisiveis.length - 1)) * plotW
        : padX + plotW / 2;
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

  const pontoQuitacao =
    analise.indiceQuitacao !== null &&
    analise.indiceQuitacao < pontosLinha.length &&
    filtrosLinha.divida
      ? pontosLinha[analise.indiceQuitacao]
      : null;

  // Escala dinâmica do modo Barras
  const seriesBarrasAtivas = SERIES_BARRAS.filter((s) => filtrosBarras[s.id]);
  const maxBarra = Math.max(
    ...mesesVisiveis.flatMap((m) => seriesBarrasAtivas.map((s) => m[s.campo] || 0)),
    100
  );
  const totaisBarrasHorizonte = useMemo(
    () =>
      mesesVisiveis.reduce(
        (acc, m) => {
          acc.jaEntrou += m.entradasRecebidasMes;
          acc.previstoEntrar += m.entradasPrevistasMes;
          acc.vaiSair += m.saidasPrevistasMes;
          return acc;
        },
        { jaEntrou: 0, previstoEntrar: 0, vaiSair: 0 }
      ),
    [mesesVisiveis]
  );

  // Posição horizontal (%) do tooltip flutuante sobre o gráfico
  const pctXTooltip =
    idxTooltip !== null
      ? modoGrafico === 'curva'
        ? (pontosLinha[idxTooltip].x / svgW) * 100
        : ((idxTooltip + 0.5) / mesesVisiveis.length) * 100
      : 0;
  const flipEsquerda = pctXTooltip > 54;

  // Comprometimento do mês atual
  const comp = analise.comprometimentoAtual;
  const larguraFixas =
    comp.rendaBase > 0 ? Math.min(100, (comp.fixasMes / comp.rendaBase) * 100) : 0;
  const larguraDividas =
    comp.rendaBase > 0
      ? Math.min(Math.max(0, 100 - larguraFixas), (comp.dividasMes / comp.rendaBase) * 100)
      : 0;
  const larguraLivre = Math.max(0, 100 - larguraFixas - larguraDividas);

  // Categorias (geral ou mês atual)
  const categoriasBase =
    escopoCategorias === 'mes_atual'
      ? analise.categoriasPorMes[analise.mesAtualStr] || []
      : analise.categorias;
  const totalCategorias = categoriasBase.reduce((acc, c) => acc + c.valor, 0);
  const maxCategoria = Math.max(...categoriasBase.map((c) => c.valor), 1);
  const categoriasVisiveis = mostrarTodasCats
    ? categoriasBase
    : categoriasBase.slice(0, 5);

  return (
    <div className="stats-view">
      {/* Barra superior de modo: Projeção (12 meses) | Estatísticas do mês */}
      <section className="period-bar stats-mode-bar">
        <div
          className="period-segmented stats-tablist"
          role="tablist"
          aria-label="Modo de visualização das estatísticas"
          onKeyDown={aoPressionarTeclaTab}
        >
          <button
            ref={tabProjecaoRef}
            id="tab-est-projecao"
            type="button"
            role="tab"
            aria-selected={visao === 'projecao'}
            tabIndex={visao === 'projecao' ? 0 : -1}
            className={visao === 'projecao' ? 'seg-btn active stats-tab' : 'seg-btn stats-tab'}
            onClick={() => setVisao('projecao')}
          >
            Projeção (12 meses)
          </button>
          <button
            ref={tabMensalRef}
            id="tab-est-mensal"
            type="button"
            role="tab"
            aria-selected={visao === 'mensal'}
            tabIndex={visao === 'mensal' ? 0 : -1}
            className={visao === 'mensal' ? 'seg-btn active stats-tab' : 'seg-btn stats-tab'}
            onClick={() => setVisao('mensal')}
          >
            Estatísticas do mês
          </button>
        </div>

        {visao === 'mensal' && (
          <div className="month-nav">
            <button
              type="button"
              className="month-arrow"
              onClick={() => setMesMensal((atual) => moverMesIso(atual, -1))}
              title="Mês anterior"
              aria-label="Mês anterior"
            >
              ‹
            </button>
            <span className="month-label">{labelMesMensal.completo}</span>
            <button
              type="button"
              className="month-arrow"
              onClick={() => setMesMensal((atual) => moverMesIso(atual, 1))}
              title="Próximo mês"
              aria-label="Próximo mês"
            >
              ›
            </button>
            {mesMensal !== analise.mesAtualStr && (
              <button
                type="button"
                className="btn-small"
                onClick={() => setMesMensal(analise.mesAtualStr)}
              >
                Mês atual
              </button>
            )}
          </div>
        )}
      </section>

      {visao === 'mensal' ? (
        <div role="tabpanel" aria-labelledby="tab-est-mensal">
          <EstatisticasMensaisPanel
            key={mesMensal}
            lancamentosTodos={lancamentosTodos}
            mesIso={mesMensal}
          />
        </div>
      ) : (
        <div role="tabpanel" aria-labelledby="tab-est-projecao" className="stats-view">
          {/* CAMADA 1: 3 Cards Essenciais */}
      <section className="summary-grid stats-kpi-grid">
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
          <span className="card-sub">
            {analise.mesQuitacao
              ? analise.mesQuitacao.mesesRestantes === 0
                ? 'Última parcela vence neste mês'
                : `Faltam ${analise.mesQuitacao.mesesRestantes} ${
                    analise.mesQuitacao.mesesRestantes === 1 ? 'mês' : 'meses'
                  }`
              : 'Nenhuma parcela pendente'}
          </span>
        </div>

        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Saldo hoje</span>
            <InfoTip texto="Seu saldo real disponível agora, atualizado automaticamente conforme você adiciona ou paga lançamentos." />
          </div>
          <strong
            className={`card-value ${resumoGeral.saldoReal >= 0 ? 'positive' : 'negative'}`}
          >
            {formatarMoeda(resumoGeral.saldoReal)}
          </strong>
          <span className="card-sub">
            {mesAtualDados
              ? `${mesAtualDados.curto}: entrou ${formatarMoeda(mesAtualDados.entradasRecebidasMes)} · saiu ${formatarMoeda(mesAtualDados.saidasPagasMes)}`
              : 'Atualizado em tempo real'}
          </span>
        </div>

        <div className="card stats-kpi-card">
          <div className="card-label-row">
            <span className="card-label">Projeção ({horizonte} meses)</span>
            <InfoTip
              texto={`Saldo acumulado estimado daqui a ${horizonte} meses somando seu salário e descontando dívidas e despesas fixas.`}
            />
          </div>
          <strong
            className={`card-value ${saldoProjetadoHorizonte >= 0 ? 'positive' : 'negative'}`}
          >
            {formatarMoeda(saldoProjetadoHorizonte)}
          </strong>
          {salarioConfig ? (
            <span className="card-sub">
              {analise.totalFixasMensal > 0
                ? `Salário ${formatarMoeda(salarioConfig.valor)} − fixas ${formatarMoeda(analise.totalFixasMensal)}/mês`
                : `Salário ${formatarMoeda(salarioConfig.valor)}/mês`}
            </span>
          ) : (
            <button
              type="button"
              className="btn-link stats-inline-cta"
              onClick={onConfigurarSalario}
            >
              + Configurar salário fixo
            </button>
          )}
        </div>
      </section>

      {/* CAMADA 2: Card Protagonista (1 gráfico por vez + tooltip flutuante sobre o gráfico) */}
      <section className="panel stats-hero-chart">
        <div className="stats-hero-header">
          <div className="title-with-tip">
            <h2>
              {modoGrafico === 'curva' ? 'Saldo × Dívidas' : 'Fluxo mensal'}
            </h2>
            <InfoTip
              alinhamento="left"
              texto={
                modoGrafico === 'curva'
                  ? 'Acompanhe seu saldo subindo conforme o salário entra e suas dívidas caem. Passe o mouse sobre qualquer mês para ver o detalhe completo.'
                  : 'Compare quanto já entrou, o previsto para entrar e o que vai sair em cada mês.'
              }
            />
          </div>

          <div className="stats-hero-controls">
            {/* Alternador Curva | Barras */}
            <div className="period-segmented small" role="group" aria-label="Tipo de gráfico">
              <button
                type="button"
                className={modoGrafico === 'curva' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => {
                  setModoGrafico('curva');
                  setMesHoverIdx(null);
                  setMesFixoIdx(null);
                }}
              >
                Curva
              </button>
              <button
                type="button"
                className={modoGrafico === 'barras' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => {
                  setModoGrafico('barras');
                  setMesHoverIdx(null);
                  setMesFixoIdx(null);
                }}
              >
                Barras
              </button>
            </div>

            {/* Horizonte 6m | 12m */}
            <div className="period-segmented small" role="group" aria-label="Horizonte de projeção">
              <button
                type="button"
                className={horizonte === 6 ? 'seg-btn active' : 'seg-btn'}
                onClick={() => trocarHorizonte(6)}
              >
                6m
              </button>
              <button
                type="button"
                className={horizonte === 12 ? 'seg-btn active' : 'seg-btn'}
                onClick={() => trocarHorizonte(12)}
              >
                12m
              </button>
            </div>

            {/* Filtros de série do modo ativo */}
            <div className="stats-filter-bar" role="group" aria-label="Filtrar séries visíveis">
              {modoGrafico === 'curva' ? (
                <>
                  <button
                    type="button"
                    className={
                      filtrosLinha.saldo
                        ? 'stats-filter-chip active jaEntrou'
                        : 'stats-filter-chip'
                    }
                    aria-pressed={filtrosLinha.saldo}
                    onClick={() => alternarFiltroLinha('saldo')}
                  >
                    <i
                      className="legend-dot"
                      style={{ backgroundColor: '#10b981' }}
                      aria-hidden="true"
                    />
                    <span>Saldo</span>
                  </button>
                  <button
                    type="button"
                    className={
                      filtrosLinha.divida
                        ? 'stats-filter-chip active vaiSair'
                        : 'stats-filter-chip'
                    }
                    aria-pressed={filtrosLinha.divida}
                    onClick={() => alternarFiltroLinha('divida')}
                  >
                    <i
                      className="legend-dot"
                      style={{ backgroundColor: '#e05a63' }}
                      aria-hidden="true"
                    />
                    <span>Dívidas</span>
                  </button>
                </>
              ) : (
                SERIES_BARRAS.map((serie) => {
                  const ativo = filtrosBarras[serie.id];
                  return (
                    <button
                      key={serie.id}
                      type="button"
                      className={
                        ativo ? `stats-filter-chip active ${serie.id}` : 'stats-filter-chip'
                      }
                      aria-pressed={ativo}
                      onClick={() => alternarFiltroBarras(serie.id)}
                    >
                      <i
                        className="legend-dot"
                        style={{ backgroundColor: serie.cor }}
                        aria-hidden="true"
                      />
                      <span>{serie.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Palco do gráfico + Tooltip flutuante integrado */}
        <div
          className="stats-chart-stage"
          onMouseLeave={() => setMesHoverIdx(null)}
        >
          {modoGrafico === 'curva' ? (
            <div className="svg-scroll">
              <svg
                viewBox={`0 0 ${svgW} ${svgH}`}
                className="line-chart-svg stats-hero-svg"
                role="img"
                aria-label={`Gráfico de evolução do saldo acumulado e dívida restante nos próximos ${horizonte} meses`}
              >
                <defs>
                  <linearGradient id="saldoAreaGradClean" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                  </linearGradient>
                  <linearGradient id="dividaAreaGradClean" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#e05a63" stopOpacity="0.16" />
                    <stop offset="100%" stopColor="#e05a63" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Linhas horizontais de grade */}
                {[0, 0.33, 0.67, 1].map((t) => {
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
                        strokeDasharray="3 4"
                      />
                      <text x={padX - 10} y={y + 4} textAnchor="end" className="svg-axis-label">
                        {formatarMoedaCurta(val)}
                      </text>
                    </g>
                  );
                })}

                {/* Marcador do mês em que a dívida zera */}
                {pontoQuitacao && (
                  <g className="svg-payoff-marker">
                    <line
                      x1={pontoQuitacao.x}
                      y1={padTop}
                      x2={pontoQuitacao.x}
                      y2={baseY}
                      stroke="#10b981"
                      strokeOpacity="0.45"
                      strokeDasharray="4 4"
                    />
                    <text
                      x={
                        pontoQuitacao.idx >= pontosLinha.length - 2
                          ? pontoQuitacao.x - 8
                          : pontoQuitacao.x + 8
                      }
                      y={padTop + 12}
                      textAnchor={
                        pontoQuitacao.idx >= pontosLinha.length - 2 ? 'end' : 'start'
                      }
                      className="svg-payoff-label"
                    >
                      ✓ Livre de dívidas
                    </text>
                  </g>
                )}

                {/* Linha guia vertical no mês sob o mouse / clicado */}
                {idxTooltip !== null && pontosLinha[idxTooltip] && (
                  <line
                    x1={pontosLinha[idxTooltip].x}
                    y1={padTop}
                    x2={pontosLinha[idxTooltip].x}
                    y2={baseY}
                    stroke="var(--primary)"
                    strokeOpacity="0.45"
                    strokeWidth="1.5"
                    strokeDasharray="3 3"
                  />
                )}

                {/* Área e linha: Dívida restante */}
                {filtrosLinha.divida && (
                  <>
                    <path d={pathAreaDivida} fill="url(#dividaAreaGradClean)" />
                    <path
                      d={pathDivida}
                      fill="none"
                      stroke="#e05a63"
                      strokeWidth="2.6"
                      strokeDasharray="6 4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </>
                )}

                {/* Área e linha: Saldo acumulado */}
                {filtrosLinha.saldo && (
                  <>
                    <path d={pathAreaSaldo} fill="url(#saldoAreaGradClean)" />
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
                  const ativo = p.idx === idxTooltip;
                  const larguraCol = plotW / Math.max(1, pontosLinha.length - 1);
                  return (
                    <g
                      key={p.iso}
                      className="svg-point-group"
                      tabIndex={0}
                      role="button"
                      aria-label={`${p.completo}: saldo acumulado ${formatarMoeda(p.saldoAcumulado)}, dívida restante ${formatarMoeda(p.dividaRestante)}`}
                      onMouseEnter={() => setMesHoverIdx(p.idx)}
                      onFocus={() => setMesHoverIdx(p.idx)}
                      onBlur={() => setMesHoverIdx((atual) => (atual === p.idx ? null : atual))}
                      onClick={() =>
                        setMesFixoIdx((atual) => (atual === p.idx ? null : p.idx))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setMesFixoIdx((atual) => (atual === p.idx ? null : p.idx));
                        }
                      }}
                    >
                      <rect
                        x={p.x - larguraCol / 2}
                        y={padTop}
                        width={larguraCol}
                        height={plotH + padBottom}
                        fill="transparent"
                      />

                      {filtrosLinha.divida && (
                        <circle
                          cx={p.x}
                          cy={p.yDivida}
                          r={ativo ? 6 : 3.5}
                          fill="#e05a63"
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
                        y={svgH - 12}
                        textAnchor="middle"
                        className={
                          ativo || p.ehMesAtual ? 'svg-axis-label active' : 'svg-axis-label'
                        }
                      >
                        {p.curto}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          ) : (
            <>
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

                  <div
                    className="columns-chart"
                    style={{
                      gridTemplateColumns: `repeat(${mesesVisiveis.length}, minmax(46px, 1fr))`,
                    }}
                  >
                    {mesesVisiveis.map((m, idx) => {
                      const ativo = idx === idxTooltip;
                      const larguraBarra =
                        seriesBarrasAtivas.length === 1
                          ? 24
                          : seriesBarrasAtivas.length === 2
                            ? 15
                            : 11;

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
                          onMouseEnter={() => setMesHoverIdx(idx)}
                          onFocus={() => setMesHoverIdx(idx)}
                          onClick={() =>
                            setMesFixoIdx((atual) => (atual === idx ? null : idx))
                          }
                          aria-pressed={ativo}
                        >
                          <div className="col-bars">
                            {seriesBarrasAtivas.map((serie) => {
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
                <span className="chart-totals-caption">
                  Soma ({horizonte} meses):
                </span>
                {filtrosBarras.jaEntrou && (
                  <span className="chart-total-pill recebido">
                    Já entrou: <strong>{formatarMoeda(totaisBarrasHorizonte.jaEntrou)}</strong>
                  </span>
                )}
                {filtrosBarras.previstoEntrar && (
                  <span className="chart-total-pill previsto">
                    Previsto:{' '}
                    <strong>{formatarMoeda(totaisBarrasHorizonte.previstoEntrar)}</strong>
                  </span>
                )}
                {filtrosBarras.vaiSair && (
                  <span className="chart-total-pill sair">
                    Vai sair: <strong>{formatarMoeda(totaisBarrasHorizonte.vaiSair)}</strong>
                  </span>
                )}
              </div>
            </>
          )}

          {/* Tooltip flutuante direto sobre o ponto do gráfico */}
          {mesTooltip && (
            <div
              className={`stats-hover-tooltip ${flipEsquerda ? 'flip-left' : 'flip-right'}`}
              style={{ left: `${pctXTooltip}%` }}
              role="status"
              aria-live="polite"
            >
              <div className="stats-tooltip-head">
                <strong>{mesTooltip.completo}</strong>
                {mesTooltip.ehMesAtual ? (
                  <span className="stats-tooltip-badge atual">Atual</span>
                ) : analise.indiceQuitacao === idxTooltip ? (
                  <span className="stats-tooltip-badge quitado">Quitado</span>
                ) : null}
              </div>

              <div className="stats-tooltip-hero">
                <div>
                  <span>Saldo acumulado</span>
                  <strong
                    className={
                      mesTooltip.saldoAcumulado >= 0 ? 'positive' : 'negative'
                    }
                  >
                    {formatarMoeda(mesTooltip.saldoAcumulado)}
                  </strong>
                </div>
                <div>
                  <span>Dívida restante</span>
                  <strong
                    className={
                      mesTooltip.dividaRestante > 0 ? 'negative' : 'positive'
                    }
                  >
                    {formatarMoeda(mesTooltip.dividaRestante)}
                  </strong>
                </div>
              </div>

              <div className="stats-tooltip-rows">
                {mesTooltip.entradasRecebidasMes > 0 && (
                  <div className="stats-tooltip-row">
                    <span>Já entrou</span>
                    <strong className="positive">
                      + {formatarMoeda(mesTooltip.entradasRecebidasMes)}
                    </strong>
                  </div>
                )}

                {(mesTooltip.entradasPrevistasMes > 0 ||
                  mesTooltip.entradasRecebidasMes === 0) && (
                  <div className="stats-tooltip-row">
                    <span>Previsto entrar</span>
                    <strong className="info">
                      + {formatarMoeda(mesTooltip.entradasPrevistasMes)}
                    </strong>
                  </div>
                )}

                {mesTooltip.saidasPagasMes > 0 && (
                  <div className="stats-tooltip-row">
                    <span>Já saiu</span>
                    <strong className="negative">
                      − {formatarMoeda(mesTooltip.saidasPagasMes)}
                    </strong>
                  </div>
                )}

                <div className="stats-tooltip-row">
                  <span>
                    {mesTooltip.fixasPrevistasMes > 0
                      ? 'Vai sair (dívidas + fixas)'
                      : 'Vai sair'}
                  </span>
                  <strong className="negative">
                    − {formatarMoeda(mesTooltip.saidasPrevistasMes)}
                  </strong>
                </div>

                <div className="stats-tooltip-row total">
                  <span>Balanço do mês</span>
                  <strong
                    className={mesTooltip.sobraMes >= 0 ? 'positive' : 'negative'}
                  >
                    {mesTooltip.sobraMes >= 0 ? '+' : '−'}{' '}
                    {formatarMoeda(Math.abs(mesTooltip.sobraMes))}
                  </strong>
                </div>
              </div>
            </div>
          )}
        </div>

        <p className="stats-chart-hint">
          {mesFixoIdx !== null
            ? 'Mês fixado — clique novamente no ponto para soltar.'
            : 'Passe o mouse ou toque em qualquer mês para inspecionar entradas, saídas, saldo e dívidas.'}
        </p>
      </section>

      {/* CAMADA 3: Dois Cards Lado a Lado (Comprometimento + Por Categoria) */}
      <div className="stats-bottom-grid">
        {/* Esquerda: Comprometimento mensal */}
        <section className="panel stats-support-card">
          <div className="stats-support-header">
            <div className="title-with-tip">
              <h2>Comprometimento do mês</h2>
              <InfoTip
                alinhamento="left"
                texto="Quanto da sua renda deste mês já está comprometido com despesas fixas ativas e parcelas de dívidas."
              />
            </div>
            {comp.temRendaBase && (
              <span className="stats-base-chip">
                Base: {formatarMoeda(comp.rendaBase)}
              </span>
            )}
          </div>

          {!comp.temRendaBase ? (
            <div className="stats-empty-block">
              <p>
                Cadastre seu <strong>salário fixo</strong> ou uma entrada neste mês para acompanhar quanto da sua renda já está comprometido.
              </p>
              <button
                type="button"
                className="btn-small-primary"
                onClick={onConfigurarSalario}
              >
                + Adicionar salário fixo
              </button>
            </div>
          ) : (
            <div className="commit-body">
              <div className="commit-headline">
                <strong
                  className={`commit-pct ${
                    comp.pctComprometido > 80
                      ? 'negative'
                      : comp.pctComprometido > 55
                        ? 'warning'
                        : 'positive'
                  }`}
                >
                  {comp.pctComprometido}%
                </strong>
                <span>da renda comprometida com fixas e dívidas</span>
              </div>

              <div className="commit-bar" aria-label="Distribuição do comprometimento mensal">
                {larguraFixas > 0 && (
                  <div
                    className="commit-seg fixas"
                    style={{ width: `${larguraFixas}%` }}
                    title={`Despesas fixas: ${formatarMoeda(comp.fixasMes)} (${comp.pctFixas}%)`}
                  />
                )}
                {larguraDividas > 0 && (
                  <div
                    className="commit-seg dividas"
                    style={{ width: `${larguraDividas}%` }}
                    title={`Dívidas do mês: ${formatarMoeda(comp.dividasMes)} (${comp.pctDividas}%)`}
                  />
                )}
                {larguraLivre > 0 && (
                  <div
                    className="commit-seg livre"
                    style={{ width: `${larguraLivre}%` }}
                    title={`Sobra livre: ${formatarMoeda(Math.max(0, comp.livre))}`}
                  />
                )}
              </div>

              <ul className="commit-rows">
                <li>
                  <span className="commit-row-label">
                    <i className="legend-dot" style={{ backgroundColor: '#3b82f6' }} />
                    Despesas fixas ativas
                  </span>
                  <strong>
                    {formatarMoeda(comp.fixasMes)}
                    <small>{comp.pctFixas}%</small>
                  </strong>
                </li>
                <li>
                  <span className="commit-row-label">
                    <i className="legend-dot" style={{ backgroundColor: '#e05a63' }} />
                    Dívidas em {mesAtualDados?.curto || 'este mês'}
                  </span>
                  <strong>
                    {formatarMoeda(comp.dividasMes)}
                    <small>{comp.pctDividas}%</small>
                  </strong>
                </li>
                <li className="livre-row">
                  <span className="commit-row-label">
                    <i className="legend-dot" style={{ backgroundColor: '#10b981' }} />
                    Sobra livre estimada
                  </span>
                  <strong className={comp.livre >= 0 ? 'positive' : 'negative'}>
                    {formatarMoeda(comp.livre)}
                  </strong>
                </li>
              </ul>
            </div>
          )}
        </section>

        {/* Direita: Por categoria (paleta editorial sóbria + Top 5 expansível) */}
        <section className="panel stats-support-card">
          <div className="stats-support-header">
            <div className="title-with-tip">
              <h2>Onde vai seu dinheiro</h2>
              <InfoTip
                alinhamento="left"
                texto="Total de saídas e dívidas agrupados por categoria."
              />
            </div>

            <div className="period-segmented small">
              <button
                type="button"
                className={escopoCategorias === 'geral' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => {
                  setEscopoCategorias('geral');
                  setMostrarTodasCats(false);
                }}
              >
                Tudo
              </button>
              <button
                type="button"
                className={escopoCategorias === 'mes_atual' ? 'seg-btn active' : 'seg-btn'}
                onClick={() => {
                  setEscopoCategorias('mes_atual');
                  setMostrarTodasCats(false);
                }}
              >
                {mesAtualDados?.curto || 'Mês'}
              </button>
            </div>
          </div>

          {categoriasBase.length === 0 ? (
            <p className="empty-state">
              {escopoCategorias === 'mes_atual'
                ? 'Nenhuma saída ou dívida registrada neste mês.'
                : 'Nenhuma saída ou dívida registrada ainda.'}
            </p>
          ) : (
            <>
              <div className="stats-bars clean">
                {categoriasVisiveis.map((cat, idx) => {
                  const pctBarra = Math.max(4, (cat.valor / maxCategoria) * 100);
                  const pctTotal =
                    totalCategorias > 0
                      ? Math.round((cat.valor / totalCategorias) * 100)
                      : 0;
                  const cor = corEditorial(idx);

                  return (
                    <div key={cat.categoria} className="stat-bar-row">
                      <div className="stat-bar-top">
                        <span className="stat-cat-label">
                          <i className="legend-dot" style={{ backgroundColor: cor }} />
                          {cat.categoria}
                        </span>
                        <span className="stat-cat-value">
                          <strong>{formatarMoeda(cat.valor)}</strong>
                          <span className="stat-cat-pct">{pctTotal}%</span>
                        </span>
                      </div>
                      <div className="stat-bar-track thin">
                        <div
                          className="stat-bar-fill"
                          style={{ width: `${pctBarra}%`, background: cor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {categoriasBase.length > 5 && (
                <button
                  type="button"
                  className="btn-link stats-show-more"
                  onClick={() => setMostrarTodasCats((v) => !v)}
                >
                  {mostrarTodasCats
                    ? 'Mostrar menos'
                    : `Ver todas as categorias (${categoriasBase.length})`}
                </button>
              )}
            </>
          )}
        </section>
      </div>
        </div>
      )}
    </div>
  );
}
