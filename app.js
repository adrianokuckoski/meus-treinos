import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "./lib/firebase-auth.js";
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "./lib/firebase-firestore.js";
import { auth, db } from "./firebase.js";

const $ = (id) => document.getElementById(id);

function criar(tag, propriedades = {}, ...filhos) {
  const el = Object.assign(document.createElement(tag), propriedades);
  el.append(...filhos);
  return el;
}

function mostrar(tela) {
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== tela;
}

let relogioAviso;
function avisar(texto) {
  $("aviso").textContent = texto;
  $("aviso").hidden = false;
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => { $("aviso").hidden = true; }, 6000);
}

/* ---------- Login ---------- */

const errosLogin = {
  "auth/unauthorized-domain": "Este endereço ainda não foi autorizado no Firebase (Authentication → Configurações → Domínios autorizados).",
  "auth/popup-blocked": "O navegador bloqueou a janela do Google. Permita pop-ups para este site e tente de novo.",
  "auth/network-request-failed": "Sem internet. O primeiro acesso precisa de conexão.",
  "auth/internal-error": "Não consegui falar com o Google. Verifique a internet, recarregue a página e tente de novo.",
  "auth/popup-closed-by-user": "A janela do Google foi fechada antes de terminar. Tente de novo.",
  "auth/cancelled-popup-request": "A janela do Google foi fechada antes de terminar. Tente de novo."
};

$("btn-entrar").onclick = async () => {
  const provedor = new GoogleAuthProvider();
  provedor.setCustomParameters({ prompt: "select_account" });
  $("erro-login").hidden = true;
  $("btn-entrar").disabled = true;
  try {
    await signInWithPopup(auth, provedor);
  } catch (e) {
    $("erro-login").textContent = errosLogin[e.code] || `Não foi possível entrar (${e.code || e.message}).`;
    $("erro-login").hidden = false;
  } finally {
    $("btn-entrar").disabled = false;
  }
};

$("btn-sair").onclick = () => {
  if (pendente && !confirm("Há mudanças que ainda não foram sincronizadas. Elas só serão enviadas quando você entrar de novo neste celular. Sair mesmo assim?")) return;
  signOut(auth);
};

/* ---------- Dados ---------- */

let treinos = null; // null = ainda carregando
let pendente = false;
let erroDados = "";
let pararTreinos;

const colecao = () => collection(db, "usuarios", auth.currentUser.uid, "treinos");
const acharTreino = (id) => treinos?.find((t) => t.id === id);

// As gravações valem na hora no celular e sobem quando houver internet,
// por isso o app não espera a resposta do servidor.
function gravar(promessa) {
  promessa.catch((e) => avisar(`Não foi possível salvar (${e.code || e.message}).`));
}
const mudarTreino = (id, campos) => gravar(updateDoc(doc(colecao(), id), { ...campos, atualizadoEm: serverTimestamp() }));

onAuthStateChanged(auth, (usuario) => {
  pararTreinos?.();
  treinos = null;
  pendente = false;
  erroDados = "";
  if (!usuario) {
    clearTimeout(relogioNome);
    salvarNome = null;
    history.replaceState(null, "", "#/");
    return mostrar("tela-login");
  }
  $("conta").textContent = usuario.email;
  pararTreinos = onSnapshot(colecao(), { includeMetadataChanges: true }, (s) => {
    treinos = s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => a.ordem - b.ordem);
    pendente = s.metadata.hasPendingWrites;
    desenhar();
  }, (e) => {
    erroDados = e.code === "permission-denied"
      ? "Esta conta não tem acesso. Confira o e-mail nas regras do Firestore."
      : `Não foi possível abrir seus treinos (${e.code}).`;
    treinos ??= [];
    desenhar();
  });
  navegar();
});

/* ---------- Navegação (o botão voltar do Android funciona) ---------- */

const rota = () => location.hash.replace(/^#\/?/, "").split("/");
let formAberto = ""; // evita apagar o que está sendo digitado quando chegam dados

function navegar() {
  salvarNome?.();
  formAberto = "";
  scrollTo(0, 0);
  desenhar();
}
addEventListener("hashchange", navegar);

function irPara(hash) {
  history.replaceState(null, "", hash);
  navegar();
}

function voltar() {
  if (history.length > 1) return history.back();
  const [pagina, id, sub] = rota();
  irPara(pagina === "treino" && sub ? `#/treino/${id}` : "#/");
}
for (const b of document.querySelectorAll(".voltar")) b.onclick = voltar;

function desenhar() {
  if (!auth.currentUser) return;
  const [pagina, id, sub, exId] = rota();
  if (pagina === "conta") return mostrar("tela-conta");
  if (!treinos) return mostrar("tela-carregando");
  if (pagina === "treino") {
    const treino = acharTreino(id);
    if (treino && sub === "exercicio") {
      const ex = treino.exercicios.find((x) => x.id === exId);
      if (ex || exId === "novo") return desenharExercicio(treino, ex);
      return irPara(`#/treino/${id}`);
    }
    if (treino) return desenharTreino(treino);
    return irPara("#/");
  }
  desenharInicio();
}

/* ---------- Início ---------- */

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function desenharInicio() {
  $("estado").textContent = erroDados || (!navigator.onLine
    ? (pendente ? "Sem internet. Suas mudanças estão guardadas no celular." : "Sem internet.")
    : (pendente ? "Sincronizando…" : "Tudo salvo."));
  $("estado").className = erroDados ? "erro" : "";
  $("sem-treinos").hidden = treinos.length > 0 || !!erroDados;
  $("btn-novo-treino").disabled = !!erroDados;
  $("lista-treinos").replaceChildren(...treinos.map((t) =>
    criar("a", { className: "cartao", href: `#/treino/${t.id}` },
      criar("strong", { textContent: t.nome }),
      criar("span", { textContent: plural(t.exercicios.length, "exercício", "exercícios") }))));
  mostrar("tela-inicio");
}
addEventListener("online", desenhar);
addEventListener("offline", desenhar);

function proximoNome() {
  // "Treino A - Peito" também conta como letra A já usada
  const usadas = new Set(treinos.map((t) => t.nome.match(/^\s*treino\s+([a-z])(?![\p{L}\d])/iu)?.[1].toUpperCase()));
  const letra = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find((l) => !usadas.has(l));
  return letra ? `Treino ${letra}` : "Novo treino";
}

$("btn-novo-treino").onclick = () => {
  const ref = doc(colecao());
  const ordem = Math.max(0, ...treinos.map((t) => t.ordem)) + 1;
  gravar(setDoc(ref, { nome: proximoNome(), ordem, exercicios: [], atualizadoEm: serverTimestamp() }));
  // A lista local pode levar um instante para receber o treino novo
  const abrir = () => acharTreino(ref.id) ? (location.hash = `#/treino/${ref.id}`) : setTimeout(abrir, 30);
  abrir();
};

/* ---------- Treino ---------- */

let salvarNome = null;
let relogioNome;

$("nome-treino").oninput = () => {
  const id = rota()[1];
  clearTimeout(relogioNome);
  salvarNome = () => {
    clearTimeout(relogioNome);
    salvarNome = null;
    const nome = $("nome-treino").value.trim();
    const treino = acharTreino(id);
    if (nome && treino && nome !== treino.nome) mudarTreino(id, { nome });
  };
  relogioNome = setTimeout(() => salvarNome?.(), 600);
};
$("nome-treino").onblur = () => { salvarNome?.(); };
$("nome-treino").onkeydown = (e) => { if (e.key === "Enter") e.target.blur(); };
document.addEventListener("visibilitychange", () => { if (document.hidden) salvarNome?.(); });

function textoDescanso(s) {
  const min = Math.floor(s / 60), seg = s % 60;
  return min ? `${min}:${String(seg).padStart(2, "0")}` : `${seg}s`;
}

function desenharTreino(treino) {
  if (document.activeElement !== $("nome-treino") && !salvarNome) $("nome-treino").value = treino.nome;
  $("sem-exercicios").hidden = treino.exercicios.length > 0;
  $("btn-novo-exercicio").href = `#/treino/${treino.id}/exercicio/novo`;
  $("lista-exercicios").replaceChildren(...treino.exercicios.map((ex, i) => {
    const linha = criar("div", { className: "linha" },
      criar("a", { className: "cartao", href: `#/treino/${treino.id}/exercicio/${ex.id}` },
        criar("strong", { textContent: ex.nome }),
        criar("span", { textContent: `${ex.series} × ${ex.repeticoes} · descanso ${textoDescanso(ex.descanso)}` })));
    if (i > 0) {
      const subir = criar("button", { textContent: "↑", onclick: () => {
        const lista = [...acharTreino(treino.id).exercicios];
        const pos = lista.findIndex((x) => x.id === ex.id);
        if (pos < 1) return;
        [lista[pos - 1], lista[pos]] = [lista[pos], lista[pos - 1]];
        mudarTreino(treino.id, { exercicios: lista });
      } });
      subir.setAttribute("aria-label", `Mover ${ex.nome} para cima`);
      linha.append(subir);
    }
    return linha;
  }));
  mostrar("tela-treino");
}

$("btn-excluir-treino").onclick = () => {
  const treino = acharTreino(rota()[1]);
  if (!treino || !confirm(`Excluir "${treino.nome}" e seus exercícios?`)) return;
  clearTimeout(relogioNome);
  salvarNome = null;
  gravar(deleteDoc(doc(colecao(), treino.id)));
  irPara("#/");
};

/* ---------- Exercício ---------- */

const ajustes = {
  series: { rotulo: "Séries", min: 1, max: 20, passo: 1, padrao: 3 },
  repeticoes: { rotulo: "Repetições", min: 1, max: 100, passo: 1, padrao: 10 },
  descanso: { rotulo: "Descanso", min: 0, max: 600, passo: 15, padrao: 60, texto: textoDescanso }
};
const valores = {};

for (const [campo, a] of Object.entries(ajustes)) {
  const saida = criar("output");
  a.definir = (v) => {
    valores[campo] = Math.min(a.max, Math.max(a.min, v));
    saida.textContent = a.texto ? a.texto(valores[campo]) : valores[campo];
  };
  const botao = (texto, sinal, acao) => {
    const b = criar("button", { type: "button", textContent: texto, onclick: () => a.definir(valores[campo] + sinal * a.passo) });
    b.setAttribute("aria-label", `${acao} ${a.rotulo.toLowerCase()}`);
    return b;
  };
  $("ajustes").append(criar("div", { className: "ajuste" },
    criar("span", { textContent: a.rotulo }), botao("−", -1, "Diminuir"), saida, botao("+", 1, "Aumentar")));
}

function desenharExercicio(treino, ex) {
  if (formAberto === location.hash) return;
  formAberto = location.hash;
  $("titulo-exercicio").textContent = ex ? "Editar exercício" : "Novo exercício";
  $("nome-exercicio").value = ex?.nome ?? "";
  $("erro-exercicio").hidden = true;
  $("btn-excluir-exercicio").hidden = !ex;
  for (const [campo, a] of Object.entries(ajustes)) a.definir(ex?.[campo] ?? a.padrao);
  const nomes = new Set(treinos.flatMap((t) => t.exercicios.map((x) => x.nome)));
  $("nomes-exercicios").replaceChildren(...[...nomes].sort().map((value) => criar("option", { value })));
  mostrar("tela-exercicio");
}

$("form-exercicio").onsubmit = (e) => {
  e.preventDefault();
  const [, id, , exId] = rota();
  const treino = acharTreino(id);
  if (!treino) return;
  const nome = $("nome-exercicio").value.trim();
  if (!nome) {
    $("erro-exercicio").textContent = "Escreva o nome do exercício.";
    $("erro-exercicio").hidden = false;
    $("nome-exercicio").focus();
    return;
  }
  const novo = { id: exId === "novo" ? crypto.randomUUID() : exId, nome, ...valores };
  const exercicios = exId === "novo"
    ? [...treino.exercicios, novo]
    : treino.exercicios.map((x) => (x.id === exId ? { ...x, ...novo } : x));
  mudarTreino(id, { exercicios });
  voltar();
};

$("btn-excluir-exercicio").onclick = () => {
  const [, id, , exId] = rota();
  const treino = acharTreino(id);
  const ex = treino?.exercicios.find((x) => x.id === exId);
  if (!ex || !confirm(`Excluir "${ex.nome}"?`)) return;
  mudarTreino(id, { exercicios: treino.exercicios.filter((x) => x.id !== exId) });
  irPara(`#/treino/${id}`);
};

/* ---------- Instalação e atualização ---------- */

let pedidoInstalar;
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  pedidoInstalar = e;
  $("btn-instalar").hidden = false;
});
$("btn-instalar").onclick = () => {
  $("btn-instalar").hidden = true;
  pedidoInstalar.prompt();
};
addEventListener("appinstalled", () => { $("btn-instalar").hidden = true; });

if ("serviceWorker" in navigator) {
  const jaTinhaVersao = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (jaTinhaVersao) $("btn-atualizar").hidden = false;
  });
  $("btn-atualizar").onclick = () => { salvarNome?.(); location.reload(); };
  navigator.serviceWorker.register("sw.js").then((r) => {
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && navigator.onLine) r.update().catch(() => {});
    });
  });
}
