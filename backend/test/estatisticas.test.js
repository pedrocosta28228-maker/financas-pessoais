import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calcularAnaliseEstatisticas,
  calcularEstatisticasMes,
} from '../../frontend/src/utils/estatisticas.js';

test('Estatísticas: salário real maior que o previsto no mês atual aparece em Já entrou sem duplicar Previsto nem Saldo', () => {
  const lancamentos = [
    {
      id: 1,
      titulo: 'Salário de Dezembro',
      valor: 4500,
      tipo: 'entrada',
      categoria: 'Salário',
      data: '2026-12-04',
      status: 'pago',
    },
    {
      id: 2,
      titulo: 'Parcela Notebook (1/2)',
      valor: 600,
      tipo: 'divida',
      categoria: 'Parcelamento',
      data: '2026-12-15',
      status: 'pendente',
    },
    {
      id: 3,
      titulo: 'Parcela Notebook (2/2)',
      valor: 600,
      tipo: 'divida',
      categoria: 'Parcelamento',
      data: '2027-01-15',
      status: 'pendente',
    },
    {
      id: 4,
      titulo: 'Mercado',
      valor: 400,
      tipo: 'saida',
      categoria: 'Alimentação',
      data: '2026-12-03',
      status: 'pago',
      descontar_saldo: 1,
    },
  ];

  // saldoReal = 4500 - 400 = 4100; dividasPendentes = 1200
  const analise = calcularAnaliseEstatisticas({
    lancamentosTodos: lancamentos,
    resumoGeral: { saldoReal: 4100, dividasPendentes: 1200 },
    salarioConfig: { valor: 3200, diaPagamento: 5 },
    despesasFixas: [{ id: 10, titulo: 'Internet', valor: 100, dia_vencimento: 10, ativa: 1 }],
    dataReferencia: new Date(2026, 11, 4), // 04/12/2026
  });

  const dez = analise.meses[0];
  const jan = analise.meses[1];

  // Dezembro: salário real de R$ 4.500 aparece em entradasRecebidasMes ("Já entrou")!
  assert.equal(dez.iso, '2026-12');
  assert.equal(dez.entradasRecebidasMes, 4500);
  // Não duplica o salário fixo de R$ 3.200 em Dezembro
  assert.equal(dez.entradasPrevistasMes, 0);
  // Vai sair em Dezembro: 600 (dívida) + 100 (Internet dia 10 >= dia 4) = 700
  assert.equal(dez.saidasPrevistasMes, 700);
  assert.equal(dez.saidasPagasMes, 400);
  // Balanço real de Dezembro: 4500 - (400 + 700) = +3400
  assert.equal(dez.sobraMes, 3400);
  // Saldo acumulado fim de Dezembro: 4100 (já tem os 4500-400) + 0 - 700 = 3400 (sem duplicar!)
  assert.equal(dez.saldoAcumulado, 3400);
  assert.equal(dez.dividaRestante, 600);

  // Janeiro: salário previsto de R$ 3.200 aparece em entradasPrevistasMes ("Previsto entrar")
  assert.equal(jan.iso, '2027-01');
  assert.equal(jan.entradasRecebidasMes, 0);
  assert.equal(jan.entradasPrevistasMes, 3200);
  assert.equal(jan.saidasPrevistasMes, 700);
  assert.equal(jan.saldoAcumulado, 3400 + 3200 - 700);
  assert.equal(jan.dividaRestante, 0);

  // Categorias por mês funcionam para o filtro "Só Dez/26"
  assert.equal(analise.categoriasPorMes['2026-12'].length, 2);
  assert.equal(analise.totais12Meses.jaEntrou, 4500);
  assert.equal(analise.totais12Meses.previstoEntrar, 3200 * 11);
});

test('Estatísticas: detecta salário recebido mesmo quando categoria não for exatamente "Salário"', () => {
  const analise = calcularAnaliseEstatisticas({
    lancamentosTodos: [
      {
        id: 1,
        titulo: 'Salario Dezembro com bonus',
        valor: 5000,
        tipo: 'entrada',
        categoria: 'Geral',
        data: '2026-12-04',
        status: 'pago',
      },
    ],
    resumoGeral: { saldoReal: 5000, dividasPendentes: 0 },
    salarioConfig: { valor: 3000, diaPagamento: 5 },
    despesasFixas: [],
    dataReferencia: new Date(2026, 11, 4),
  });

  assert.equal(analise.meses[0].entradasRecebidasMes, 5000);
  assert.equal(analise.meses[0].entradasPrevistasMes, 0);
});

test('Estatísticas: calcula indiceQuitacao e comprometimentoAtual corretamente (com e sem dívidas/salário)', () => {
  // Cenário 1: dívida zera no mês 1 (Jan/27) e salário real de dez = 2000
  const analise = calcularAnaliseEstatisticas({
    lancamentosTodos: [
      {
        id: 1,
        titulo: 'Salário de Dezembro',
        valor: 2000,
        tipo: 'entrada',
        categoria: 'Salário',
        data: '2026-12-04',
        status: 'pago',
      },
      {
        id: 2,
        titulo: 'Parcela Celular (1/2)',
        valor: 300,
        tipo: 'divida',
        categoria: 'Parcelamento',
        data: '2026-12-10',
        status: 'pago',
        descontar_saldo: 1,
      },
      {
        id: 3,
        titulo: 'Parcela Celular (2/2)',
        valor: 300,
        tipo: 'divida',
        categoria: 'Parcelamento',
        data: '2027-01-10',
        status: 'pendente',
      },
      {
        id: 4,
        titulo: 'Internet',
        valor: 100,
        tipo: 'saida',
        categoria: 'Moradia',
        data: '2026-12-02',
        status: 'pago',
        descontar_saldo: 1,
      },
    ],
    resumoGeral: { saldoReal: 1600, dividasPendentes: 300 },
    salarioConfig: { valor: 1800, diaPagamento: 5 },
    despesasFixas: [
      { id: 10, titulo: 'Internet', valor: 100, dia_vencimento: 5, ativa: 1 },
      { id: 11, titulo: 'Academia', valor: 100, dia_vencimento: 15, ativa: 1 },
    ],
    dataReferencia: new Date(2026, 11, 4),
  });

  // Dívida pendente acaba em Jan/27 (idx 1)
  assert.equal(analise.indiceQuitacao, 1);

  // Comprometimento do mês atual: rendaBase = 2000, fixas = 200 (sem duplicar Internet já paga!), dívidas do mês = 300
  assert.equal(analise.comprometimentoAtual.rendaBase, 2000);
  assert.equal(analise.comprometimentoAtual.fixasMes, 200);
  assert.equal(analise.comprometimentoAtual.dividasMes, 300);
  assert.equal(analise.comprometimentoAtual.totalComprometido, 500);
  assert.equal(analise.comprometimentoAtual.pctComprometido, 25);
  assert.equal(analise.comprometimentoAtual.livre, 1500);

  // Cenário 2: sem dívidas e sem salário -> indiceQuitacao null e sem NaN
  const semNada = calcularAnaliseEstatisticas({
    lancamentosTodos: [],
    resumoGeral: { saldoReal: 500, dividasPendentes: 0 },
    salarioConfig: null,
    despesasFixas: [],
    dataReferencia: new Date(2026, 11, 4),
  });
  assert.equal(semNada.indiceQuitacao, null);
  assert.equal(semNada.comprometimentoAtual.rendaBase, 0);
  assert.equal(semNada.comprometimentoAtual.pctComprometido, 0);
});

test('Estatísticas do mês: agrupa gastos por dia, mantém dias sem gasto zerados e preserva entradas no detalhe do dia', () => {
  const lancamentos = [
    // Mês anterior (Nov/2026) para comparativo
    {
      id: 100,
      titulo: 'Mercado Novembro',
      valor: 500,
      tipo: 'saida',
      categoria: 'Alimentação',
      data: '2026-11-10',
      status: 'pago',
    },
    // Dezembro 2026
    {
      id: 1,
      titulo: 'Salário de Dezembro',
      valor: 2000,
      tipo: 'entrada',
      categoria: 'Salário',
      data: '2026-12-04',
      status: 'pago',
    },
    {
      id: 2,
      titulo: 'Almoço',
      valor: 40,
      tipo: 'saida',
      categoria: 'Alimentação',
      data: '2026-12-02',
      status: 'pago',
    },
    {
      id: 3,
      titulo: 'Supermercado',
      valor: 260,
      tipo: 'saida',
      categoria: 'Alimentação',
      data: '2026-12-10',
      status: 'pago',
    },
    {
      id: 4,
      titulo: 'Parcela Notebook (1/5)',
      valor: 150,
      tipo: 'divida',
      categoria: 'Parcelamento',
      data: '2026-12-10',
      status: 'pendente',
    },
  ];

  // Hoje = 22/12/2026
  const res = calcularEstatisticasMes({
    lancamentosTodos: lancamentos,
    mesIso: '2026-12',
    dataReferencia: new Date(2026, 11, 22),
  });

  assert.equal(res.qtdDias, 31);
  assert.equal(res.dias.length, 31);

  // Dia 01: nenhum gasto -> 0
  assert.equal(res.dias[0].gastoTotal, 0);
  assert.equal(res.dias[0].gastoGrafico, 0);

  // Dia 02: gastou R$ 40
  assert.equal(res.dias[1].gastoTotal, 40);

  // Dia 04: só teve entrada (salário) -> gasto continua 0 (barra não sobe), mas entrada está no detalhe do dia
  assert.equal(res.dias[3].gastoTotal, 0);
  assert.equal(res.dias[3].entradasTotal, 2000);
  assert.equal(res.dias[3].itens.length, 1);
  assert.equal(res.dias[3].itens[0].titulo, 'Salário de Dezembro');

  // Dia 10: gastou 260 + 150 = 410 (pico do mês), itens ordenados por valor desc
  assert.equal(res.dias[9].gastoTotal, 410);
  assert.equal(res.dias[9].gastoPago, 260);
  assert.equal(res.dias[9].gastoPendente, 150);
  assert.equal(res.dias[9].itens.length, 2);
  assert.equal(res.dias[9].itens[0].titulo, 'Supermercado');
  assert.equal(res.diaPico.iso, '2026-12-10');
  assert.equal(res.maxGastoDia, 410);

  // Totais e maior setor
  assert.equal(res.totalGasto, 450);
  assert.equal(res.totalSaidas, 300);
  assert.equal(res.totalDividas, 150);
  assert.equal(res.totalEntradas, 2000);
  assert.equal(res.balancoMes, 1550);
  assert.equal(res.taxaEconomia, 78);
  assert.equal(res.setorPrincipal.categoria, 'Alimentação');
  assert.equal(res.setorPrincipal.valor, 300);
  assert.equal(res.setorPrincipal.percentual, 67);
  assert.equal(res.maiorLancamento.titulo, 'Supermercado');

  // Dias sem gastar no mês atual avalia apenas até o dia de hoje (22 dias, 2 com gasto -> 20 sem gasto)
  assert.equal(res.diasAvaliadosSemGasto, 22);
  assert.equal(res.diasComGasto, 2);
  assert.equal(res.diasSemGasto, 20);

  // Comparativo com Nov/26 (gastou 450 vs 500 = -50 / -10%)
  assert.equal(res.comparativoAnterior.mesIso, '2026-11');
  assert.equal(res.comparativoAnterior.totalAnterior, 500);
  assert.equal(res.comparativoAnterior.diferenca, -50);
  assert.equal(res.comparativoAnterior.variacaoPct, -10);
});

test('Estatísticas do mês: filtro por setor e meses vazios/bissextos funcionam sem NaN', () => {
  const lancamentos = [
    {
      id: 1,
      titulo: 'Uber',
      valor: 35,
      tipo: 'saida',
      categoria: 'Transporte',
      data: '2027-01-05',
      status: 'pago',
    },
    {
      id: 2,
      titulo: 'Cinema',
      valor: 80,
      tipo: 'saida',
      categoria: 'Lazer',
      data: '2027-01-05',
      status: 'pago',
    },
    {
      id: 3,
      titulo: 'Mercado Dezembro',
      valor: 100,
      tipo: 'saida',
      categoria: 'Alimentação',
      data: '2026-12-20',
      status: 'pago',
    },
  ];

  // Janeiro 2027 filtrado por Transporte (cruza virada de ano no comparativo com Dez/26!)
  const filtrado = calcularEstatisticasMes({
    lancamentosTodos: lancamentos,
    mesIso: '2027-01',
    categoriaFiltro: 'Transporte',
    dataReferencia: new Date(2027, 0, 15),
  });

  assert.equal(filtrado.comparativoAnterior.mesIso, '2026-12');
  assert.equal(filtrado.comparativoAnterior.totalAnterior, 100);
  assert.equal(filtrado.totalGasto, 115); // KPIs do mês completos
  assert.equal(filtrado.totalGastoGrafico, 35); // Gráfico filtrado por Transporte
  assert.equal(filtrado.dias[4].gastoGrafico, 35);
  assert.equal(filtrado.dias[4].itensGrafico.length, 1);
  assert.equal(filtrado.dias[4].itensGrafico[0].titulo, 'Uber');

  // Fevereiro 2028 (ano bissexto, vazio)
  const vazio = calcularEstatisticasMes({
    lancamentosTodos: [],
    mesIso: '2028-02',
    dataReferencia: new Date(2026, 11, 22),
  });
  assert.equal(vazio.qtdDias, 29);
  assert.equal(vazio.totalGasto, 0);
  assert.equal(vazio.maxGastoDia, 0);
  assert.equal(vazio.mediaDiaria, 0);
  assert.equal(vazio.setorPrincipal, null);
  assert.equal(vazio.diaPico, null);
  assert.equal(vazio.comparativoAnterior.variacaoPct, null);
});
