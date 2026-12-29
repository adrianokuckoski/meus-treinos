// Aba Histórico: treinos feitos, por data
import { $, criar, mostrar, plural, numero, relogio } from "./comum.js";
import { sessoes, apagarSessao } from "./sessao.js";

const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
const feitas = (s) => s.exercicios.reduce((n, ex) => n + ex.series.filter((x) => x.feita).length, 0);
const duracao = (s) => {
  const min = Math.round((s.fim - s.inicio) / 60000);
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}`;
};
const dia = (ms, opcoes) => maiuscula(new Date(ms).toLocaleDateString("pt-BR", opcoes));

export function desenharHistorico() {
  const prontas = sessoes.filter((s) => s.fim);
  const meses = new Map();
  for (const s of prontas) {
    const mes = dia(s.inicio, { month: "long", year: "numeric" });
    meses.set(mes, [...(meses.get(mes) ?? []), s]);
  }
  $("sem-historico").hidden = prontas.length > 0;
  $("lista-historico").replaceChildren(...[...meses].flatMap(([mes, lista]) => [
    criar("h2", { textContent: `${mes} · ${plural(lista.length, "treino", "treinos")}` }),
    criar("div", { className: "lista" }, ...lista.map((s) =>
      criar("a", { className: "cartao", href: `#/historico/${s.id}` },
        criar("strong", { textContent: dia(s.inicio, { weekday: "short", day: "2-digit", month: "2-digit" }) }),
        criar("span", { textContent: `${s.treinoNome} · ${plural(feitas(s), "série", "séries")} · ${duracao(s)}` }))))
  ]));
  mostrar("tela-historico");
}

export function desenharFeito(s) {
  $("feito-nome").textContent = s.treinoNome;
  $("feito-data").textContent = `${dia(s.inicio, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}, às ${new Date(s.inicio).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} · ${duracao(s)}`;
  $("feito-exercicios").replaceChildren(...s.exercicios.map((ex) => {
    const series = ex.series.filter((x) => x.feita);
    return criar("div", { className: "cartao" }, criar("strong", { textContent: ex.nome }),
      criar("span", { textContent: series.length ? series.map((x) => `${x.reps}×${numero(x.carga)} kg`).join(" · ") : "Não feito" }),
      ...(ex.observacoes ? [criar("em", { textContent: ex.observacoes })] : []));
  }));
  $("btn-excluir-feito").onclick = () => {
    if (!confirm(`Excluir "${s.treinoNome}" de ${new Date(s.inicio).toLocaleDateString("pt-BR")}? O último treino e o recorde serão recalculados.`)) return;
    apagarSessao(s.id);
    history.back();
  };
  mostrar("tela-feito");
}
