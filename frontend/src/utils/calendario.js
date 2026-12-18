/**
 * Ordena os lançamentos exibidos na lateral "Ver mês todo" do calendário:
 * - No modo geral (Calendário do mês):
 *   - Mês atual: começa da data de hoje descendo até o dia 1º (mais recentes primeiro),
 *     com eventuais lançamentos futuros do mesmo mês logo abaixo em ordem crescente.
 *   - Meses passados: do último dia para o dia 1º (decrescente).
 *   - Meses futuros: do dia 1º em diante (crescente).
 * - No modo dívidas (Calendário de vencimentos): ordem crescente de vencimento.
 */
export function ordenarItensCalendario(
  itens = [],
  { ehGeral = true, mesVisivel = '', hoje = '' } = {}
) {
  const copia = [...itens];

  if (!ehGeral) {
    return copia.sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
  }

  const mesAtual = hoje ? hoje.slice(0, 7) : '';

  if (mesVisivel && mesAtual && mesVisivel === mesAtual) {
    const ateHoje = copia
      .filter((item) => item.data <= hoje)
      .sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
    const futurosNoMes = copia
      .filter((item) => item.data > hoje)
      .sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
    return [...ateHoje, ...futurosNoMes];
  }

  if (mesVisivel && mesAtual && mesVisivel > mesAtual) {
    return copia.sort((a, b) => a.data.localeCompare(b.data) || a.id - b.id);
  }

  return copia.sort((a, b) => b.data.localeCompare(a.data) || b.id - a.id);
}
