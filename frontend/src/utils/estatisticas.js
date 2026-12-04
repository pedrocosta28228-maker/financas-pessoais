export const NOMES_MESES_CURTOS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];

export const NOMES_MESES_COMPLETOS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

function somarMesIso(anoBase, mesBase1a12, delta) {
  const total = anoBase * 12 + (mesBase1a12 - 1) + delta;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return {
    iso: `${ano}-${String(mes).padStart(2, '0')}`,
    curto: `${NOMES_MESES_CURTOS[mes - 1]}/${String(ano).slice(2)}`,
    completo: `${NOMES_MESES_COMPLETOS[mes - 1]} de ${ano}`,
  };
}

function normalizarTexto(texto) {
  return String(texto || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function despesaFixaJaLancadaNoMes(despesa, mesIso, lancamentosTodos) {
  const alvo = normalizarTexto(despesa.titulo);
  return lancamentosTodos.some(
    (l) =>
      l.tipo !== 'entrada' &&
      l.data?.slice(0, 7) === mesIso &&
      normalizarTexto(l.titulo) === alvo
  );
}

function pareceLancamentoSalario(item) {
  if (item.tipo !== 'entrada') return false;
  const cat = normalizarTexto(item.categoria);
  if (cat === 'salario') return true;
  const tit = normalizarTexto(item.titulo);
  return /\bsalario\b/.test(tit);
}

/**
 * Calcula a análise e projeção de 12 meses para a aba Estatísticas.
 * Separa claramente por mês:
 * - entradasRecebidasMes (já entrou no mês — ex.: salário real recebido acima/abaixo do fixo)
 * - entradasPrevistasMes (previsão do que ainda vai entrar — salário fixo futuro + entradas pendentes)
 * - saidasPagasMes (já saiu do saldo no mês)
 * - saidasPrevistasMes (o que ainda vai sair — dívidas pendentes + saídas pendentes + fixas previstas)
 */
export function calcularAnaliseEstatisticas({
  lancamentosTodos = [],
  resumoGeral = { saldoReal: 0, dividasPendentes: 0 },
  salarioConfig = null,
  despesasFixas = [],
  dataReferencia = new Date(),
} = {}) {
  const anoHoje = dataReferencia.getFullYear();
  const mesHoje = dataReferencia.getMonth() + 1;
  const diaHoje = dataReferencia.getDate();
  const mesAtualStr = `${anoHoje}-${String(mesHoje).padStart(2, '0')}`;

  const entradasRecebidasPorMes = {};
  const entradasPendentesPorMes = {};
  const saidasPagasPorMes = {};
  const dividasPorMes = {};
  const dividasTotaisPorMes = {};
  const outrasSaidasPorMes = {};
  const salarioRecebidoPorMes = {};
  const salarioPendentePorMes = {};

  let ultimaDataDividaPendente = null;

  for (const item of lancamentosTodos) {
    if (!item?.data) continue;
    const mesRef = item.data.slice(0, 7);
    const val = Number(item.valor) || 0;

    if (item.tipo === 'entrada') {
      if (item.status === 'pago') {
        entradasRecebidasPorMes[mesRef] = (entradasRecebidasPorMes[mesRef] || 0) + val;
        if (pareceLancamentoSalario(item)) {
          salarioRecebidoPorMes[mesRef] = true;
        }
      } else {
        entradasPendentesPorMes[mesRef] = (entradasPendentesPorMes[mesRef] || 0) + val;
        if (pareceLancamentoSalario(item)) {
          salarioPendentePorMes[mesRef] = true;
        }
      }
    } else {
      if (item.tipo === 'divida') {
        dividasTotaisPorMes[mesRef] = (dividasTotaisPorMes[mesRef] || 0) + val;
      }
      if (item.status === 'pendente') {
        if (item.tipo === 'divida') {
          dividasPorMes[mesRef] = (dividasPorMes[mesRef] || 0) + val;
          if (!ultimaDataDividaPendente || item.data > ultimaDataDividaPendente) {
            ultimaDataDividaPendente = item.data;
          }
        } else {
          outrasSaidasPorMes[mesRef] = (outrasSaidasPorMes[mesRef] || 0) + val;
        }
      } else if (item.descontar_saldo !== 0) {
        saidasPagasPorMes[mesRef] = (saidasPagasPorMes[mesRef] || 0) + val;
      }
    }
  }

  const despesasFixasAtivas = despesasFixas.filter((d) => d.ativa !== 0);
  const totalFixasMensal = despesasFixasAtivas.reduce((acc, d) => acc + (Number(d.valor) || 0), 0);

  const meses = [];
  let saldoAcumulado = Number(resumoGeral?.saldoReal) || 0;
  let dividaRestante = Number(resumoGeral?.dividasPendentes) || 0;

  for (let i = 0; i < 12; i++) {
    const m = somarMesIso(anoHoje, mesHoje, i);
    const entradasRecebidasMes = Math.round((entradasRecebidasPorMes[m.iso] || 0) * 100) / 100;
    const saidasPagasMes = Math.round((saidasPagasPorMes[m.iso] || 0) * 100) / 100;
    const dividasMes = Math.round((dividasPorMes[m.iso] || 0) * 100) / 100;
    const outrasSaidasMes = Math.round((outrasSaidasPorMes[m.iso] || 0) * 100) / 100;

    let fixasPrevistasMes = 0;
    for (const df of despesasFixasAtivas) {
      if (despesaFixaJaLancadaNoMes(df, m.iso, lancamentosTodos)) continue;
      if (m.iso > mesAtualStr || (m.iso === mesAtualStr && diaHoje <= df.dia_vencimento)) {
        fixasPrevistasMes += Number(df.valor) || 0;
      }
    }
    fixasPrevistasMes = Math.round(fixasPrevistasMes * 100) / 100;

    const saidasPrevistasMes =
      Math.round((dividasMes + outrasSaidasMes + fixasPrevistasMes) * 100) / 100;

    // Salário fixo previsto só entra se o usuário ainda não lançou salário (pago ou pendente) naquele mês
    let salarioPrevistoMes = 0;
    if (salarioConfig && !salarioRecebidoPorMes[m.iso] && !salarioPendentePorMes[m.iso]) {
      if (m.iso > mesAtualStr) {
        salarioPrevistoMes = Number(salarioConfig.valor) || 0;
      } else if (m.iso === mesAtualStr && diaHoje <= salarioConfig.diaPagamento) {
        salarioPrevistoMes = Number(salarioConfig.valor) || 0;
      }
    }
    salarioPrevistoMes = Math.round(salarioPrevistoMes * 100) / 100;

    const entradasPrevistasMes =
      Math.round((salarioPrevistoMes + (entradasPendentesPorMes[m.iso] || 0)) * 100) / 100;
    const totalEntradasMes =
      Math.round((entradasRecebidasMes + entradasPrevistasMes) * 100) / 100;
    const totalSaidasMes = Math.round((saidasPagasMes + saidasPrevistasMes) * 100) / 100;

    // Saldo acumulado parte do saldoReal (que já contém o que entrou e saiu pago);
    // portanto soma apenas o delta futuro (previsto entrar - vai sair).
    const deltaFuturoMes = Math.round((entradasPrevistasMes - saidasPrevistasMes) * 100) / 100;
    const balancoTotalMes = Math.round((totalEntradasMes - totalSaidasMes) * 100) / 100;

    saldoAcumulado = Math.round((saldoAcumulado + deltaFuturoMes) * 100) / 100;
    dividaRestante = Math.max(0, Math.round((dividaRestante - dividasMes) * 100) / 100);

    meses.push({
      ...m,
      ehMesAtual: i === 0,
      salarioPrevistoMes,
      entradasRecebidasMes,
      entradasPrevistasMes,
      totalEntradasMes,
      saidasPagasMes,
      dividasMes,
      outrasSaidasMes,
      fixasPrevistasMes,
      saidasPrevistasMes,
      totalSaidasMes,
      sobraMes: balancoTotalMes,
      deltaFuturoMes,
      saldoAcumulado,
      dividaRestante,
    });
  }

  let mesQuitacao = null;
  if (ultimaDataDividaPendente) {
    const [anoUlt, mesUlt] = ultimaDataDividaPendente.split('-').map(Number);
    const diffMeses = (anoUlt - anoHoje) * 12 + (mesUlt - mesHoje);
    mesQuitacao = {
      texto: `${NOMES_MESES_COMPLETOS[mesUlt - 1]} de ${anoUlt}`,
      mesesRestantes: Math.max(0, diffMeses),
    };
  }

  const mapaCategoriasGeral = {};
  const mapaCategoriasPorMes = {};
  for (const item of lancamentosTodos) {
    if (item.tipo === 'saida' || item.tipo === 'divida') {
      const val = Number(item.valor) || 0;
      const cat = item.categoria || 'Geral';
      mapaCategoriasGeral[cat] = (mapaCategoriasGeral[cat] || 0) + val;
      const mesRef = item.data?.slice(0, 7);
      if (mesRef) {
        if (!mapaCategoriasPorMes[mesRef]) mapaCategoriasPorMes[mesRef] = {};
        mapaCategoriasPorMes[mesRef][cat] = (mapaCategoriasPorMes[mesRef][cat] || 0) + val;
      }
    }
  }

  const ordenarCategorias = (mapa) =>
    Object.entries(mapa)
      .map(([categoria, valor]) => ({ categoria, valor: Math.round(valor * 100) / 100 }))
      .sort((a, b) => b.valor - a.valor);

  const categorias = ordenarCategorias(mapaCategoriasGeral);
  const categoriasPorMes = {};
  for (const [mesIso, mapa] of Object.entries(mapaCategoriasPorMes)) {
    categoriasPorMes[mesIso] = ordenarCategorias(mapa);
  }

  const totais12Meses = meses.reduce(
    (acc, m) => {
      acc.jaEntrou += m.entradasRecebidasMes;
      acc.previstoEntrar += m.entradasPrevistasMes;
      acc.vaiSair += m.saidasPrevistasMes;
      acc.jaSaiu += m.saidasPagasMes;
      return acc;
    },
    { jaEntrou: 0, previstoEntrar: 0, vaiSair: 0, jaSaiu: 0 }
  );

  // Índice do primeiro mês em que a dívida pendente chega a zero (quando existem dívidas)
  const dividaInicial = Number(resumoGeral?.dividasPendentes) || 0;
  let indiceQuitacao = null;
  if (dividaInicial > 0) {
    const idxZero = meses.findIndex((m) => m.dividaRestante <= 0);
    if (idxZero >= 0) indiceQuitacao = idxZero;
  }

  // Comprometimento estrutural do mês atual (Despesas fixas ativas + Dívidas do mês atual vs renda base)
  const mesAtualObj = meses[0];
  const rendaBase =
    mesAtualObj && mesAtualObj.totalEntradasMes > 0
      ? mesAtualObj.totalEntradasMes
      : Number(salarioConfig?.valor) || 0;
  const fixasMes = Math.round(totalFixasMensal * 100) / 100;
  const dividasMesAtual = Math.round((dividasTotaisPorMes[mesAtualStr] || 0) * 100) / 100;
  const totalComprometido = Math.round((fixasMes + dividasMesAtual) * 100) / 100;
  const livre = Math.round((rendaBase - totalComprometido) * 100) / 100;
  const pctFixas = rendaBase > 0 ? Math.round((fixasMes / rendaBase) * 100) : 0;
  const pctDividas = rendaBase > 0 ? Math.round((dividasMesAtual / rendaBase) * 100) : 0;
  const pctComprometido = rendaBase > 0 ? Math.round((totalComprometido / rendaBase) * 100) : 0;

  const comprometimentoAtual = {
    rendaBase: Math.round(rendaBase * 100) / 100,
    fixasMes,
    dividasMes: dividasMesAtual,
    totalComprometido,
    livre,
    pctFixas,
    pctDividas,
    pctComprometido,
    temRendaBase: rendaBase > 0,
  };

  return {
    mesAtualStr,
    meses,
    mesQuitacao,
    indiceQuitacao,
    comprometimentoAtual,
    totalFixasMensal: Math.round(totalFixasMensal * 100) / 100,
    saldoEm12Meses: meses[meses.length - 1]?.saldoAcumulado ?? (Number(resumoGeral?.saldoReal) || 0),
    totais12Meses,
    categorias,
    categoriasPorMes,
    maxCategoria: Math.max(...categorias.map((c) => c.valor), 1),
  };
}
