# Meus Treinos

App pessoal (PWA) para registrar treinos. Site estático no GitHub Pages; login e dados no Firebase.

- `firebase-config.js` só identifica o projeto Firebase; não é senha. Quem protege os dados são as regras do Firestore.
- Ao mudar qualquer arquivo, aumente `VERSAO` em `sw.js` para o celular baixar a atualização.
- `lib/` contém o SDK do Firebase, copiado para o app abrir sem internet.
