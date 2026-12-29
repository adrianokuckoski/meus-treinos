// Gráficos de linha simples, desenhados em SVG
import { criar, numero } from "./comum.js";

function svg(tag, atributos, ...filhos) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(atributos)) el.setAttribute(k, v);
  el.append(...filhos);
  return el;
}

// pontos: [{ x: data em ms, y: valor, nota: texto opcional }], do mais antigo para o mais novo
function escalas(pontos, caixa) {
  const xs = pontos.map((p) => p.x), ys = pontos.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = caixa.min ?? Math.min(...ys), y1 = caixa.max ?? Math.max(...ys);
  return {
    x: (v) => (x1 === x0 ? (caixa.esq + caixa.dir) / 2 : caixa.esq + (v - x0) / (x1 - x0) * (caixa.dir - caixa.esq)),
    y: (v) => (y1 === y0 ? (caixa.topo + caixa.base) / 2 : caixa.base - (v - y0) / (y1 - y0) * (caixa.base - caixa.topo))
  };
}
const caminho = (pontos, e) => pontos.map((p, i) => `${i ? "L" : "M"}${e.x(p.x).toFixed(1)} ${e.y(p.y).toFixed(1)}`).join("");

export function miniGrafico(pontos) {
  const e = escalas(pontos, { esq: 6, dir: 104, topo: 7, base: 41 }), fim = pontos.at(-1);
  return svg("svg", { viewBox: "0 0 110 48", class: "mini", "aria-hidden": "true" },
    svg("path", { d: caminho(pontos, e), class: "linha-grafico" }),
    svg("circle", { cx: e.x(fim.x), cy: e.y(fim.y), r: 4, class: "ponto" }));
}

// Marcas do eixo em números redondos
function marcas(min, max) {
  if (min === max) { min -= 1; max += 1; }
  const bruto = (max - min) / 3, base = 10 ** Math.floor(Math.log10(bruto));
  const passo = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p >= bruto);
  const lista = [];
  for (let k = Math.floor(min / passo); ; k++) {
    lista.push(Math.round(k * passo * 1000) / 1000);
    if (k * passo >= max) return lista;
  }
}

const data = (ms, opcoes) => new Date(ms).toLocaleDateString("pt-BR", opcoes);

// formatoRelativo: usado quando os valores são % do primeiro; a linha dos 100% fica sempre visível
export function grafico(pontos, unidade, descricao, formatoRelativo) {
  const rotulo = formatoRelativo ?? numero, completo = formatoRelativo ?? ((v) => `${numero(v)} ${unidade}`);
  const L = 340, A = 200, ys = [...pontos.map((p) => p.y), ...(formatoRelativo ? [100] : [])], eixo = marcas(Math.min(...ys), Math.max(...ys));
  const caixa = { esq: 44, dir: L - 12, topo: 12, base: A - 28, min: eixo[0], max: eixo.at(-1) };
  const e = escalas(pontos, caixa), primeiro = pontos[0], ultimo = pontos.at(-1);
  const leitura = criar("p", { className: "leitura" });
  leitura.setAttribute("aria-live", "polite");
  const guia = svg("line", { y1: caixa.topo, y2: caixa.base, class: "guia" });
  const foco = svg("circle", { r: 6, class: "ponto" });
  const varios = primeiro.x !== ultimo.x;
  const formato = data(primeiro.x, { year: "numeric" }) === data(ultimo.x, { year: "numeric" })
    ? { day: "2-digit", month: "2-digit" } : { month: "2-digit", year: "numeric" };
  const texto = (x, y, ancora, t) => svg("text", { x, y, "text-anchor": ancora }, t);
  const desenho = svg("svg", { viewBox: `0 0 ${L} ${A}`, class: "grafico", role: "img", "aria-label": descricao },
    ...eixo.flatMap((v) => [
      svg("line", { x1: caixa.esq, x2: caixa.dir, y1: e.y(v), y2: e.y(v), class: "grade" }),
      texto(caixa.esq - 8, e.y(v) + 4, "end", rotulo(v))]),
    ...(varios ? [texto(caixa.esq, A - 6, "start", data(primeiro.x, formato)), texto(caixa.dir, A - 6, "end", data(ultimo.x, formato))]
      : [texto(e.x(primeiro.x), A - 6, "middle", data(primeiro.x, formato))]),
    ...(formatoRelativo ? [svg("line", { x1: caixa.esq, x2: caixa.dir, y1: e.y(100), y2: e.y(100), class: "grade base" })] : []),
    guia,
    svg("path", { d: caminho(pontos, e), class: "linha-grafico" }),
    ...(pontos.length <= 25 ? pontos.map((p) => svg("circle", { cx: e.x(p.x), cy: e.y(p.y), r: 4, class: "ponto" })) : []),
    foco);

  let atual;
  function escolher(i) {
    atual = i;
    const p = pontos[i], x = e.x(p.x);
    guia.setAttribute("x1", x);
    guia.setAttribute("x2", x);
    foco.setAttribute("cx", x);
    foco.setAttribute("cy", e.y(p.y));
    leitura.replaceChildren(criar("strong", { textContent: completo(p.y) }), ` em ${data(p.x)}`, ...(p.nota ? [criar("span", { textContent: p.nota })] : []));
  }
  const apontar = (ev) => {
    const r = desenho.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * L;
    let melhor = 0;
    pontos.forEach((p, i) => { if (Math.abs(e.x(p.x) - x) < Math.abs(e.x(pontos[melhor].x) - x)) melhor = i; });
    if (melhor !== atual) escolher(melhor);
  };
  desenho.addEventListener("pointerdown", apontar);
  desenho.addEventListener("pointermove", apontar);
  desenho.tabIndex = 0;
  desenho.addEventListener("keydown", (ev) => {
    const passo = { ArrowLeft: -1, ArrowRight: 1 }[ev.key];
    if (passo && pontos[atual + passo]) { ev.preventDefault(); escolher(atual + passo); }
  });
  escolher(pontos.length - 1);
  return criar("div", {}, leitura, desenho);
}
