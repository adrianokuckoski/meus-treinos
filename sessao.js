// Tela "na hora do treino": séries, última vez, recorde e descanso
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot } from "./lib/firebase-firestore.js";
import { auth, db } from "./firebase.js";
import { grafico } from "./grafico.js";
import { evolucao } from "./evolucao.js";
import { $, criar, mostrar, avisar, gravar, plural, numero, relogio, chave, lerNumero } from "./comum.js";

export let sessoes = null; // null = ainda carregando
export let sessao = null;  // treino em andamento
export let sessoesPendentes = false;
let vista = false;         // o treino em andamento já apareceu no banco local
let observacaoMudou = null; // exercício com observação ainda não copiada para o treino
let atual = 0;             // exercício na tela
let relogioSalvar;
const terminadas = new Set(); // encerradas aqui; o banco local pode levar um instante para saber

const colecao = () => collection(db, "usuarios", auth.currentUser.uid, "sessoes");
const completo = (ex) => ex.series.every((s) => s.feita);
const resolvido = (ex) => ex.pulado || completo(ex);

export function observarSessoes(mudou, falhou) {
  const parar = onSnapshot(colecao(), { includeMetadataChanges: true }, (s) => {
    sessoes = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => b.inicio - a.inicio);
    sessoesPendentes = s.metadata.hasPendingWrites;
    if (sessao) {
      const guardada = sessoes.find((x) => x.id === sessao.id);
      if (guardada ? guardada.fim : vista) largarSessao();
      else if (guardada) vista = true;
    }
    if (!sessao) {
      const aberta = sessoes.find((x) => !x.fim && !terminadas.has(x.id));
      if (aberta) assumir(structuredClone(aberta), true);
    }
    mudou();
  }, (e) => { sessoes ??= []; falhou(e); });
  return () => {
    parar();
    salvarJa();
    largarSessao();
    sessoes = null;
    sessoesPendentes = false;
  };
}

function assumir(nova, jaVista) {
  sessao = nova;
  vista = jaVista;
  atual = Math.max(0, sessao.exercicios.findIndex((ex) => !resolvido(ex)));
}

function largarSessao() {
  clearTimeout(relogioSalvar);
  relogioSalvar = null;
  sessao = null;
  vista = false;
  observacaoMudou = null;
  terminarDescanso();
}

/* ---------- Gravação ---------- */

function salvar() {
  clearTimeout(relogioSalvar);
  relogioSalvar = null;
  const { id, ...dados } = sessao;
  gravar(setDoc(doc(colecao(), id), structuredClone(dados)));
  if (observacaoMudou) {
    const { id: exId, observacoes } = observacaoMudou;
    observacaoMudou = null;
    dispatchEvent(new CustomEvent("observacao", { detail: { treinoId: dados.treinoId, exId, observacoes } }));
  }
}
function salvarLogo() {
  clearTimeout(relogioSalvar);
  relogioSalvar = setTimeout(salvar, 600);
}
export function salvarJa() { if (relogioSalvar && sessao && auth.currentUser) salvar(); }

export function comecar(treino) {
  if (sessao) return avisar(`Você já está fazendo "${sessao.treinoNome}". Encerre esse treino antes de começar outro.`);
  assumir({
    id: doc(colecao()).id,
    treinoId: treino.id,
    treinoNome: treino.nome,
    inicio: Date.now(),
    fim: null,
    exercicios: treino.exercicios.map((ex) => ({
      id: ex.id, nome: ex.nome, grupo: ex.grupo ?? "", observacoes: ex.observacoes ?? "", repeticoes: ex.repeticoes, descanso: ex.descanso, pulado: false,
      series: Array.from({ length: ex.series }, () => ({ reps: null, carga: null, feita: false }))
    }))
  }, false);
  salvar();
}

/* ---------- Última vez e recorde ---------- */

// Junta o mesmo exercício de treinos diferentes pelo nome
export function historico(nome) {
  const k = chave(nome);
  return sessoes.filter((s) => s.fim).flatMap((s) => {
    const series = s.exercicios.filter((ex) => chave(ex.nome) === k).flatMap((ex) => ex.series.filter((x) => x.feita));
    return series.length ? [{ data: s.inicio, series }] : [];
  });
}

// Valores usados quando a pessoa marca a série sem digitar nada
function sugestao(ex, i, ultima) {
  const anterior = ex.series.slice(0, i).findLast((s) => s.carga !== null);
  return { reps: ex.repeticoes, carga: ultima?.[i]?.carga ?? anterior?.carga ?? ultima?.at(-1).carga ?? null };
}

function marcar(ex, i, ultima) {
  const serie = ex.series[i], s = sugestao(ex, i, ultima);
  serie.reps ??= s.reps;
  serie.carga ??= s.carga;
  if (serie.carga === null) return false;
  serie.feita = true;
  ex.pulado = false;
  return true;
}

function pedirCarga(i) {
  avisar("Digite a carga desta série. Se for sem peso, digite 0.");
  document.querySelector(`#series [data-serie="${i}"] .carga`)?.focus();
}

/* ---------- Desenho ---------- */

function campo(ex, i, nome, dica, rotulo) {
  const serie = ex.series[i], inteiro = nome === "reps";
  const el = criar("input", {
    className: nome, inputMode: inteiro ? "numeric" : "decimal", autocomplete: "off", maxLength: 7, enterKeyHint: "done",
    value: serie[nome] === null ? "" : numero(serie[nome]).replace(".", ""), placeholder: dica === null ? "kg" : numero(dica),
    oninput: () => { serie[nome] = lerNumero(el.value, inteiro); salvarLogo(); },
    onblur: () => {
      if (serie.feita && serie[nome] === null) { serie.feita = false; salvarLogo(); desenharSessao(); }
      else if (serie[nome] === null) el.value = "";
    },
    onfocus: () => el.select(),
    onkeydown: (e) => { if (e.key === "Enter") el.blur(); }
  });
  el.setAttribute("aria-label", `${rotulo} da série ${i + 1}`);
  return el;
}

export function desenharSessao() {
  const ex = sessao.exercicios[atual];
  const passado = historico(ex.nome), ultima = passado[0]?.series;
  const recorde = Math.max(0, ...passado.flatMap((h) => h.series.map((s) => s.carga)));

  $("sessao-posicao").textContent = `${ex.grupo ? `${ex.grupo} · ` : ""}Exercício ${atual + 1} de ${sessao.exercicios.length}`;
  $("sessao-exercicio").textContent = ex.nome;
  $("sessao-recorde").hidden = !recorde;
  $("sessao-recorde").textContent = `★ Recorde: ${numero(recorde)} kg`;
  $("sessao-observacoes").value = ex.observacoes ?? "";
  $("sessao-treino").textContent = sessao.treinoNome;

  $("series").replaceChildren(...ex.series.map((serie, i) => {
    const dica = sugestao(ex, i, ultima), antes = ultima?.[i];
    const linha = criar("div", { className: `serie${serie.feita ? " feita" : ""}` });
    linha.dataset.serie = i;
    const copiar = antes
      ? criar("button", { className: "ultima", textContent: `${antes.reps}×${numero(antes.carga)} kg`, onclick: () => {
        serie.reps = antes.reps;
        serie.carga = antes.carga;
        salvar();
        desenharSessao();
      } })
      : criar("span", { className: "ultima", textContent: "—" });
    if (antes) copiar.setAttribute("aria-label", `Copiar do último treino: ${antes.reps} repetições com ${numero(antes.carga)} kg`);
    const check = criar("button", { className: "check", textContent: serie.feita ? "✓" : "", onclick: () => {
      prepararSom();
      if (serie.feita) serie.feita = false;
      else {
        if (!marcar(ex, i, ultima)) return pedirCarga(i);
        if (!sessao.exercicios.every(resolvido)) comecarDescanso(ex.descanso);
      }
      salvar();
      desenharSessao();
    } });
    check.setAttribute("aria-label", `Série ${i + 1} feita`);
    check.setAttribute("aria-pressed", serie.feita);
    linha.append(criar("b", { textContent: i + 1 }), campo(ex, i, "reps", dica.reps, "Repetições"),
      criar("i", { textContent: "×" }), campo(ex, i, "carga", dica.carga, "Carga em quilos"), copiar, check);
    return linha;
  }));

  $("historico-exercicio").replaceChildren(...(passado.length ? passado.slice(0, 10).map((h) =>
    criar("p", {}, criar("strong", { textContent: new Date(h.data).toLocaleDateString("pt-BR") }),
      ` ${h.series.map((s) => `${s.reps}×${numero(s.carga)}`).join(" · ")}`)) : [criar("p", { textContent: "Ainda não há registros deste exercício." })]));

  const { pontos, unidade, metrica } = evolucao(ex.nome);
  if (pontos.length > 1) $("historico-exercicio").prepend(criar("p", { textContent: metrica === "Força" ? "Força estimada (carga + repetições)" : metrica }), grafico(pontos, unidade, `Evolução em ${ex.nome}`));

  $("progresso").replaceChildren(...sessao.exercicios.map((x, i) => {
    const b = criar("button", { className: completo(x) ? "completo" : x.pulado ? "pulado" : "", onclick: () => abrir(i) });
    b.setAttribute("aria-label", `Ir para ${x.nome}`);
    if (i === atual) b.setAttribute("aria-current", "step");
    return b;
  }));

  const outros = sessao.exercicios.some((x, i) => i !== atual && !resolvido(x));
  $("btn-completar").textContent = !completo(ex) ? "Completar exercício" : outros ? "Próximo exercício" : "Encerrar treino";
  $("btn-pular").disabled = resolvido(ex);
  mostrar("tela-sessao");
  $("progresso").children[atual].scrollIntoView({ block: "nearest", inline: "center" });
  bater();
  manterTelaAcesa();
}

$("sessao-observacoes").oninput = (e) => {
  const ex = sessao.exercicios[atual];
  ex.observacoes = e.target.value;
  if (observacaoMudou && observacaoMudou !== ex) salvar();
  observacaoMudou = ex;
  salvarLogo();
};

function abrir(i) {
  salvarJa();
  atual = i;
  $("detalhes-historico").open = false;
  desenharSessao();
  scrollTo(0, 0);
}

function avancar() {
  const n = sessao.exercicios.length;
  for (let k = 1; k < n; k++) {
    const i = (atual + k) % n;
    if (!resolvido(sessao.exercicios[i])) return abrir(i);
  }
  desenharSessao();
  encerrar();
}

$("btn-completar").onclick = () => {
  prepararSom();
  const ex = sessao.exercicios[atual];
  if (!completo(ex)) {
    const ultima = historico(ex.nome)[0]?.series;
    for (let i = 0; i < ex.series.length; i++) {
      if (!ex.series[i].feita && !marcar(ex, i, ultima)) return pedirCarga(i);
    }
    salvar();
    if (!sessao.exercicios.every(resolvido)) comecarDescanso(ex.descanso);
  }
  avancar();
};

$("btn-pular").onclick = () => {
  sessao.exercicios[atual].pulado = true;
  salvar();
  avancar();
};

$("btn-mais-serie").onclick = () => {
  const ex = sessao.exercicios[atual];
  if (ex.series.length >= 20) return;
  ex.series.push({ reps: null, carga: null, feita: false });
  ex.pulado = false;
  salvar();
  desenharSessao();
};

function sair() {
  terminadas.add(sessao.id);
  largarSessao();
  soltarTela();
  history.replaceState(null, "", "#/");
  dispatchEvent(new HashChangeEvent("hashchange"));
}

export function renomearNasSessoes(antigo, nome, grupo) {
  const mesmo = (ex) => chave(ex.nome) === chave(antigo);
  for (const s of sessoes) {
    if (s.fim && s.exercicios.some(mesmo)) {
      gravar(updateDoc(doc(colecao(), s.id), { exercicios: s.exercicios.map((ex) => (mesmo(ex) ? { ...ex, nome, grupo: ex.grupo || grupo } : ex)) }));
    }
  }
}

export function apagarSessao(id) { gravar(deleteDoc(doc(colecao(), id))); }

function descartar() {
  apagarSessao(sessao.id);
  sair();
}

function encerrar() {
  const series = sessao.exercicios.flatMap((ex) => ex.series);
  const feitas = series.filter((s) => s.feita).length, faltam = series.length - feitas;
  if (!feitas) {
    if (confirm("Nenhuma série foi marcada. Descartar este treino?")) descartar();
    return;
  }
  if (!confirm(faltam ? `Encerrar o treino? ${plural(faltam, "série não marcada ficará", "séries não marcadas ficarão")} de fora.` : "Encerrar e salvar o treino?")) return;
  sessao.fim = Date.now();
  salvar();
  avisar(`Treino salvo: ${plural(feitas, "série", "séries")} em ${relogio((sessao.fim - sessao.inicio) / 1000)}.`, true);
  sair();
}
$("btn-encerrar").onclick = encerrar;
$("btn-descartar").onclick = () => {
  if (confirm("Descartar este treino? As séries anotadas hoje serão apagadas.")) descartar();
};

/* ---------- Descanso ---------- */

// Guarda a hora de término: a contagem continua certa mesmo se o app for fechado
let fimDescanso = Number(localStorage.getItem("fimDescanso")) || 0;

function definirDescanso(fim) {
  fimDescanso = fim;
  if (fim) localStorage.setItem("fimDescanso", fim);
  else localStorage.removeItem("fimDescanso");
  bater();
}
function comecarDescanso(segundos) { if (segundos > 0) definirDescanso(Date.now() + segundos * 1000); }
function terminarDescanso() { definirDescanso(0); }

function bater() {
  if (sessao) $("sessao-tempo").textContent = relogio((Date.now() - sessao.inicio) / 1000);
  const resta = fimDescanso - Date.now();
  if (fimDescanso && resta <= 0) {
    fimDescanso = 0;
    localStorage.removeItem("fimDescanso");
    // Se o app ficou fechado e o descanso acabou faz tempo, não toca
    if (sessao && resta > -5000) alarme();
  }
  $("descanso").hidden = !fimDescanso;
  if (fimDescanso) $("descanso-tempo").textContent = relogio(Math.ceil(resta / 1000));
}
setInterval(bater, 250);

$("btn-menos-descanso").onclick = () => definirDescanso(fimDescanso - 15000);
$("btn-mais-descanso").onclick = () => definirDescanso(fimDescanso + 15000);
$("btn-pular-descanso").onclick = terminarDescanso;

let audio;
let comSom = localStorage.getItem("som") !== "nao";
function prepararSom() {
  if (!comSom) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
  } catch { /* sem som neste aparelho */ }
}
function alarme() {
  navigator.vibrate?.([300, 150, 300, 150, 500]);
  avisar("Descanso terminado. Próxima série!", true);
  if (!comSom || !audio) return;
  for (const t of [0, 0.3, 0.6]) {
    const som = audio.createOscillator(), volume = audio.createGain();
    som.frequency.value = 880;
    volume.gain.value = 0.3;
    som.connect(volume).connect(audio.destination);
    som.start(audio.currentTime + t);
    som.stop(audio.currentTime + t + 0.18);
  }
}
function mostrarSom() {
  $("btn-som").textContent = comSom ? "Som ligado" : "Som desligado";
  $("btn-som").setAttribute("aria-pressed", comSom);
}
$("btn-som").onclick = () => {
  comSom = !comSom;
  localStorage.setItem("som", comSom ? "sim" : "nao");
  prepararSom();
  mostrarSom();
};
mostrarSom();

/* ---------- Tela acesa durante o treino ---------- */

let trava;
let pedindoTrava = false;
async function manterTelaAcesa() {
  if (trava || pedindoTrava || document.hidden || !navigator.wakeLock) return;
  pedindoTrava = true;
  try {
    trava = await navigator.wakeLock.request("screen");
    trava.addEventListener("release", () => { trava = null; });
    if ($("tela-sessao").hidden) soltarTela();
  } catch { /* economia de bateria pode impedir */ } finally { pedindoTrava = false; }
}
export function soltarTela() { trava?.release(); }
document.addEventListener("visibilitychange", () => {
  if (document.hidden) salvarJa();
  else if (!$("tela-sessao").hidden) manterTelaAcesa();
});
