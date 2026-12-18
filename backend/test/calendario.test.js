import test from 'node:test';
import assert from 'node:assert/strict';
import { ordenarItensCalendario } from '../../frontend/src/utils/calendario.js';

test('Calendário (modo geral, mês atual): ordena de hoje descendo até o dia 1º, com futuros do mês abaixo', () => {
  const itens = [
    { id: 1, titulo: 'Dia 1', data: '2026-12-01' },
    { id: 2, titulo: 'Dia 4', data: '2026-12-04' },
    { id: 3, titulo: 'Dia 18 primeiro', data: '2026-12-18' },
    { id: 4, titulo: 'Dia 18 segundo', data: '2026-12-18' },
    { id: 5, titulo: 'Futuro dia 25', data: '2026-12-25' },
    { id: 6, titulo: 'Futuro dia 20', data: '2026-12-20' },
  ];

  const ordenados = ordenarItensCalendario(itens, {
    ehGeral: true,
    mesVisivel: '2026-12',
    hoje: '2026-12-18',
  });

  assert.deepEqual(
    ordenados.map((i) => i.id),
    [4, 3, 2, 1, 6, 5]
  );
});

test('Calendário: meses passados ficam decrescentes, meses futuros e modo dívidas ficam crescentes', () => {
  const passado = [
    { id: 1, data: '2026-11-02' },
    { id: 2, data: '2026-11-28' },
  ];
  assert.deepEqual(
    ordenarItensCalendario(passado, {
      ehGeral: true,
      mesVisivel: '2026-11',
      hoje: '2026-12-18',
    }).map((i) => i.id),
    [2, 1]
  );

  const futuro = [
    { id: 10, data: '2027-01-20' },
    { id: 11, data: '2027-01-05' },
  ];
  assert.deepEqual(
    ordenarItensCalendario(futuro, {
      ehGeral: true,
      mesVisivel: '2027-01',
      hoje: '2026-12-18',
    }).map((i) => i.id),
    [11, 10]
  );

  const dividas = [
    { id: 20, data: '2026-12-18' },
    { id: 21, data: '2026-12-02' },
  ];
  assert.deepEqual(
    ordenarItensCalendario(dividas, {
      ehGeral: false,
      mesVisivel: '2026-12',
      hoje: '2026-12-18',
    }).map((i) => i.id),
    [21, 20]
  );
});
