import test from 'node:test';
import assert from 'node:assert/strict';
import { calcularAnaliseEstatisticas } from '../../frontend/src/utils/estatisticas.js';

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
