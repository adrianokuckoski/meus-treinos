// Aba Evolução: carga de cada exercício ao longo do tempo.
// Os dados vêm dos treinos feitos, por isso continuam aqui mesmo que a ficha mude.
import { $, criar, mostrar, plural, numero, chave } from "./comum.js";
import { sessoes, historico } from "./sessao.js";
import { grafico, miniGrafico } from "./grafico.js";

// Maior carga de cada treino; em exercícios sem peso, maior número de repetições
export function evolucao(nome) {
  const registros = historico(nome).reverse();
  const comCarga = registros.some((r) => r.series.some((s) => s.carga > 0));
  const campo = comCarga ? "carga" : "reps";
  return {
    unidade: comCarga ? "kg" : "reps",
    registros,
    pontos: registros.map((r) => ({ x: r.data, y: Math.max(...r.series.map((s) => s[campo])) }))
  };
}

function mudanca(pontos, unidade) {
  if (pontos.length < 2) return "1 treino";
  const d = Math.round((pontos.at(-1).y - pontos[0].y) * 100) / 100;
  return `${d === 0 ? "sem mudança" : `${d > 0 ? "+" : "−"}${numero(Math.abs(d))} ${unidade}`} em ${plural(pontos.length, "treino", "treinos")}`;
}

let grupoFiltro = "";

export function desenharEvolucao(treinos, grupoDe) {
  const nosTreinos = new Set(treinos.flatMap((t) => t.exercicios.map((ex) => chave(ex.nome))));
  const feitos = new Map(); // do feito mais recentemente ao mais antigo
  for (const s of sessoes) {
    if (!s.fim) continue;
    for (const ex of s.exercicios) {
      const k = chave(ex.nome);
      if (!feitos.has(k) && ex.series.some((x) => x.feita)) feitos.set(k, { nome: ex.nome, grupo: grupoDe(ex) || "Outros", atual: nosTreinos.has(k) });
    }
  }
  const todos = [...feitos.values()], grupos = [...new Set(todos.map((x) => x.grupo))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  if (!grupos.includes(grupoFiltro)) grupoFiltro = "";

  $("filtros-evolucao").replaceChildren(...(grupos.length > 1 ? ["", ...grupos] : []).map((g) => {
    const b = criar("button", { textContent: g || "Todos", onclick: () => { grupoFiltro = g; desenharEvolucao(treinos, grupoDe); } });
    b.setAttribute("aria-pressed", g === grupoFiltro);
    return b;
  }));
  const bloco = (titulo, lista) => (lista.length ? [criar("h2", { textContent: titulo }), criar("div", { className: "lista" }, ...lista.map((ex) => {
    const { pontos, unidade } = evolucao(ex.nome);
    return criar("a", { className: "cartao com-grafico", href: `#/evolucao/${encodeURIComponent(ex.nome)}` },
      criar("div", {}, criar("strong", { textContent: ex.nome }),
        criar("b", { textContent: `${numero(pontos.at(-1).y)} ${unidade}` }),
        criar("span", { textContent: mudanca(pontos, unidade) })),
      miniGrafico(pontos));
  }))] : []);
  const visiveis = todos.filter((x) => !grupoFiltro || x.grupo === grupoFiltro);
  $("lista-evolucao").replaceChildren(...bloco("Nos treinos atuais", visiveis.filter((x) => x.atual)), ...bloco("De treinos anteriores", visiveis.filter((x) => !x.atual)));
  $("sem-evolucao").hidden = todos.length > 0;
  mostrar("tela-evolucao");
}

const periodos = { "3 meses": 3, "1 ano": 12, "Tudo": 0 };
let periodo = "Tudo";

export function desenharEvolucaoDe(nome) {
  const { pontos, registros, unidade } = evolucao(nome);
  if (!pontos.length) return false;
  const inicio = new Date();
  inicio.setMonth(inicio.getMonth() - periodos[periodo]);
  const visiveis = periodos[periodo] ? pontos.filter((p) => p.x >= inicio) : pontos;

  $("evolucao-nome").textContent = nome;
  $("evolucao-resumo").textContent = `Recorde: ${numero(Math.max(...pontos.map((p) => p.y)))} ${unidade} · ${mudanca(pontos, unidade)}`;
  $("evolucao-periodo").replaceChildren(...Object.keys(periodos).map((p) => {
    const b = criar("button", { textContent: p, onclick: () => { periodo = p; desenharEvolucaoDe(nome); } });
    b.setAttribute("aria-pressed", p === periodo);
    return b;
  }));
  $("evolucao-grafico").replaceChildren(visiveis.length
    ? grafico(visiveis, unidade, `${unidade === "kg" ? "Maior carga" : "Mais repetições"} por treino em ${nome}`)
    : criar("p", { textContent: "Nenhum treino neste período." }));
  $("evolucao-legenda").textContent = `${unidade === "kg" ? "Maior carga" : "Maior número de repetições"} de cada treino. Toque no gráfico para ver outra data.`;
  $("evolucao-registros").replaceChildren(...registros.toReversed().map((r) =>
    criar("p", {}, criar("strong", { textContent: new Date(r.data).toLocaleDateString("pt-BR") }), ` ${r.series.map((s) => `${s.reps}×${numero(s.carga)}`).join(" · ")}`)));
  mostrar("tela-evolucao-exercicio");
  return true;
}
