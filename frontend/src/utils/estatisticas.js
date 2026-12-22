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

const DIAS_SEMANA_CURTOS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const DIAS_SEMANA_COMPLETOS = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

function arredondar2(valor) {
  return Math.round((Number(valor) || 0) * 100) / 100;
}

export function moverMesIso(mesIso, delta) {
  const [ano, mes] = String(mesIso || '').split('-').map(Number);
  if (!Number.isFinite(ano) || !Number.isFinite(mes)) return '';
  const total = ano * 12 + (mes - 1) + delta;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  return `${novoAno}-${String(novoMes).padStart(2, '0')}`;
}

export function formatarMesIsoLabel(mesIso) {
  const [ano, mes] = String(mesIso || '').split('-').map(Number);
  if (!Number.isFinite(ano) || !Number.isFinite(mes) || mes < 1 || mes > 12) {
    return { curto: '', completo: '' };
  }
  return {
    curto: `${NOMES_MESES_CURTOS[mes - 1]}/${String(ano).slice(2)}`,
    completo: `${NOMES_MESES_COMPLETOS[mes - 1]} de ${ano}`,
  };
}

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

/**
 * Calcula estatísticas detalhadas de um único mês (gastos dia a dia, entradas,
 * maior setor, média diária, dia de pico, dias sem gastar e comparativo com o mês anterior).
 */
export function calcularEstatisticasMes({
  lancamentosTodos = [],
  mesIso = '',
  categoriaFiltro = null,
  dataReferencia = new Date(),
} = {}) {
  const anoHoje = dataReferencia.getFullYear();
  const mesHoje = dataReferencia.getMonth() + 1;
  const diaHoje = dataReferencia.getDate();
  const mesAtualStr = `${anoHoje}-${String(mesHoje).padStart(2, '0')}`;
  const hojeIso = `${mesAtualStr}-${String(diaHoje).padStart(2, '0')}`;

  const mesAlvoValido = /^\d{4}-\d{2}$/.test(String(mesIso || ''))
    ? String(mesIso)
    : mesAtualStr;
  const [ano, mesNum] = mesAlvoValido.split('-').map(Number);
  const qtdDias = new Date(ano, mesNum, 0).getDate();
  const mesAnteriorIso = moverMesIso(mesAlvoValido, -1);
  const labelMes = formatarMesIsoLabel(mesAlvoValido);
  const labelAnterior = formatarMesIsoLabel(mesAnteriorIso);

  const dias = [];
  const mapaDias = {};

  for (let d = 1; d <= qtdDias; d++) {
    const diaStr = String(d).padStart(2, '0');
    const mesStr = String(mesNum).padStart(2, '0');
    const iso = `${ano}-${mesStr}-${diaStr}`;
    const diaSemanaIdx = new Date(ano, mesNum - 1, d).getDay();

    const objDia = {
      iso,
      dia: d,
      diaFormatado: diaStr,
      diaMes: `${diaStr}/${mesStr}`,
      diaSemanaCurto: DIAS_SEMANA_CURTOS[diaSemanaIdx],
      diaSemanaCompleto: DIAS_SEMANA_COMPLETOS[diaSemanaIdx],
      ehHoje: iso === hojeIso,
      ehFuturo: iso > hojeIso,
      gastoTotal: 0,
      gastoPago: 0,
      gastoPendente: 0,
      gastoGrafico: 0,
      entradasTotal: 0,
      entradasRecebidas: 0,
      entradasPendentes: 0,
      itens: [],
      itensGrafico: [],
    };
    dias.push(objDia);
    mapaDias[iso] = objDia;
  }

  let totalGasto = 0;
  let totalGastoPago = 0;
  let totalGastoPendente = 0;
  let totalSaidas = 0;
  let totalDividas = 0;
  let qtdGastos = 0;
  let totalGastoGrafico = 0;

  let totalEntradas = 0;
  let totalEntradasRecebidas = 0;
  let totalEntradasPendentes = 0;
  let qtdEntradas = 0;

  let totalGastoMesAnterior = 0;
  let maiorLancamento = null;
  let temGastoFuturoNoMes = false;

  const mapaCategorias = {};

  for (const item of lancamentosTodos) {
    if (!item?.data) continue;
    const mesItem = item.data.slice(0, 7);
    const val = Number(item.valor) || 0;
    const ehGasto = item.tipo === 'saida' || item.tipo === 'divida';

    if (mesItem === mesAnteriorIso && ehGasto) {
      totalGastoMesAnterior += val;
      continue;
    }

    if (mesItem !== mesAlvoValido) continue;

    const bucket = mapaDias[item.data];
    if (!bucket) continue;

    if (item.tipo === 'entrada') {
      totalEntradas += val;
      qtdEntradas += 1;
      bucket.entradasTotal += val;
      if (item.status === 'pago') {
        totalEntradasRecebidas += val;
        bucket.entradasRecebidas += val;
      } else {
        totalEntradasPendentes += val;
        bucket.entradasPendentes += val;
      }
      bucket.itens.push(item);
      if (!categoriaFiltro) {
        bucket.itensGrafico.push(item);
      }
    } else if (ehGasto) {
      const cat = item.categoria || 'Geral';
      totalGasto += val;
      qtdGastos += 1;
      bucket.gastoTotal += val;

      if (item.data > hojeIso) {
        temGastoFuturoNoMes = true;
      }

      if (item.status === 'pago') {
        totalGastoPago += val;
        bucket.gastoPago += val;
      } else {
        totalGastoPendente += val;
        bucket.gastoPendente += val;
      }

      if (item.tipo === 'divida') {
        totalDividas += val;
      } else {
        totalSaidas += val;
      }

      if (!mapaCategorias[cat]) {
        mapaCategorias[cat] = { categoria: cat, valor: 0, quantidade: 0 };
      }
      mapaCategorias[cat].valor += val;
      mapaCategorias[cat].quantidade += 1;

      if (!maiorLancamento || val > (Number(maiorLancamento.valor) || 0)) {
        maiorLancamento = item;
      }

      bucket.itens.push(item);

      if (!categoriaFiltro || cat === categoriaFiltro) {
        totalGastoGrafico += val;
        bucket.gastoGrafico += val;
        bucket.itensGrafico.push(item);
      }
    }
  }

  let maxGastoDia = 0;
  let diaPico = null;
  let maxGastoDiaGrafico = 0;
  let diaPicoGrafico = null;
  let diasComGasto = 0;
  let diasSemGasto = 0;
  const diasAvaliadosSemGasto =
    mesAlvoValido === mesAtualStr ? Math.min(diaHoje, qtdDias) : qtdDias;

  const ordenarItensDia = (lista) =>
    [...lista].sort((a, b) => {
      const diffVal = (Number(b.valor) || 0) - (Number(a.valor) || 0);
      if (diffVal !== 0) return diffVal;
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });

  for (const d of dias) {
    d.gastoTotal = arredondar2(d.gastoTotal);
    d.gastoPago = arredondar2(d.gastoPago);
    d.gastoPendente = arredondar2(d.gastoPendente);
    d.gastoGrafico = arredondar2(d.gastoGrafico);
    d.entradasTotal = arredondar2(d.entradasTotal);
    d.entradasRecebidas = arredondar2(d.entradasRecebidas);
    d.entradasPendentes = arredondar2(d.entradasPendentes);
    d.itens = ordenarItensDia(d.itens);
    d.itensGrafico = ordenarItensDia(d.itensGrafico);

    if (d.gastoTotal > 0) {
      diasComGasto += 1;
      if (d.gastoTotal > maxGastoDia) {
        maxGastoDia = d.gastoTotal;
        diaPico = d;
      }
    }

    if (d.gastoGrafico > 0 && d.gastoGrafico > maxGastoDiaGrafico) {
      maxGastoDiaGrafico = d.gastoGrafico;
      diaPicoGrafico = d;
    }

    if (d.dia <= diasAvaliadosSemGasto && d.gastoTotal === 0) {
      diasSemGasto += 1;
    }
  }

  totalGasto = arredondar2(totalGasto);
  totalGastoPago = arredondar2(totalGastoPago);
  totalGastoPendente = arredondar2(totalGastoPendente);
  totalSaidas = arredondar2(totalSaidas);
  totalDividas = arredondar2(totalDividas);
  totalGastoGrafico = arredondar2(totalGastoGrafico);
  totalEntradas = arredondar2(totalEntradas);
  totalEntradasRecebidas = arredondar2(totalEntradasRecebidas);
  totalEntradasPendentes = arredondar2(totalEntradasPendentes);
  totalGastoMesAnterior = arredondar2(totalGastoMesAnterior);

  const diasBaseMedia =
    mesAlvoValido === mesAtualStr && !temGastoFuturoNoMes
      ? Math.max(1, diaHoje)
      : qtdDias;
  const mediaDiaria = arredondar2(totalGasto / diasBaseMedia);
  const mediaDiariaGrafico = arredondar2(totalGastoGrafico / diasBaseMedia);

  const balancoMes = arredondar2(totalEntradas - totalGasto);
  const taxaEconomia =
    totalEntradas > 0
      ? Math.round(((totalEntradas - totalGasto) / totalEntradas) * 100)
      : null;

  const categoriasMes = Object.values(mapaCategorias)
    .map((c) => ({
      categoria: c.categoria,
      valor: arredondar2(c.valor),
      quantidade: c.quantidade,
      percentual: totalGasto > 0 ? Math.round((c.valor / totalGasto) * 100) : 0,
    }))
    .sort((a, b) => b.valor - a.valor);

  const setorPrincipal = categoriasMes[0] || null;

  const diferencaAnterior = arredondar2(totalGasto - totalGastoMesAnterior);
  const variacaoPctAnterior =
    totalGastoMesAnterior > 0
      ? Math.round(((totalGasto - totalGastoMesAnterior) / totalGastoMesAnterior) * 100)
      : null;

  return {
    mesIso: mesAlvoValido,
    ehMesAtual: mesAlvoValido === mesAtualStr,
    mesAtualStr,
    labelCurto: labelMes.curto,
    labelCompleto: labelMes.completo,
    qtdDias,
    dias,
    totalGasto,
    totalGastoPago,
    totalGastoPendente,
    totalSaidas,
    totalDividas,
    qtdGastos,
    totalGastoGrafico,
    totalEntradas,
    totalEntradasRecebidas,
    totalEntradasPendentes,
    qtdEntradas,
    balancoMes,
    taxaEconomia,
    maxGastoDia,
    diaPico,
    maxGastoDiaGrafico,
    diaPicoGrafico,
    mediaDiaria,
    mediaDiariaGrafico,
    diasBaseMedia,
    diasComGasto,
    diasSemGasto,
    diasAvaliadosSemGasto,
    categoriasMes,
    setorPrincipal,
    maiorLancamento,
    comparativoAnterior: {
      mesIso: mesAnteriorIso,
      labelCurto: labelAnterior.curto,
      totalAnterior: totalGastoMesAnterior,
      diferenca: diferencaAnterior,
      variacaoPct: variacaoPctAnterior,
    },
  };
}
