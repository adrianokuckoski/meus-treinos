import { initializeApp } from "./lib/firebase-app.js";
import { getAuth } from "./lib/firebase-auth.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "./lib/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
auth.languageCode = "pt-BR";
// Guarda os dados no celular para funcionar sem internet
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
