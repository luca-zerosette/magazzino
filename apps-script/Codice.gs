/**
 * Magazzino — programma che sta dentro al Google Sheet e fa da "porta d'ingresso"
 * per l'app sul telefono. L'app non tocca mai il foglio direttamente: manda
 * richieste a questo script, che controlla il codice dell'utente e legge/scrive.
 *
 * Installazione (una volta sola): vedi ISTRUZIONI.md nel progetto.
 */

const VERSIONE_DATI = 1;

// Struttura del foglio. Lo script cerca le colonne per nome, quindi si possono
// spostare a mano o aggiungerne altre senza rompere niente.
const FOGLI = {
  Scaffali: ['ID', 'Codice', 'Luogo', 'Descrizione', 'Note',
             'CreatoDa', 'CreatoIl', 'ModificatoDa', 'ModificatoIl'],
  // ID è il codice fisso della scatola: è quello che finirà nel QR, così
  // le etichette restano valide anche se un giorno cambi il numero.
  Scatole:  ['ID', 'Numero', 'Scaffale', 'Descrizione', 'Foto', 'Note',
             'CreatoDa', 'CreatoIl', 'ModificatoDa', 'ModificatoIl'],
  Oggetti:  ['ID', 'Nome', 'Tag', 'Quantità', 'Scatola', 'Foto', 'Note',
             'CreatoDa', 'CreatoIl', 'ModificatoDa', 'ModificatoIl'],
  Utenti:   ['Nome', 'Codice', 'Ruolo', 'Attivo', 'CreatoIl'],
  Registro: ['Data', 'Utente', 'Azione', 'Tipo', 'ID', 'Dettagli'],
};

// Colonne da tenere come testo (altrimenti "007" diventerebbe 7).
const COLONNE_TESTO = {
  Scaffali: ['ID', 'Codice'],
  Scatole:  ['ID', 'Numero', 'Scaffale'],
  Oggetti:  ['ID', 'Scatola'],
  Utenti:   ['Codice'],
  Registro: ['ID'],
};

// Campi che l'app può modificare, per ogni tipo.
const MODIFICABILI = {
  Scaffali: ['Codice', 'Luogo', 'Descrizione', 'Note'],
  Scatole:  ['Numero', 'Scaffale', 'Descrizione', 'Foto', 'Note'],
  Oggetti:  ['Nome', 'Tag', 'Quantità', 'Scatola', 'Foto', 'Note'],
};

/* ------------------------------------------------------------------ */
/* Menu nel foglio e preparazione                                      */
/* ------------------------------------------------------------------ */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Magazzino')
    .addItem('Prepara il foglio', 'preparaDalMenu')
    .addToUi();
}

function preparaDalMenu() {
  const esito = prepara();
  let testo = 'Foglio pronto.';
  if (esito.nuovoAdmin) {
    testo += '\n\nHo creato il tuo utente amministratore nel foglio "Utenti". ' +
             'Il codice personale è nella colonna Codice: tienilo per te.';
  }
  SpreadsheetApp.getUi().alert(testo);
}

/** Crea i fogli e le colonne mancanti, la cartella delle foto e il primo utente. */
function prepara() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  for (const nome in FOGLI) {
    let foglio = ss.getSheetByName(nome);
    if (!foglio) foglio = ss.insertSheet(nome);
    const intestazioni = FOGLI[nome];
    const presenti = foglio.getLastColumn() > 0
      ? foglio.getRange(1, 1, 1, foglio.getLastColumn()).getValues()[0].map(String)
      : [];
    const mancanti = intestazioni.filter(h => presenti.indexOf(h) < 0);
    if (mancanti.length) {
      const da = presenti.filter(h => h !== '').length + 1;
      foglio.getRange(1, da, 1, mancanti.length).setValues([mancanti]);
    }
    foglio.setFrozenRows(1);
    foglio.getRange(1, 1, 1, foglio.getLastColumn()).setFontWeight('bold');
    const mappa = mappaColonne(foglio);
    (COLONNE_TESTO[nome] || []).forEach(c => {
      foglio.getRange(1, mappa[c] + 1, foglio.getMaxRows(), 1).setNumberFormat('@');
    });
  }
  const foglio1 = ss.getSheetByName('Foglio1') || ss.getSheetByName('Sheet1');
  if (foglio1 && foglio1.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(foglio1);

  cartellaFoto();

  let nuovoAdmin = false;
  const utenti = leggi('Utenti');
  if (!utenti.some(u => String(u.Ruolo) === 'admin')) {
    aggiungiRiga('Utenti', {
      Nome: 'Amministratore', Codice: nuovoCodice(), Ruolo: 'admin',
      Attivo: true, CreatoIl: new Date(),
    });
    nuovoAdmin = true;
  }
  PropertiesService.getScriptProperties().setProperty('versioneDati', String(VERSIONE_DATI));
  return { nuovoAdmin: nuovoAdmin };
}

function cartellaFoto() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('cartellaFoto');
  if (id) {
    try { return DriveApp.getFolderById(id); } catch (e) { /* cancellata: la ricreo */ }
  }
  const nome = 'Magazzino - Foto';
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let cartella;
  const genitori = DriveApp.getFileById(ss.getId()).getParents();
  cartella = genitori.hasNext() ? genitori.next().createFolder(nome) : DriveApp.createFolder(nome);
  props.setProperty('cartellaFoto', cartella.getId());
  return cartella;
}

/* ------------------------------------------------------------------ */
/* Ingresso delle richieste dall'app                                   */
/* ------------------------------------------------------------------ */

function doGet() {
  return json({ ok: true, servizio: 'magazzino', versione: VERSIONE_DATI });
}

function doPost(e) {
  let richiesta;
  try {
    richiesta = JSON.parse(e.postData.contents);
  } catch (err) {
    return json({ ok: false, errore: 'Richiesta non leggibile.' });
  }
  try {
    const utente = trovaUtente(richiesta.codice);
    if (!utente) return json({ ok: false, errore: 'Codice non valido o utente disattivato.', accesso: false });
    const azione = AZIONI[richiesta.azione];
    if (!azione) return json({ ok: false, errore: 'Azione sconosciuta: ' + richiesta.azione });
    if (azione.admin && utente.Ruolo !== 'admin') return json({ ok: false, errore: 'Solo l\'amministratore può farlo.' });
    let risultato;
    if (azione.scrive) {
      const lock = LockService.getScriptLock();
      lock.waitLock(20000);
      try { risultato = azione.fn(richiesta.dati || {}, utente); }
      finally { lock.releaseLock(); }
    } else {
      risultato = azione.fn(richiesta.dati || {}, utente);
    }
    risultato.ok = true;
    return json(risultato);
  } catch (err) {
    return json({ ok: false, errore: err.message || String(err) });
  }
}

const AZIONI = {
  accedi:          { fn: (d, u) => ({ utente: pubblico(u) }) },
  elenco:          { fn: (d, u) => elenco(u) },
  salvaScaffale:   { scrive: true, fn: (d, u) => conElenco(salva('Scaffali', d, u), u) },
  eliminaScaffale: { scrive: true, fn: (d, u) => conElenco(elimina('Scaffali', d.ID, u), u) },
  salvaScatola:    { scrive: true, fn: (d, u) => conElenco(salva('Scatole', d, u), u) },
  eliminaScatola:  { scrive: true, fn: (d, u) => conElenco(elimina('Scatole', d.ID, u), u) },
  salvaOggetto:    { scrive: true, fn: (d, u) => conElenco(salva('Oggetti', d, u), u) },
  eliminaOggetto:  { scrive: true, fn: (d, u) => conElenco(elimina('Oggetti', d.ID, u), u) },
  caricaFoto:      { scrive: true, fn: (d, u) => caricaFoto(d, u) },
  utenti:          { admin: true, fn: () => ({ utenti: leggi('Utenti').map(u => ({
                       Nome: u.Nome, Ruolo: u.Ruolo, Attivo: attivo(u), Codice: u.Codice })) }) },
  creaUtente:      { admin: true, scrive: true, fn: (d, u) => creaUtente(d, u) },
  attivaUtente:    { admin: true, scrive: true, fn: (d, u) => attivaUtente(d, u) },
};

/* ------------------------------------------------------------------ */
/* Azioni                                                              */
/* ------------------------------------------------------------------ */

function elenco(utente) {
  const pulisci = righe => righe.map(r => { delete r._riga; return r; });
  return {
    utente: pubblico(utente),
    foglio: utente.Ruolo === 'admin' ? SpreadsheetApp.getActiveSpreadsheet().getUrl() : '',
    scaffali: pulisci(leggi('Scaffali')),
    scatole: pulisci(leggi('Scatole')),
    oggetti: pulisci(leggi('Oggetti')),
    ora: new Date().toISOString(),
  };
}

function conElenco(risultato, utente) {
  const tutto = elenco(utente);
  for (const k in tutto) risultato[k] = tutto[k];
  return risultato;
}

function salva(tipo, dati, utente) {
  const valori = {};
  MODIFICABILI[tipo].forEach(c => {
    if (dati[c] !== undefined) valori[c] = pulito(dati[c]);
  });
  if (valori['Quantità'] !== undefined && valori['Quantità'] !== '') {
    const n = Number(String(valori['Quantità']).replace(',', '.'));
    if (!isFinite(n) || n < 0) throw new Error('La quantità deve essere un numero (oppure lasciala vuota).');
    valori['Quantità'] = n;
  }

  const righe = leggi(tipo);
  const esistente = dati.ID ? righe.find(r => r.ID === String(dati.ID)) : null;
  if (dati.ID && !esistente) throw new Error('Non trovo più questo elemento: forse qualcuno l\'ha eliminato.');
  const finale = Object.assign({}, esistente || {}, valori);

  // Controlli
  if (tipo === 'Scaffali') {
    if (!finale.Codice) throw new Error('Serve il codice dello scaffale.');
    if (righe.some(r => r !== esistente && uguali(r.Codice, finale.Codice)))
      throw new Error('Esiste già uno scaffale con codice ' + finale.Codice + '.');
  }
  if (tipo === 'Scatole') {
    if (!finale.Numero) throw new Error('Serve il numero della scatola.');
    if (righe.some(r => r !== esistente && uguali(r.Numero, finale.Numero)))
      throw new Error('Esiste già la scatola ' + finale.Numero + '.');
    if (finale.Scaffale && !leggi('Scaffali').some(s => uguali(s.Codice, finale.Scaffale)))
      throw new Error('Lo scaffale ' + finale.Scaffale + ' non esiste: crealo prima.');
  }
  if (tipo === 'Oggetti') {
    if (!finale.Nome) throw new Error('Serve il nome dell\'oggetto.');
    if (!finale.Scatola) throw new Error('Indica in quale scatola si trova.');
    if (!leggi('Scatole').some(s => uguali(s.Numero, finale.Scatola)))
      throw new Error('La scatola ' + finale.Scatola + ' non esiste: creala prima.');
  }
  // Uso sempre la forma "ufficiale" di codici e numeri (maiuscole/minuscole).
  if (tipo === 'Scatole' && finale.Scaffale) finale.Scaffale = leggi('Scaffali').find(s => uguali(s.Codice, finale.Scaffale)).Codice;
  if (tipo === 'Oggetti') finale.Scatola = leggi('Scatole').find(s => uguali(s.Numero, finale.Scatola)).Numero;

  const ora = new Date();
  let record;
  if (esistente) {
    valori.ModificatoDa = utente.Nome;
    valori.ModificatoIl = ora;
    if (tipo === 'Scatole' && valori.Scaffale !== undefined) valori.Scaffale = finale.Scaffale;
    if (tipo === 'Oggetti' && valori.Scatola !== undefined) valori.Scatola = finale.Scatola;
    aggiornaRiga(tipo, esistente._riga, valori);
    record = Object.assign({}, esistente, valori);
    // Se cambia un codice, aggiorno chi lo usa.
    if (tipo === 'Scaffali' && esistente.Codice !== finale.Codice)
      rinomina('Scatole', 'Scaffale', esistente.Codice, finale.Codice);
    if (tipo === 'Scatole' && esistente.Numero !== finale.Numero)
      rinomina('Oggetti', 'Scatola', esistente.Numero, finale.Numero);
    registra(utente, 'modifica', tipo, esistente.ID, descrivi(tipo, record));
  } else {
    record = Object.assign({}, finale, {
      ID: nuovoId(tipo, righe), CreatoDa: utente.Nome, CreatoIl: ora,
    });
    aggiungiRiga(tipo, record);
    registra(utente, 'crea', tipo, record.ID, descrivi(tipo, record));
  }
  delete record._riga;
  return { record: serializza(record) };
}

function elimina(tipo, id, utente) {
  const r = leggi(tipo).find(x => x.ID === String(id));
  if (!r) throw new Error('Elemento già eliminato.');
  if (tipo === 'Scaffali') {
    const n = leggi('Scatole').filter(s => uguali(s.Scaffale, r.Codice)).length;
    if (n) throw new Error('Lo scaffale contiene ancora ' + n + ' scatole: spostale prima.');
  }
  if (tipo === 'Scatole') {
    const n = leggi('Oggetti').filter(o => uguali(o.Scatola, r.Numero)).length;
    if (n) throw new Error('La scatola contiene ancora ' + n + ' oggetti: spostali o eliminali prima.');
  }
  foglio(tipo).deleteRow(r._riga);
  registra(utente, 'elimina', tipo, r.ID, descrivi(tipo, r));
  return {};
}

function caricaFoto(dati, utente) {
  if (!dati.base64) throw new Error('Foto mancante.');
  const tipo = dati.tipo || 'image/jpeg';
  const byte = Utilities.base64Decode(dati.base64);
  if (byte.length > 3 * 1024 * 1024) throw new Error('Foto troppo grande.');
  const nome = (dati.nome || 'foto') + ' ' + Utilities.formatDate(new Date(), 'Europe/Rome', 'yyyy-MM-dd HHmmss') + '.jpg';
  const file = cartellaFoto().createFile(Utilities.newBlob(byte, tipo, nome));
  // Chi ha il link può vedere la foto: serve perché l'app la mostri senza login Google.
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  registra(utente, 'foto', 'Foto', file.getId(), nome);
  return { foto: file.getId() };
}

function creaUtente(dati, admin) {
  const nome = pulito(dati.Nome);
  if (!nome) throw new Error('Serve il nome.');
  if (leggi('Utenti').some(u => uguali(u.Nome, nome))) throw new Error('Esiste già un utente ' + nome + '.');
  const u = { Nome: nome, Codice: nuovoCodice(), Ruolo: dati.Ruolo === 'admin' ? 'admin' : 'utente',
              Attivo: true, CreatoIl: new Date() };
  aggiungiRiga('Utenti', u);
  registra(admin, 'crea', 'Utenti', nome, u.Ruolo);
  return { utente: { Nome: u.Nome, Ruolo: u.Ruolo, Attivo: true, Codice: u.Codice } };
}

function attivaUtente(dati, admin) {
  const u = leggi('Utenti').find(x => uguali(x.Nome, dati.Nome));
  if (!u) throw new Error('Utente non trovato.');
  if (uguali(u.Nome, admin.Nome) && !dati.Attivo) throw new Error('Non puoi disattivare te stesso.');
  aggiornaRiga('Utenti', u._riga, { Attivo: !!dati.Attivo });
  registra(admin, dati.Attivo ? 'riattiva' : 'disattiva', 'Utenti', u.Nome, '');
  return {};
}

/* ------------------------------------------------------------------ */
/* Lettura e scrittura del foglio                                      */
/* ------------------------------------------------------------------ */

function foglio(nome) {
  const f = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(nome);
  if (!f) throw new Error('Manca il foglio "' + nome + '": usa il menu Magazzino → Prepara il foglio.');
  return f;
}

function mappaColonne(f) {
  const ultima = f.getLastColumn();
  const mappa = {};
  if (!ultima) return mappa;
  f.getRange(1, 1, 1, ultima).getValues()[0].forEach((h, i) => {
    h = String(h).trim();
    if (h && mappa[h] === undefined) mappa[h] = i;
  });
  return mappa;
}

/** Tutte le righe come oggetti {colonna: valore}, con _riga = numero di riga nel foglio. */
function leggi(nome) {
  const f = foglio(nome);
  const ultimaRiga = f.getLastRow();
  const mappa = mappaColonne(f);
  if (ultimaRiga < 2) return [];
  const valori = f.getRange(2, 1, ultimaRiga - 1, f.getLastColumn()).getValues();
  const righe = [];
  valori.forEach((v, i) => {
    if (v.every(x => x === '' || x === null)) return;
    const r = { _riga: i + 2 };
    for (const c in mappa) r[c] = valore(v[mappa[c]]);
    if (nome !== 'Utenti' && nome !== 'Registro' && !r.ID) return; // riga scritta a mano senza ID
    righe.push(r);
  });
  return righe;
}

function valore(x) {
  if (x instanceof Date) return x.toISOString();
  if (typeof x === 'string') return x.trim();
  return x;
}

function aggiungiRiga(nome, dati) {
  const f = foglio(nome);
  const mappa = mappaColonne(f);
  const riga = new Array(f.getLastColumn()).fill('');
  for (const c in dati) if (mappa[c] !== undefined) riga[mappa[c]] = dati[c];
  f.appendRow(riga);
}

function aggiornaRiga(nome, numeroRiga, valori) {
  const f = foglio(nome);
  const mappa = mappaColonne(f);
  for (const c in valori) {
    if (mappa[c] !== undefined) f.getRange(numeroRiga, mappa[c] + 1).setValue(valori[c]);
  }
}

function rinomina(nome, colonna, vecchio, nuovo) {
  leggi(nome).forEach(r => {
    if (uguali(r[colonna], vecchio)) aggiornaRiga(nome, r._riga, { [colonna]: nuovo });
  });
}

function registra(utente, azione, tipo, id, dettagli) {
  try {
    aggiungiRiga('Registro', { Data: new Date(), Utente: utente.Nome, Azione: azione,
                               Tipo: tipo, ID: id, Dettagli: dettagli });
  } catch (e) { /* il registro non deve bloccare il lavoro */ }
}

/* ------------------------------------------------------------------ */
/* Utilità                                                             */
/* ------------------------------------------------------------------ */

function trovaUtente(codice) {
  if (!codice) return null;
  return leggi('Utenti').find(u => String(u.Codice) === String(codice).trim() && attivo(u)) || null;
}

function attivo(u) {
  return u.Attivo === true || String(u.Attivo).toUpperCase() === 'TRUE' ||
         String(u.Attivo).toUpperCase() === 'VERO' || String(u.Attivo) === 'sì';
}

function pubblico(u) { return { nome: u.Nome, ruolo: u.Ruolo === 'admin' ? 'admin' : 'utente' }; }

function pulito(x) {
  if (x === null || x === undefined) return '';
  if (typeof x === 'number') return x;
  return String(x).trim();
}

function uguali(a, b) {
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}

function serializza(r) {
  const o = {};
  for (const k in r) o[k] = valore(r[k]);
  return o;
}

function descrivi(tipo, r) {
  if (tipo === 'Scaffali') return 'Scaffale ' + r.Codice;
  if (tipo === 'Scatole') return 'Scatola ' + r.Numero + (r.Scaffale ? ' su ' + r.Scaffale : '');
  if (tipo === 'Oggetti') return r.Nome + ' in scatola ' + r.Scatola;
  return '';
}

// Codici corti, senza lettere che si confondono (0/O, 1/I/L): adatti a un QR o a essere letti a voce.
const ALFABETO = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

function casuale(lunghezza) {
  let s = '';
  for (let i = 0; i < lunghezza; i++) s += ALFABETO.charAt(Math.floor(Math.random() * ALFABETO.length));
  return s;
}

function nuovoId(tipo, righe) {
  const prefisso = { Scaffali: 'S', Scatole: 'B', Oggetti: 'O' }[tipo];
  const usati = {};
  righe.forEach(r => { usati[r.ID] = true; });
  let id;
  do { id = prefisso + casuale(tipo === 'Oggetti' ? 8 : 6); } while (usati[id]);
  return id;
}

function nuovoCodice() { return casuale(12); }

function json(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
