// Server di prova: fa girare il VERO Codice.gs sul computer, con un finto Google Sheet in memoria.
// Serve per provare l'app senza toccare il foglio vero.
//
//   node dev/server-prova.js            (foglio vuoto)
//   node dev/server-prova.js --esempio  (con qualche scaffale, scatola e oggetto)
//
// Poi apri http://localhost:8787 e usa come indirizzo dello script http://localhost:8787/api
const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');

const RADICE = path.join(__dirname, '..');
const PORTA = Number(process.env.PORT) || 8787;

/* ---------- finto Google ---------- */
class Foglio {
  constructor(nome) { this.nome = nome; this.celle = []; }
  getName() { return this.nome; }
  getLastRow() { for (let r = this.celle.length; r > 0; r--) if ((this.celle[r - 1] || []).some(v => v !== '' && v !== undefined)) return r; return 0; }
  getLastColumn() { let m = 0; this.celle.forEach(r => { for (let c = r.length; c > m; c--) if (r[c - 1] !== '' && r[c - 1] !== undefined) { m = c; break; } }); return m; }
  getMaxRows() { return Math.max(1000, this.celle.length); }
  setFrozenRows() {}
  leggi(r, c) { return ((this.celle[r - 1] || [])[c - 1]) ?? ''; }
  scrivi(r, c, v) { while (this.celle.length < r) this.celle.push([]); const riga = this.celle[r - 1]; while (riga.length < c) riga.push(''); riga[c - 1] = v; }
  getRange(r, c, nr = 1, nc = 1) {
    const f = this;
    return {
      getValues() { const o = []; for (let i = 0; i < nr; i++) { const riga = []; for (let j = 0; j < nc; j++) riga.push(f.leggi(r + i, c + j)); o.push(riga); } return o; },
      setValues(v) { v.forEach((riga, i) => riga.forEach((x, j) => f.scrivi(r + i, c + j, x))); return this; },
      setValue(x) { f.scrivi(r, c, x); return this; },
      setNumberFormat() { return this; }, setFontWeight() { return this; },
    };
  }
  appendRow(v) { const r = this.getLastRow() + 1; v.forEach((x, j) => this.scrivi(r, j + 1, x)); }
  deleteRow(r) { this.celle.splice(r - 1, 1); }
}
const fogli = [new Foglio('Foglio1')];
const ss = {
  getSheetByName: n => fogli.find(f => f.nome === n) || null,
  insertSheet: n => { const f = new Foglio(n); fogli.push(f); return f; },
  getSheets: () => fogli.slice(),
  deleteSheet: f => fogli.splice(fogli.indexOf(f), 1),
  getId: () => 'foglio-prova',
  getUrl: () => 'https://docs.google.com/spreadsheets/d/foglio-prova',
};
const foto = {};
const cartella = { getId: () => 'cartella-prova', createFolder: () => cartella,
  createFile: blob => { const id = 'F' + Math.random().toString(36).slice(2, 12); foto[id] = blob; return { getId: () => id, setSharing() {} }; } };
const proprieta = {};
const contesto = {
  SpreadsheetApp: { getActiveSpreadsheet: () => ss },
  DriveApp: {
    Access: { ANYONE_WITH_LINK: 1 }, Permission: { VIEW: 1 },
    getFolderById: () => cartella, createFolder: () => cartella,
    getFileById: () => ({ getParents: () => { let dato = false; return { hasNext: () => !dato, next: () => { dato = true; return cartella; } }; } }),
  },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => proprieta[k] ?? null, setProperty: (k, v) => { proprieta[k] = v; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  Utilities: {
    base64Decode: s => Buffer.from(s, 'base64'),
    newBlob: (byte, tipo, nome) => ({ byte: Buffer.from(byte), tipo, nome }),
    formatDate: d => d.toISOString().replace(/[:T]/g, '-').slice(0, 19),
  },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ testo: s, setMimeType() { return this; } }) },
  console,
};
vm.createContext(contesto);
vm.runInContext(fs.readFileSync(path.join(RADICE, 'apps-script', 'Codice.gs'), 'utf8'), contesto, { filename: 'Codice.gs' });

const esito = contesto.prepara();
const admin = contesto.leggi('Utenti').find(u => u.Ruolo === 'admin');
console.log('Foglio di prova pronto. Fogli:', fogli.map(f => f.nome).join(', '), esito);

const chiama = (azione, dati, codice = admin.Codice) =>
  JSON.parse(contesto.doPost({ postData: { contents: JSON.stringify({ codice, azione, dati }) } }).testo);

if (process.argv.includes('--esempio')) {
  const passi = [
    ['salvaScaffale', { Codice: 'MI-A', Luogo: 'Casa Milano', Descrizione: 'Scaffale metallico in cantina' }],
    ['salvaScaffale', { Codice: 'MI-B', Luogo: 'Casa Milano', Descrizione: 'Armadio del corridoio' }],
    ['salvaScaffale', { Codice: 'TO-1', Luogo: 'Casa Torino' }],
    ['salvaScatola', { Numero: '1', Scaffale: 'MI-A', Descrizione: 'Viteria metrica M2–M4' }],
    ['salvaScatola', { Numero: '2', Scaffale: 'MI-A', Descrizione: 'Resistenze e condensatori' }],
    ['salvaScatola', { Numero: '3', Scaffale: 'MI-B', Descrizione: 'Cavi e connettori' }],
    ['salvaScatola', { Numero: '14', Scaffale: 'TO-1', Descrizione: 'Elettrico casa' }],
    ['salvaOggetto', { Nome: 'Viti M3×10 testa cilindrica', Tag: 'viteria, M3, inox', 'Quantità': '120', Scatola: '1' }],
    ['salvaOggetto', { Nome: 'Dadi M3', Tag: 'viteria, M3', 'Quantità': '200', Scatola: '1' }],
    ['salvaOggetto', { Nome: 'Rondelle M4', Tag: 'viteria, M4', Scatola: '1' }],
    ['salvaOggetto', { Nome: 'Resistenze 10k 1/4 W', Tag: 'elettronica, resistenze', 'Quantità': '50', Scatola: '2' }],
    ['salvaOggetto', { Nome: 'Condensatori elettrolitici 100 µF', Tag: 'elettronica, condensatori', Scatola: '2' }],
    ['salvaOggetto', { Nome: 'Relè 5V SRD-05VDC', Tag: 'elettronica, relè, arduino', 'Quantità': '4', Scatola: '2', Note: 'Moduli a un canale' }],
    ['salvaOggetto', { Nome: 'Connettori JST-XH 2 pin', Tag: 'connettori', Scatola: '3' }],
    ['salvaOggetto', { Nome: 'Cavo USB-C', Tag: 'cavi, usb', 'Quantità': '3', Scatola: '3' }],
    ['salvaOggetto', { Nome: 'Morsetti Wago 221', Tag: 'elettrico, morsetti', 'Quantità': '30', Scatola: '14' }],
    ['salvaOggetto', { Nome: 'Nastro isolante', Tag: 'elettrico', Scatola: '14' }],
  ];
  for (const [a, d] of passi) { const r = chiama(a, d); if (!r.ok) throw new Error(a + ': ' + r.errore); }
  console.log('Dati di esempio caricati.');
}

/* ---------- server ---------- */
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.gs': 'text/plain' };

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api' && req.method === 'POST') {
    let corpo = '';
    req.on('data', c => { corpo += c; });
    req.on('end', () => {
      const r = contesto.doPost({ postData: { contents: corpo } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(r.testo);
    });
    return;
  }
  if (url.pathname.startsWith('/foto/')) {
    const f = foto[decodeURIComponent(url.pathname.slice(6))];
    if (!f) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': f.tipo }); res.end(f.byte); return;
  }
  if (url.pathname === '/codice-admin') { res.end(admin.Codice); return; }
  let file = path.join(RADICE, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname));
  if (!file.startsWith(RADICE) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end('non trovato'); return; }
  res.writeHead(200, { 'Content-Type': TIPI[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
}).listen(PORTA, () => console.log(`Apri http://localhost:${PORTA}  ·  indirizzo script: http://localhost:${PORTA}/api`));
