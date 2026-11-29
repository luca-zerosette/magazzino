# Magazzino

App per iPhone (app web da aggiungere alla schermata Home) per trovare e aggiungere
le cose nelle scatole numerate. I dati stanno in un Google Sheet condiviso, usato da
più persone in case diverse.

- **App:** https://luca-zerosette.github.io/magazzino/
- **Attivazione e uso:** [ISTRUZIONI.md](ISTRUZIONI.md)

## Struttura

| File | Cosa fa |
|---|---|
| `index.html` | L'app completa (interfaccia e logica) |
| `apps-script/Codice.gs` | Lo script da incollare nel Google Sheet: controlla i codici utente, legge e scrive i dati |
| `sw.js`, `manifest.webmanifest`, `icone/` | Installazione sulla schermata Home e apertura senza rete |
| `dev/server-prova.js` | Fa girare `Codice.gs` sul computer con un foglio finto, per provare l'app |
| `dev/crea-icone.js` | Rigenera le icone |
