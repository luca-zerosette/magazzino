// Disegna le icone dell'app (PNG) senza librerie esterne: node dev/crea-icone.js
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SFONDO = [217, 72, 15];
const FORME = [ // poligoni su una tela 512x512, dal fondo verso l'alto
  { c: [255, 227, 211], p: [[256, 104], [404, 178], [256, 252], [108, 178]] },   // coperchio
  { c: [255, 255, 255], p: [[108, 178], [256, 252], [256, 414], [108, 340]] },   // lato sinistro
  { c: [246, 198, 171], p: [[256, 252], [404, 178], [404, 340], [256, 414]] },   // lato destro
  { c: [29, 27, 24],    p: [[138, 252], [226, 296], [226, 350], [138, 306]] },   // etichetta
];

function dentro(x, y, poli) {
  let si = false;
  for (let i = 0, j = poli.length - 1; i < poli.length; j = i++) {
    const [xi, yi] = poli[i], [xj, yj] = poli[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) si = !si;
  }
  return si;
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function blocco(tipo, dati) {
  const lun = Buffer.alloc(4); lun.writeUInt32BE(dati.length);
  const td = Buffer.concat([Buffer.from(tipo), dati]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([lun, td, crc]);
}

function png(lato) {
  const k = 512 / lato, SS = 4;
  const righe = Buffer.alloc(lato * (lato * 3 + 1));
  for (let y = 0; y < lato; y++) {
    righe[y * (lato * 3 + 1)] = 0;
    for (let x = 0; x < lato; x++) {
      const somma = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const px = (x + (sx + 0.5) / SS) * k, py = (y + (sy + 0.5) / SS) * k;
        let col = SFONDO;
        for (const f of FORME) if (dentro(px, py, f.p)) col = f.c;
        somma[0] += col[0]; somma[1] += col[1]; somma[2] += col[2];
      }
      const o = y * (lato * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) righe[o + i] = Math.round(somma[i] / (SS * SS));
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lato, 0); ihdr.writeUInt32BE(lato, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    blocco('IHDR', ihdr), blocco('IDAT', zlib.deflateSync(righe)), blocco('IEND', Buffer.alloc(0)),
  ]);
}

const cartella = path.join(__dirname, '..', 'icone');
fs.mkdirSync(cartella, { recursive: true });
for (const [nome, lato] of [['icona-192.png', 192], ['icona-512.png', 512], ['apple-touch-icon.png', 180]]) {
  fs.writeFileSync(path.join(cartella, nome), png(lato));
  console.log('creata', nome);
}
