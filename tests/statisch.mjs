// Kleiner Server für die Tests: liefert das Repo aus wie GitHub Pages unter /Saga/.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const WURZEL = fileURLToPath(new URL('..', import.meta.url));
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };

/**
 * lage gilt für jede Anfrage neu, darf sich also zwischendurch ändern (tests/update.test.mjs):
 *   wurzel   ein anderer Ordner statt des Repos; dort werden Dateien ausgetauscht wie bei einer Auslieferung
 *   haltbar  Sekunden, die der Browser Dateien ohne Nachfrage wiederverwendet; GitHub Pages gibt 600
 *   netz     netz(pfad) === false: Die Verbindung bricht ab, als wäre das Netz weg
 */
export async function starteStatisch(port = 0, lage = {}) {
  const server = http.createServer(async (req, res) => {
    const wurzel = lage.wurzel || WURZEL;
    let pfad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (lage.netz && !lage.netz(pfad)) return req.socket.destroy();
    if (!pfad.startsWith('/Saga/')) { res.writeHead(404); return res.end(); }
    pfad = pfad.slice('/Saga'.length);
    if (pfad.endsWith('/')) pfad += 'index.html';
    const datei = normalize(join(wurzel, pfad));
    if (!datei.startsWith(wurzel)) { res.writeHead(403); return res.end(); }
    try {
      const inhalt = await readFile(datei);
      res.writeHead(200, { 'content-type': TYPEN[extname(datei)] || 'application/octet-stream', 'cache-control': lage.haltbar ? `max-age=${lage.haltbar}` : 'no-cache' });
      res.end(inhalt);
    } catch { res.writeHead(404); res.end(); }
  });
  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}/Saga`;
  return { url, schliessen: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r); }) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const s = await starteStatisch(Number(process.argv[2]) || 8300);
  console.log(`${s.url}/`);
}
