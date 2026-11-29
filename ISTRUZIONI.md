# Magazzino: come attivarlo

Servono circa 5 minuti, da fare una volta sola dal computer.

## 1. Collega lo script al foglio

1. Apri il foglio **Magazzino** su Google Drive.
2. Menu **Estensioni → Apps Script**. Si apre l'editor in una nuova scheda.
3. Cancella tutto il contenuto di `Codice.gs` e incolla il contenuto del file
   [`apps-script/Codice.gs`](apps-script/Codice.gs) di questo progetto.
4. Premi l'icona del dischetto (Salva). In alto a sinistra rinomina il progetto in `Magazzino`.

## 2. Prepara il foglio

1. Nell'editor, nel menu a tendina accanto a **Esegui**, scegli la funzione `prepara` e premi **Esegui**.
2. Google ti chiede le autorizzazioni: **Rivedi autorizzazioni** → scegli il tuo account →
   «Google non ha verificato questa app» → **Avanzate** → **Vai a Magazzino (non sicuro)** → **Consenti**.
   (È normale: lo script l'hai creato tu e Google non l'ha "verificato" perché non è pubblicato.)
   Lo script chiede di accedere al foglio e a Drive (per salvare le foto in una cartella «Magazzino - Foto»).
3. Torna al foglio: nella scheda **Utenti** c'è una riga «Amministratore» con il tuo **codice personale**.
   Puoi cambiare il nome «Amministratore» con il tuo.

## 3. Pubblica lo script

1. Nell'editor: **Esegui il deployment → Nuovo deployment**.
2. Icona dell'ingranaggio accanto a «Seleziona tipo» → **App web**.
3. Imposta:
   - Descrizione: `Magazzino`
   - Esegui come: **Me**
   - Chi ha accesso: **Chiunque**
4. **Esegui il deployment** e copia l'**URL dell'app web** (finisce con `/exec`).

«Chiunque» vuol dire che l'indirizzo risponde a tutti, ma senza un codice personale valido
lo script non mostra né modifica niente.

   Attenzione: scegli **Chiunque**, non «Chiunque abbia un Account Google».

## 4. Entra (prima dal computer, poi dall'iPhone)

Copiare a mano URL e codice sull'iPhone è scomodo, quindi conviene passare dal computer:

1. Sul computer apri https://luca-zerosette.github.io/magazzino/
2. Incolla l'URL dello script (punto 3) e il tuo codice personale (punto 2), poi **Entra**.
3. Vai in **Altro → Utenti e inviti** e tocca **Link** accanto al tuo nome:
   è il tuo link personale. Mandatelo (mail, WhatsApp, Note…).
4. Sull'iPhone apri il link in **Safari**: entri direttamente.
5. Tocca **Condividi → Aggiungi alla schermata Home**.

## 5. Invita le altre persone

Nell'app: **Altro → Utenti e inviti**. Scrivi il nome, tocca **Crea invito** e manda il link
(WhatsApp, mail…). Chi lo apre in Safari entra subito; poi aggiunge l'app alla schermata Home.

Non serve condividere il foglio Google con loro: passano tutti dallo script.
Per togliere l'accesso a qualcuno: **Disattiva** nella stessa schermata.

## Se modifichi lo script

Dopo aver incollato una nuova versione di `Codice.gs`:
**Esegui il deployment → Gestisci deployment → matita → Versione: Nuova versione → Esegui il deployment**.
L'URL resta lo stesso, quindi i telefoni non vanno riconfigurati.

---

## Come sono organizzati i dati

| Foglio | Cosa contiene |
|---|---|
| **Scaffali** | `Codice` univoco (es. `MI-A`, `TO-1`), `Luogo`/appartamento, descrizione |
| **Scatole** | `Numero` univoco scritto sull'etichetta, `Scaffale` (codice), descrizione, foto |
| **Oggetti** | `Nome`, `Tag` separati da virgola, `Quantità` (facoltativa), `Scatola` (numero), foto |
| **Utenti** | nome, codice personale, ruolo (`admin`/`utente`), attivo sì/no |
| **Registro** | chi ha fatto cosa e quando |

- Ogni scaffale, scatola e oggetto ha un `ID` fisso generato dallo script. Per le scatole
  (`B…`) è il codice che andrà nel QR: le etichette restano valide anche se cambi il numero.
- Puoi correggere i dati a mano nel foglio. Non cambiare i nomi delle colonne e non toccare
  la colonna `ID`. Una riga aggiunta a mano senza `ID` viene ignorata dall'app.
- Le foto stanno nella cartella Drive «Magazzino - Foto», visibili a chi ha il link della singola foto.

## Provare l'app sul computer senza toccare il foglio

```
node dev/server-prova.js --esempio
```

Poi apri <http://localhost:8787>. Come indirizzo dello script usa `http://localhost:8787/api`,
e come codice quello che trovi su <http://localhost:8787/codice-admin>.
Lo script che gira è lo stesso `Codice.gs`, con un foglio finto in memoria.
