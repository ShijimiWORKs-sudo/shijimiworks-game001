import http from 'node:http';
import net from 'node:net';
import { readFile, writeFile, mkdir, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { networkInterfaces } from 'node:os';

export const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const publicRoot = path.join(projectRoot, 'public');

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8'
};

function isInside(directory, target) {
  const relative = path.relative(directory, target);
  return relative !== '' && relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

/** Generate the served copy; station01.json at the project root stays authoritative. */
export async function prepareData({ root = projectRoot, publicDir = publicRoot } = {}) {
  const source = await readFile(path.join(root, 'station01.json'), 'utf8');
  JSON.parse(source); // Fail clearly at startup if the editable source has invalid JSON.
  const outputDir = path.join(publicDir, 'data');
  await mkdir(outputDir, { recursive: true });
  await writeFile(path.join(outputDir, 'station01.json'), source, 'utf8');
}

/** Only files under publicDir are ever served. No directory listing or workspace fallback. */
export function createGameServer({ publicDir = publicRoot } = {}) {
  const root = path.resolve(publicDir);
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'same-origin');
    const error = (status, text) => {
      res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(req.method === 'HEAD' ? undefined : text);
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD');
      return error(405, 'このサーバーはファイルの閲覧専用です。');
    }
    let pathname;
    try {
      pathname = decodeURIComponent((req.url || '/').split('?')[0]);
    } catch {
      return error(400, 'URLを読み取れません。');
    }
    if (!pathname.startsWith('/') || pathname.includes('\\') || pathname.includes('\0') || pathname.includes(':')) {
      return error(403, 'この場所は公開していません。');
    }
    const segments = pathname.split('/');
    if (segments.some(segment => segment === '..' || segment.startsWith('.'))) {
      return error(403, 'この場所は公開していません。');
    }
    const candidate = path.resolve(root, pathname === '/' ? 'index.html' : `.${pathname}`);
    if (!isInside(root, candidate)) return error(403, 'この場所は公開していません。');
    try {
      const [resolvedRoot, resolvedFile] = await Promise.all([realpath(root), realpath(candidate)]);
      if (!isInside(resolvedRoot, resolvedFile)) return error(403, 'この場所は公開していません。');
      if (!(await stat(resolvedFile)).isFile()) return error(404, 'ページが見つかりません。');
      const mime = mimeTypes[path.extname(resolvedFile).toLowerCase()];
      if (!mime) return error(404, 'この種類のファイルは公開していません。');
      const body = await readFile(resolvedFile);
      res.writeHead(200, { 'Content-Type': mime, 'Content-Length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch (cause) {
      if (cause.code === 'ENOENT' || cause.code === 'ENOTDIR') return error(404, 'ページが見つかりません。');
      console.error('ファイルの配信に失敗しました:', cause.message);
      return error(500, 'ファイルを開けませんでした。');
    }
  });
}

export function lanAddresses(interfaces = networkInterfaces()) {
  return [...new Set(Object.values(interfaces).flat().filter(info => info && (info.family === 'IPv4' || info.family === 4) && !info.internal).map(info => info.address))];
}

/** Windows may allow a loopback and wildcard bind to share a port. Probe first. */
export async function assertPortAvailable(port) {
  if (port === 0) return; // Ephemeral ports are allocated atomically by listen().
  await new Promise((resolve, reject) => {
    const socket = net.createConnection({ host: '127.0.0.1', port });
    let settled = false;
    const finish = cause => {
      if (settled) return;
      settled = true;
      socket.destroy();
      if (cause) reject(cause);
      else resolve();
    };
    socket.once('connect', () => finish(Object.assign(new Error(`${port}番ポートは使用中です。`), { code: 'EADDRINUSE', port })));
    socket.once('error', cause => finish(cause.code === 'ECONNREFUSED' ? null : cause));
    socket.setTimeout(1000, () => finish(Object.assign(new Error(`${port}番ポートの使用状況を確認できませんでした。`), { code: 'ETIMEDOUT', port })));
  });
}

export async function startServer({ lan = false, port = 5173 } = {}) {
  await assertPortAvailable(port);
  await prepareData();
  const server = createGameServer();
  const host = lan ? '0.0.0.0' : '127.0.0.1';
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
  console.log('\n忘れ物は、月の駅で ｜ ShijimiWORKS');
  console.log(`PCで開く: http://127.0.0.1:${port}/`);
  if (lan) {
    const addresses = lanAddresses();
    if (addresses.length) for (const address of addresses) console.log(`同じWi-FiのiPhoneで開く: http://${address}:${port}/`);
    else console.log('LANのIPv4アドレスが見つかりません。Wi-Fi接続後に再起動するか、ipconfigで確認してください。');
    console.log('Windowsの許可が出たら、信頼できるプライベートネットワークのみ許可してください。');
  }
  console.log('公開範囲: public/ のゲームファイルのみ。終了: Ctrl+C\n');
  return server;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  startServer({ lan: process.argv.includes('--lan') }).catch(cause => {
    if (cause.code === 'EADDRINUSE') {
      console.error('5173番ポートは使用中です。先に起動したこのゲームを Ctrl+C で停止してから、もう一度実行してください。別のアプリが使用中なら、そのアプリの設定を確認してください。');
    } else {
      console.error(`ゲームを起動できませんでした: ${cause.message}`);
    }
    process.exitCode = 1;
  });
}
