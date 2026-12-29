// Exporta fichas, treinos feitos e pesos em um só arquivo CSV (abre no Excel e no Google Planilhas)
const colunas = ["Tipo", "Data", "Treino", "Exercício", "Grupo muscular", "Série", "Repetições", "Carga (kg)", "Peso corporal (kg)", "Descanso (s)", "Observações"];

function celula(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "number") return String(v).replace(".", ",");
  // Texto que começa com = + - @ seria lido como fórmula pela planilha
  const t = /^[=+\-@]/.test(v) ? `'${v}` : v;
  return /[";\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t;
}

export function montarCsv(treinos, sessoes, pesos, grupoDe) {
  const linhas = [colunas];
  for (const s of sessoes.filter((x) => x.fim)) {
    const data = new Date(s.inicio).toLocaleDateString("pt-BR");
    for (const ex of s.exercicios) ex.series.forEach((x, i) => {
      if (x.feita) linhas.push(["Treino feito", data, s.treinoNome, ex.nome, grupoDe(ex), i + 1, x.reps, x.carga, null, ex.descanso, ex.observacoes]);
    });
  }
  for (const p of pesos) linhas.push(["Peso corporal", p.data.split("-").reverse().join("/"), null, null, null, null, null, null, p.kg, null, null]);
  for (const t of treinos) for (const ex of t.exercicios) {
    linhas.push(["Ficha", null, t.nome, ex.nome, grupoDe(ex), ex.series, ex.repeticoes, null, null, ex.descanso, ex.observacoes]);
  }
  return "\uFEFF" + linhas.map((l) => l.map(celula).join(";")).join("\r\n") + "\r\n";
}

export function baixar(texto, nome) {
  const url = URL.createObjectURL(new Blob([texto], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
