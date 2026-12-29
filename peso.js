// Aba Peso: um registro de peso corporal por dia
import { collection, doc, setDoc, deleteDoc, onSnapshot } from "./lib/firebase-firestore.js";
import { auth, db } from "./firebase.js";
import { grafico } from "./grafico.js";
import { $, criar, mostrar, avisar, gravar, numero, lerNumero } from "./comum.js";

export let pesos = null; // null = ainda carregando
export let pesosPendentes = false;

const colecao = () => collection(db, "usuarios", auth.currentUser.uid, "pesos");
// Data no fuso do celular, no formato AAAA-MM-DD
const hoje = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, "0")).join("-");
};
const dataBr = (data) => data.split("-").reverse().join("/");

export function observarPesos(mudou, falhou) {
  const parar = onSnapshot(colecao(), { includeMetadataChanges: true }, (s) => {
    pesos = s.docs.map((d) => ({ data: d.id, kg: d.data().kg })).sort((a, b) => b.data.localeCompare(a.data));
    pesosPendentes = s.metadata.hasPendingWrites;
    mudou();
  }, (e) => { pesos ??= []; falhou(e); });
  return () => { parar(); pesos = null; pesosPendentes = false; };
}

export function prepararPeso() {
  $("peso-data").value = $("peso-data").max = hoje();
  $("peso-kg").value = "";
}

export function desenharPeso() {
  $("peso-kg").placeholder = pesos.length ? numero(pesos[0].kg) : "Ex.: 80,5";
  $("sem-pesos").hidden = pesos.length > 0;
  $("grafico-peso").replaceChildren(...(pesos.length > 1
    ? [grafico(pesos.toReversed().map((p) => ({ x: new Date(`${p.data}T12:00`).getTime(), y: p.kg })), "kg", "Evolução do peso corporal")] : []));
  $("lista-pesos").replaceChildren(...pesos.map((p, i) => {
    const anterior = pesos[i + 1], dif = anterior ? Math.round((p.kg - anterior.kg) * 100) / 100 : null;
    const texto = dif === null ? "Primeiro registro" : dif === 0 ? "Igual ao anterior" : `${dif > 0 ? "+" : "−"}${numero(Math.abs(dif))} kg`;
    const apagar = criar("button", { textContent: "✕", onclick: () => {
      if (confirm(`Excluir o peso de ${dataBr(p.data)}?`)) gravar(deleteDoc(doc(colecao(), p.data)));
    } });
    apagar.setAttribute("aria-label", `Excluir o peso de ${dataBr(p.data)}`);
    return criar("div", { className: "linha" }, criar("div", { className: "cartao" },
      criar("strong", { textContent: `${numero(p.kg)} kg` }), criar("span", { textContent: `${dataBr(p.data)} · ${texto}` })), apagar);
  }));
  mostrar("tela-peso");
}

$("form-peso").onsubmit = (e) => {
  e.preventDefault();
  const kg = lerNumero($("peso-kg").value), data = $("peso-data").value;
  if (kg === null || kg < 20 || kg > 400) {
    avisar("Digite seu peso em quilos, por exemplo 80,5.");
    return $("peso-kg").focus();
  }
  if (!data || data > hoje()) return avisar("Escolha uma data até hoje.");
  const ja = pesos.find((p) => p.data === data);
  if (ja && ja.kg !== kg && !confirm(`Já existe um peso em ${dataBr(data)}: ${numero(ja.kg)} kg. Trocar por ${numero(kg)} kg?`)) return;
  gravar(setDoc(doc(colecao(), data), { kg }));
  document.activeElement?.blur();
  prepararPeso();
  avisar(`Peso salvo: ${numero(kg)} kg.`, true);
};
