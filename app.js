import { GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "./lib/firebase-auth.js";
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, serverTimestamp } from "./lib/firebase-firestore.js";
import { auth, db } from "./firebase.js";
import { $, criar, mostrar, avisar, gravar, plural, chave, numero } from "./comum.js";
import { biblioteca } from "./biblioteca.js";
import { sessoes, sessao, sessoesPendentes, observarSessoes, comecar, desenharSessao, salvarJa, soltarTela, historico, renomearNasSessoes } from "./sessao.js";
import { pesos, pesosPendentes, observarPesos, prepararPeso, desenharPeso } from "./peso.js";
import { desenharEvolucao, desenharEvolucaoDe } from "./evolucao.js";
import { montarCsv, baixar } from "./exportar.js";
import { desenharHistorico, desenharFeito } from "./historico.js";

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
  if ((pendenteTreinos || sessoesPendentes || pesosPendentes) && !confirm("Há mudanças que ainda não foram sincronizadas. Elas só serão enviadas quando você entrar de novo neste celular. Sair mesmo assim?")) return;
  signOut(auth);
};

$("btn-exportar").onclick = () => {
  if (!treinos || !sessoes || !pesos) return avisar("Espere os dados carregarem e tente de novo.");
  const d = new Date(), dois = (n) => String(n).padStart(2, "0");
  baixar(montarCsv(treinos, sessoes, pesos, grupoDe), `meus-treinos-${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}.csv`);
  avisar("Arquivo CSV gerado. Procure em Downloads.", true);
};

/* ---------- Dados ---------- */

let treinos = null; // null = ainda carregando
let pendenteTreinos = false;
let erroDados = "";
let pararTreinos;
let pararSessoes;
let pararPesos;

const colecao = () => collection(db, "usuarios", auth.currentUser.uid, "treinos");
const acharTreino = (id) => treinos?.find((t) => t.id === id);

const mudarTreino = (id, campos) => gravar(updateDoc(doc(colecao(), id), { ...campos, atualizadoEm: serverTimestamp() }));

onAuthStateChanged(auth, (usuario) => {
  pararTreinos?.();
  pararSessoes?.();
  pararPesos?.();
  pararTreinos = pararSessoes = pararPesos = null;
  treinos = null;
  pendenteTreinos = false;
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
    pendenteTreinos = s.metadata.hasPendingWrites;
    desenhar();
  }, falhou);
  pararSessoes = observarSessoes(desenhar, falhou);
  pararPesos = observarPesos(desenhar, falhou);
  prepararPeso();
  navegar();
});

function falhou(e) {
  erroDados = e.code === "permission-denied"
    ? "Esta conta não tem acesso. Confira o e-mail nas regras do Firestore."
    : `Não foi possível abrir seus treinos (${e.code}).`;
  treinos ??= [];
  desenhar();
}

/* ---------- Navegação (o botão voltar do Android funciona) ---------- */

const rota = () => location.hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
let formAberto = ""; // evita apagar o que está sendo digitado quando chegam dados

function navegar() {
  salvarNome?.();
  salvarJa();
  formAberto = "";
  if (rota()[0] === "peso") prepararPeso();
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
  irPara(pagina === "treino" && sub ? `#/treino/${id}` : pagina === "treino" ? "#/editar" : ["historico", "evolucao"].includes(pagina) ? `#/${pagina}` : "#/");
}
for (const b of document.querySelectorAll(".voltar")) b.onclick = voltar;

function desenhar() {
  if (!auth.currentUser) return;
  const [pagina, id, sub, exId] = rota();
  if (pagina === "conta") { soltarTela(); return mostrar("tela-conta"); }
  if (!treinos || !sessoes || !pesos) return mostrar("tela-carregando");
  if (pagina === "sessao") {
    if (!sessao) return irPara("#/");
    if (formAberto !== "sessao") {
      formAberto = "sessao";
      desenharSessao();
    }
    return;
  }
  soltarTela();
  if (pagina === "editar") return desenharEditar();
  if (pagina === "peso") return desenharPeso();
  if (pagina === "evolucao") {
    if (!id || !desenharEvolucaoDe(id)) desenharEvolucao(treinos, grupoDe);
    return;
  }
  if (pagina === "historico") {
    const feito = sessoes.find((s) => s.id === id && s.fim);
    return feito ? desenharFeito(feito) : desenharHistorico();
  }
  if (pagina === "fazer" && acharTreino(id)) return desenharFazer(acharTreino(id));
  if (pagina === "treino") {
    const treino = acharTreino(id);
    if (treino && sub === "biblioteca") return abrirBiblioteca(treino);
    if (treino && sub === "exercicio") {
      const ex = treino.exercicios.find((x) => x.id === exId);
      if (ex || exId === "novo") return desenharExercicio(treino, ex);
      return irPara(`#/treino/${id}`);
    }
    if (treino) return desenharTreino(treino);
    return irPara("#/editar");
  }
  desenharInicio();
}

/* ---------- Treinar ---------- */

function haQuantosDias(ms) {
  const meiaNoite = (d) => new Date(d).setHours(0, 0, 0, 0);
  const dias = Math.round((meiaNoite(Date.now()) - meiaNoite(ms)) / 86400000);
  return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
}

function desenharInicio() {
  const pendente = pendenteTreinos || sessoesPendentes || pesosPendentes;
  $("estado").textContent = erroDados || (!navigator.onLine
    ? (pendente ? "Sem internet. Suas mudanças estão guardadas no celular." : "Sem internet.")
    : (pendente ? "Sincronizando…" : "Tudo salvo."));
  $("estado").className = erroDados ? "erro" : "";
  $("sem-treinos").hidden = treinos.length > 0 || !!erroDados;
  $("btn-continuar").hidden = !sessao;
  $("btn-continuar").textContent = sessao ? `Continuar ${sessao.treinoNome}` : "";
  $("lista-treinos").replaceChildren(...treinos.map((t) => {
    const feito = sessoes.find((s) => s.fim && s.treinoId === t.id);
    return criar("a", { className: "cartao", href: `#/fazer/${t.id}` },
      criar("strong", { textContent: t.nome }),
      criar("span", { textContent: `${plural(t.exercicios.length, "exercício", "exercícios")} · ${feito ? `feito ${haQuantosDias(feito.inicio)}` : "ainda não feito"}` }));
  }));
  mostrar("tela-inicio");
}

// Resumo antes de começar: só leitura, não muda o treino
function desenharFazer(treino) {
  $("fazer-nome").textContent = treino.nome;
  $("fazer-vazio").hidden = treino.exercicios.length > 0;
  $("btn-comecar").disabled = !treino.exercicios.length;
  $("btn-comecar").textContent = sessao?.treinoId === treino.id ? "Continuar treino" : "Começar treino";
  $("fazer-exercicios").replaceChildren(...treino.exercicios.map((ex) => {
    const ultima = historico(ex.nome)[0]?.series;
    return criar("div", { className: "cartao" }, criar("strong", { textContent: ex.nome }),
      criar("span", { textContent: `${ex.series} × ${ex.repeticoes}${ultima ? ` · último: ${ultima.map((s) => `${s.reps}×${numero(s.carga)}`).join(", ")}` : ""}` }),
      ...(ex.observacoes ? [criar("em", { textContent: ex.observacoes })] : []));
  }));
  mostrar("tela-fazer");
}

$("btn-comecar").onclick = () => {
  const treino = acharTreino(rota()[1]);
  if (!treino) return;
  if (sessao?.treinoId !== treino.id) {
    const outro = !!sessao;
    comecar({ ...treino, exercicios: treino.exercicios.map((ex) => ({ ...ex, grupo: grupoDe(ex) })) });
    if (outro) return;
  }
  location.hash = "#/sessao";
};

/* ---------- Editar ---------- */

function desenharEditar() {
  $("btn-novo-treino").disabled = !!erroDados;
  $("editar-vazio").hidden = treinos.length > 0;
  $("lista-editar").replaceChildren(...treinos.map((t) =>
    criar("a", { className: "cartao", href: `#/treino/${t.id}` },
      criar("strong", { textContent: t.nome }),
      criar("span", { textContent: plural(t.exercicios.length, "exercício", "exercícios") }))));
  mostrar("tela-editar");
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
  $("btn-novo-exercicio").href = `#/treino/${treino.id}/biblioteca`;
  $("lista-exercicios").replaceChildren(...treino.exercicios.map((ex, i) => {
    const linha = criar("div", { className: "linha" },
      criar("a", { className: "cartao", href: `#/treino/${treino.id}/exercicio/${ex.id}` },
        criar("strong", { textContent: ex.nome }),
        criar("span", { textContent: `${grupoDe(ex) ? `${grupoDe(ex)} · ` : ""}${ex.series} × ${ex.repeticoes} · descanso ${textoDescanso(ex.descanso)}` }),
        ...(ex.observacoes ? [criar("em", { textContent: ex.observacoes })] : [])));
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
  irPara("#/editar");
};

// Observação escrita durante o treino vale também para as próximas vezes
addEventListener("observacao", ({ detail: { treinoId, exId, observacoes } }) => {
  const treino = acharTreino(treinoId);
  const ex = treino?.exercicios.find((x) => x.id === exId);
  if (!ex || (ex.observacoes ?? "") === observacoes) return;
  mudarTreino(treinoId, { exercicios: treino.exercicios.map((x) => (x.id === exId ? { ...x, observacoes } : x)) });
});

/* ---------- Biblioteca ---------- */

const grupos = Object.keys(biblioteca);
const grupoPronto = new Map(grupos.flatMap((g) => biblioteca[g].map((nome) => [chave(nome), g])));
const grupoDe = (ex) => ex.grupo || grupoPronto.get(chave(ex.nome)) || "";

// Exercícios prontos + os que a pessoa já criou ou treinou
function todosExercicios() {
  const lista = new Map(grupos.flatMap((g) => biblioteca[g].map((nome) => [chave(nome), { nome, grupo: g }])));
  const meus = [...treinos, ...sessoes].flatMap((t) => t.exercicios);
  for (const ex of meus) {
    const k = chave(ex.nome), ja = lista.get(k);
    if (!ja) lista.set(k, { nome: ex.nome, grupo: grupoDe(ex), meu: true });
    else if (ja.meu && !ja.grupo) ja.grupo = grupoDe(ex);
  }
  return [...lista.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

let grupoFiltro = "";

function abrirBiblioteca(treino) {
  if (formAberto === location.hash) return;
  formAberto = location.hash;
  grupoFiltro = "";
  $("busca").value = "";
  desenharBiblioteca(treino);
  mostrar("tela-biblioteca");
}

function desenharBiblioteca(treino) {
  const busca = chave($("busca").value);
  const noTreino = new Set(treino.exercicios.map((ex) => chave(ex.nome)));
  const novo = (nome) => `#/treino/${treino.id}/exercicio/novo${nome ? `/${encodeURIComponent(nome)}` : ""}`;
  const achados = todosExercicios().filter((ex) => (!grupoFiltro || (ex.grupo || "Outros") === grupoFiltro) && chave(ex.nome).includes(busca));

  $("filtros").replaceChildren(...["", ...grupos].map((g) => {
    const b = criar("button", { textContent: g || "Todos", onclick: () => { grupoFiltro = g; desenharBiblioteca(acharTreino(treino.id)); } });
    b.setAttribute("aria-pressed", g === grupoFiltro);
    return b;
  }));
  $("lista-biblioteca").replaceChildren(...grupos.flatMap((g) => {
    const doGrupo = achados.filter((ex) => (ex.grupo || "Outros") === g);
    if (!doGrupo.length) return [];
    return [criar("h2", { textContent: g }), criar("div", { className: "lista" }, ...doGrupo.map((ex) => {
      const nota = [ex.meu && "Criado por você", noTreino.has(chave(ex.nome)) && "Já está neste treino"].filter(Boolean).join(" · ");
      return criar("a", { className: "cartao", href: novo(ex.nome) }, criar("strong", { textContent: ex.nome }),
        ...(nota ? [criar("span", { textContent: nota })] : []));
    }))];
  }));
  $("sem-achados").hidden = achados.length > 0;
  $("btn-criar-exercicio").href = novo($("busca").value.trim());
}
$("busca").oninput = () => desenharBiblioteca(acharTreino(rota()[1]));
$("busca").onkeydown = (e) => { if (e.key === "Enter") e.target.blur(); };

/* ---------- Exercício ---------- */

$("grupo-exercicio").append(criar("option", { value: "", textContent: "Escolha o grupo" }),
  ...grupos.map((g) => criar("option", { value: g, textContent: g })));
$("nome-exercicio").onchange = () => {
  const conhecido = todosExercicios().find((x) => chave(x.nome) === chave($("nome-exercicio").value));
  if (!$("grupo-exercicio").value && conhecido) $("grupo-exercicio").value = conhecido.grupo;
};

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
  $("nome-exercicio").value = ex?.nome ?? rota()[4] ?? "";
  $("grupo-exercicio").value = ex ? grupoDe(ex) : "";
  if (!ex) $("nome-exercicio").onchange();
  $("observacoes-exercicio").value = ex?.observacoes ?? "";
  $("erro-exercicio").hidden = true;
  $("btn-excluir-exercicio").hidden = !ex;
  for (const [campo, a] of Object.entries(ajustes)) a.definir(ex?.[campo] ?? a.padrao);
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
  const novo = { id: exId === "novo" ? crypto.randomUUID() : exId, nome, grupo: $("grupo-exercicio").value, observacoes: $("observacoes-exercicio").value.trim(), ...valores };
  const exercicios = exId === "novo"
    ? [...treino.exercicios, novo]
    : treino.exercicios.map((x) => (x.id === exId ? { ...x, ...novo } : x));
  mudarTreino(id, { exercicios });
  const antigo = treino.exercicios.find((x) => x.id === exId)?.nome;
  if (antigo && chave(antigo) !== chave(nome) && historico(antigo).length
    && confirm(`Mudar "${antigo}" para "${nome}" também no histórico?\n\nOK: é o mesmo exercício, só mudei o nome.\nCancelar: é outro exercício.`)) {
    renomearNasSessoes(antigo, nome, novo.grupo);
    for (const t of treinos) {
      if (t.id !== id && t.exercicios.some((x) => chave(x.nome) === chave(antigo))) {
        mudarTreino(t.id, { exercicios: t.exercicios.map((x) => (chave(x.nome) === chave(antigo) ? { ...x, nome } : x)) });
      }
    }
  }
  // Exercício novo veio da biblioteca: pula ela e volta direto ao treino
  if (exId === "novo" && history.length > 2) history.go(-2);
  else voltar();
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
