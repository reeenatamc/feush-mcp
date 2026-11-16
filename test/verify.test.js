// Comprueba la firma con el paquete real publicado en feush.com (necesita internet)
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const https = require('node:https');
const { verifySignature } = require('../bin/feush-mcp.js');

function get(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'feush-mcp-test' } }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    }).on('error', reject);
  });
}

const BASE = 'https://feush.com/descargas/feu-linux-x86_64.tar.gz';

test('accepts the official package', async () => {
  const [file, sig] = await Promise.all([get(BASE), get(`${BASE}.sig`)]);
  assert.match(verifySignature(file, sig, '-linux-x86_64.tar.gz'), /^feu-.+-linux-x86_64\.tar\.gz$/);
});

test('rejects a modified package', async () => {
  const [file, sig] = await Promise.all([get(BASE), get(`${BASE}.sig`)]);
  file[100] ^= 1;
  assert.throws(() => verifySignature(file, sig, '-linux-x86_64.tar.gz'), /invalid signature/);
});

test('rejects the package of another platform', async () => {
  const [file, sig] = await Promise.all([get(BASE), get(`${BASE}.sig`)]);
  assert.throws(() => verifySignature(file, sig, '-windows-x86_64.zip'), /another file/);
});
