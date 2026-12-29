// Pequenas ajudas usadas por todas as telas
export const $ = (id) => document.getElementById(id);

export function criar(tag, propriedades = {}, ...filhos) {
  const el = Object.assign(document.createElement(tag), propriedades);
  el.append(...filhos);
  return el;
}

export function mostrar(tela) {
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== tela;
}

let relogioAviso;
export function avisar(texto, bom = false) {
  $("aviso").textContent = texto;
  $("aviso").classList.toggle("bom", bom);
  $("aviso").hidden = false;
  clearTimeout(relogioAviso);
  relogioAviso = setTimeout(() => { $("aviso").hidden = true; }, 6000);
}

// As gravações valem na hora no celular e sobem quando houver internet,
// por isso o app não espera a resposta do servidor.
export function gravar(promessa) {
  promessa.catch((e) => avisar(`Não foi possível salvar (${e.code || e.message}).`));
}

export const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
export const numero = (n) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });

// Compara nomes sem diferenciar maiúsculas, acentos e espaços repetidos
export const chave = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase().replace(/\s+/g, " ");

export function relogio(segundos) {
  const s = Math.max(0, Math.floor(segundos)), h = Math.floor(s / 3600);
  const dois = (n) => String(n).padStart(2, "0");
  return (h ? `${h}:` : "") + `${dois(Math.floor(s / 60) % 60)}:${dois(s % 60)}`;
}
