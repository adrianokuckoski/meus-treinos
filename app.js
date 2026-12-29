import { initializeApp } from "./lib/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "./lib/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, doc, getDocFromServer } from "./lib/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const $ = (id) => document.getElementById(id);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
auth.languageCode = "pt-BR";
// Guarda os dados no celular para funcionar sem internet
const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});

function mostrar(tela) {
  for (const s of document.querySelectorAll("main > section")) s.hidden = s.id !== tela;
}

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

$("btn-sair").onclick = () => signOut(auth);

function estado(texto, tipo = "") {
  $("estado").textContent = texto;
  $("estado").className = `estado ${tipo}`;
}

async function verificarBanco() {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  $("btn-verificar").hidden = true;
  if (!navigator.onLine) {
    estado("Sem internet. O app abre normalmente.");
    return;
  }
  estado("Verificando o banco de dados…");
  let texto, tipo;
  try {
    await getDocFromServer(doc(db, "usuarios", uid));
    [texto, tipo] = ["Tudo certo: login e banco de dados funcionando.", "ok"];
  } catch (e) {
    [texto, tipo] = e.code === "permission-denied"
      ? ["Esta conta não tem acesso. Confira se o e-mail nas regras do Firestore é igual ao que aparece acima.", "ruim"]
      : [`Não foi possível falar com o banco de dados (${e.code}).`, "ruim"];
  }
  if (auth.currentUser?.uid !== uid) return;
  estado(texto, tipo);
  $("btn-verificar").hidden = tipo === "ok";
}
$("btn-verificar").onclick = verificarBanco;
addEventListener("online", verificarBanco);
addEventListener("offline", verificarBanco);

onAuthStateChanged(auth, (usuario) => {
  if (!usuario) return mostrar("tela-login");
  const nome = (usuario.displayName || "").split(" ")[0];
  $("saudacao").textContent = nome ? `Olá, ${nome}!` : "Olá!";
  $("conta").textContent = usuario.email;
  mostrar("tela-inicio");
  verificarBanco();
});

// Instalação no celular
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

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
