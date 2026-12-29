// Aba Evolução: carga de cada exercício ao longo do tempo.
// Os dados vêm dos treinos feitos, por isso continuam aqui mesmo que a ficha mude.
import { $, criar, mostrar, plural, numero, chave } from "./comum.js";
import { sessoes, historico } from "./sessao.js";
import { grafico, miniGrafico } from "./grafico.js";

// Força estimada (fórmula de Epley): quanto a série equivaleria em uma única repetição.
// Sobe quando aumenta a carga OU as repetições.
const forca = (s) => (s.reps > 1 ? s.carga * (1 + s.reps / 30) : s.reps * s.carga);
const maior = (series, conta) => Math.max(...series.map(conta));
const soma = (series, conta) => series.reduce((t, s) => t + conta(s), 0);
const arredondar = (n) => Math.round(n * 10) / 10;

const metricasComCarga = {
  "Força": { unidade: "kg", valor: (ss) => arredondar(maior(ss, forca)), explica: "Força estimada: junta carga e repetições da sua melhor série. Sobe quando você aumenta o peso ou faz mais repetições." },
  "Volume": { unidade: "kg", valor: (ss) => arredondar(soma(ss, (s) => s.reps * s.carga)), explica: "Volume: repetições × carga, somando todas as séries do treino." },
  "Carga": { unidade: "kg", valor: (ss) => maior(ss, (s) => s.carga), explica: "Maior carga usada em cada treino." },
  "Repetições": { unidade: "reps", valor: (ss) => soma(ss, (s) => s.reps), explica: "Total de repetições, somando todas as séries do treino." }
};
const metricasSemCarga = {
  "Melhor série": { unidade: "reps", valor: (ss) => maior(ss, (s) => s.reps), explica: "Maior número de repetições em uma série." },
  "Total": { unidade: "reps", valor: (ss) => soma(ss, (s) => s.reps), explica: "Total de repetições, somando todas as séries do treino." }
};

const melhorSerie = (series) => series.reduce((a, b) => (forca(b) > forca(a) || (forca(b) === forca(a) && b.reps > a.reps) ? b : a));
const textoSerie = (s) => (s.carga > 0 ? `${s.reps} × ${numero(s.carga)} kg` : `${s.reps} reps`);

// A primeira métrica da lista é a padrão
export function evolucao(nome, escolhida) {
  const registros = historico(nome).reverse();
  const metricas = registros.some((r) => r.series.some((s) => s.carga > 0)) ? metricasComCarga : metricasSemCarga;
  const metrica = metricas[escolhida] ? escolhida : Object.keys(metricas)[0];
  const { unidade, valor, explica } = metricas[metrica];
  return {
    registros, metricas, metrica, unidade, explica,
    pontos: registros.map((r) => ({ x: r.data, y: valor(r.series), nota: `melhor série: ${textoSerie(melhorSerie(r.series))}` }))
  };
}

function mudanca(pontos, unidade) {
  if (pontos.length < 2) return "1 treino";
  const de = pontos[0].y, d = arredondar(pontos.at(-1).y - de), sinal = d > 0 ? "+" : "−";
  const quanto = d === 0 ? "sem mudança" : `${sinal}${numero(Math.abs(d))} ${unidade}${de > 0 ? ` (${sinal}${Math.round(Math.abs(d) / de * 100)}%)` : ""}`;
  return `${quanto} em ${plural(pontos.length, "treino", "treinos")}`;
}

const porcento = (n) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${numero(Math.abs(n))}%`;

// Variação em relação à primeira execução (a primeira com valor acima de zero)
function relativizar(pontos) {
  const inicio = pontos.findIndex((p) => p.y > 0);
  if (inicio < 0) return [];
  const base = pontos[inicio].y;
  return pontos.slice(inicio).map((p) => ({ ...p, y: arredondar((p.y / base - 1) * 100), valor: p.y }));
}

function resumoCartao(pontos) {
  const relativos = relativizar(pontos);
  if (relativos.length < 2) return plural(pontos.length, "treino", "treinos");
  return `${porcento(Math.round(relativos.at(-1).y))} desde o 1º treino`;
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
    const { pontos, registros } = evolucao(ex.nome);
    return criar("a", { className: "cartao com-grafico", href: `#/evolucao/${encodeURIComponent(ex.nome)}` },
      criar("div", {}, criar("strong", { textContent: ex.nome }),
        criar("b", { textContent: textoSerie(melhorSerie(registros.at(-1).series)) }),
        criar("span", { textContent: resumoCartao(pontos) })),
      miniGrafico(pontos));
  }))] : []);
  const visiveis = todos.filter((x) => !grupoFiltro || x.grupo === grupoFiltro);
  $("lista-evolucao").replaceChildren(...bloco("Nos treinos atuais", visiveis.filter((x) => x.atual)), ...bloco("De treinos anteriores", visiveis.filter((x) => !x.atual)));
  $("sem-evolucao").hidden = todos.length > 0;
  mostrar("tela-evolucao");
}

const periodos = { "3 meses": 3, "1 ano": 12, "Tudo": 0 };
let periodo = "Tudo";
let escolhida = "Força";
let emPorcento = localStorage.getItem("evolucaoEmPorcento") !== "nao";

export function desenharEvolucaoDe(nome) {
  const { pontos, registros, unidade, metricas, metrica, explica } = evolucao(nome, escolhida);
  if (!pontos.length) return false;
  const inicio = new Date();
  inicio.setMonth(inicio.getMonth() - periodos[periodo]);
  // O zero é sempre o primeiro treino de todos, mesmo ao olhar só os últimos meses
  const base = emPorcento ? relativizar(pontos).map((p) => ({ ...p, nota: `${numero(p.valor)} ${unidade} · ${p.nota}` })) : pontos;
  const visiveis = periodos[periodo] ? base.filter((p) => p.x >= inicio) : base;

  $("evolucao-nome").textContent = nome;
  $("evolucao-resumo").textContent = `Recorde: ${numero(Math.max(...pontos.map((p) => p.y)))} ${unidade} · ${mudanca(pontos, unidade)}`;
  $("evolucao-metrica").replaceChildren(...Object.keys(metricas).map((m) => {
    const b = criar("button", { textContent: m, onclick: () => { escolhida = m; desenharEvolucaoDe(nome); } });
    b.setAttribute("aria-pressed", m === metrica);
    return b;
  }));
  $("evolucao-periodo").replaceChildren(...Object.keys(periodos).map((p) => {
    const b = criar("button", { textContent: p, onclick: () => { periodo = p; desenharEvolucaoDe(nome); } });
    b.setAttribute("aria-pressed", p === periodo);
    return b;
  }));
  $("evolucao-escala").replaceChildren(...[["%", true], [unidade, false]].map(([rotulo, relativo]) => {
    const b = criar("button", { textContent: rotulo, onclick: () => {
      emPorcento = relativo;
      localStorage.setItem("evolucaoEmPorcento", relativo ? "sim" : "nao");
      desenharEvolucaoDe(nome);
    } });
    b.setAttribute("aria-pressed", relativo === emPorcento);
    b.setAttribute("aria-label", relativo ? "Em porcentagem desde o primeiro treino" : `Em ${unidade}`);
    return b;
  }));
  $("evolucao-grafico").replaceChildren(visiveis.length
    ? grafico(visiveis, unidade, `${metrica} por treino em ${nome}`, emPorcento ? porcento : undefined)
    : criar("p", { textContent: "Nenhum treino neste período." }));
  $("evolucao-legenda").textContent = `${emPorcento ? "0% é o seu primeiro treino deste exercício. " : ""}${explica} Toque no gráfico para ver outra data.`;
  $("evolucao-registros").replaceChildren(...registros.toReversed().map((r) =>
    criar("p", {}, criar("strong", { textContent: new Date(r.data).toLocaleDateString("pt-BR") }), ` ${r.series.map((s) => `${s.reps}×${numero(s.carga)}`).join(" · ")}`)));
  mostrar("tela-evolucao-exercicio");
  return true;
}
