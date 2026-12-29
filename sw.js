// Aumente VERSAO a cada mudança no app.
const VERSAO = 8;
const PREFIXO = "meus-treinos-";
const CACHE = PREFIXO + VERSAO;
const ARQUIVOS = [
  "./", "style.css", "app.js", "comum.js", "biblioteca.js", "historico.js", "peso.js", "grafico.js", "evolucao.js", "exportar.js", "sessao.js", "firebase.js", "firebase-config.js", "manifest.webmanifest",
  "lib/firebase-app.js", "lib/firebase-auth.js", "lib/firebase-firestore.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ARQUIVOS.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIXO) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  const alvo = e.request.mode === "navigate" ? "./" : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(alvo)).then((r) => r || fetch(e.request)));
});
