import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createGameServer, prepareData, lanAddresses, assertPortAvailable, startServer } from '../scripts/server.mjs';

async function fixture(t, host = '127.0.0.1') {
  const root = await mkdtemp(path.join(tmpdir(), 'moon-station-test-'));
  const publicDir = path.join(root, 'public');
  await mkdir(publicDir);
  await Promise.all([
    writeFile(path.join(publicDir, 'index.html'), '<!doctype html><title>月の駅</title>', 'utf8'),
    writeFile(path.join(publicDir, 'app.js'), 'export const ready = true;', 'utf8'),
    writeFile(path.join(publicDir, 'style.css'), 'body { color: navy; }', 'utf8'),
    writeFile(path.join(root, 'BRIEF.md'), '非公開の制作資料', 'utf8'),
    writeFile(path.join(root, 'station01.json'), '{"schemaVersion":1,"station":{"id":"station01"}}', 'utf8')
  ]);
  await prepareData({ root, publicDir });
  const server = createGameServer({ publicDir });
  await new Promise(resolve => server.listen(0, host, resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  return { root, publicDir, port: server.address().port };
}

function request(port, pathname, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path: pathname, method }, res => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

test('publicのHTML・ESモジュール・CSS・生成JSONを適切なMIMEで配信する', async t => {
  const { port } = await fixture(t);
  for (const [url, mime] of [['/', 'text/html'], ['/app.js', 'text/javascript'], ['/style.css', 'text/css'], ['/data/station01.json', 'application/json']]) {
    const response = await request(port, url);
    assert.equal(response.status, 200);
    assert.ok(response.headers['content-type'].startsWith(mime));
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
  }
});

test('rootの資料・親ディレクトリー・隠しファイルを配信しない', async t => {
  const { port } = await fixture(t);
  for (const url of ['/BRIEF.md', '/station01.json', '/../BRIEF.md', '/%2e%2e/BRIEF.md', '/%2e%2e%2fBRIEF.md', '/..%5cBRIEF.md', '/C:/Windows/win.ini', '/.git/config', '/data/', '/missing.html']) {
    const response = await request(port, url);
    assert.ok([403, 404].includes(response.status), `${url}: ${response.status}`);
    assert.ok(!response.body.includes('非公開の制作資料'));
  }
});

test('HEADには本文を付けず、POSTと壊れたURLを拒否する', async t => {
  const { port } = await fixture(t);
  const head = await request(port, '/', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.body, '');
  assert.equal((await request(port, '/', 'POST')).status, 405);
  assert.equal((await request(port, '/%E0%A4%A')).status, 400);
});

test('データは起動準備のたびに単一ソースから生成する', async t => {
  const { root, publicDir } = await fixture(t);
  const updated = '{"schemaVersion":1,"station":{"id":"updated"}}';
  await writeFile(path.join(root, 'station01.json'), updated, 'utf8');
  await prepareData({ root, publicDir });
  assert.equal(await readFile(path.join(publicDir, 'data', 'station01.json'), 'utf8'), updated);
});

test('LAN表示は外部IPv4を重複なく取り出す', () => {
  assert.deepEqual(lanAddresses({ loopback: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }], wifi: [{ family: 'IPv4', internal: false, address: '192.168.1.23' }, { family: 'IPv6', internal: false, address: 'fe80::1' }], duplicate: [{ family: 4, internal: false, address: '192.168.1.23' }] }), ['192.168.1.23']);
});

test('既存のloopbackまたはLANサーバーがあればdev/dev:lanの両方を開始前に拒否する', async t => {
  for (const host of ['127.0.0.1', '0.0.0.0']) {
    const { port } = await fixture(t, host);
    await assert.rejects(assertPortAvailable(port), { code: 'EADDRINUSE', port });
    for (const lan of [false, true]) {
      await assert.rejects(startServer({ lan, port }), { code: 'EADDRINUSE', port });
    }
    // The probe must not disrupt the already-running server.
    assert.equal((await request(port, '/')).status, 200);
  }
});

test('自動割当ポート0は使用中確認の対象外にする', async () => {
  await assert.doesNotReject(assertPortAvailable(0));
});
