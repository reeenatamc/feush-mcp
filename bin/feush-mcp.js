#!/usr/bin/env node
// Lanzador de `feu mcp` para npx: usa el feu instalado o descarga el oficial de feush.com,
// comprueba su firma y lo deja en caché. Todo lo que no es MCP va a stderr: stdout es del protocolo.
'use strict';

const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');

const BASE = process.env.FEU_DOWNLOAD_BASE || 'https://feush.com/descargas';
const MAX_BYTES = 64 * 1024 * 1024;
// La misma llave pública con la que la app y `feu update` comprueban las versiones
const PUBLIC_KEY_B64 =
  'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDFCNEE3NUM1MTI3RENCQzYK' +
  'UldUR3kzMFN4WFZLRzhtaFRsRGlzTzJRbnQrQmt3M2MycGhLNWc2ODQ3N2syYXNaTFR5MjZZaGwK';

function log(message) {
  process.stderr.write(`feush-mcp: ${message}\n`);
}

function platformArchive() {
  const { platform, arch } = process;
  if (platform === 'win32' && arch === 'x64') return { name: 'windows-x86_64', ext: 'zip', exe: 'feu.exe' };
  if (platform === 'darwin') return { name: 'macos-universal', ext: 'tar.gz', exe: 'feu' };
  if (platform === 'linux' && arch === 'x64') return { name: 'linux-x86_64', ext: 'tar.gz', exe: 'feu' };
  throw new Error(`FeuSh is not available for ${platform} ${arch} yet. Write to hello@feush.com if you need it.`);
}

function feuOnPath() {
  const probe = spawnSync(process.platform === 'win32' ? 'feu.exe' : 'feu', ['--version'], { encoding: 'utf8' });
  return probe.status === 0 ? (process.platform === 'win32' ? 'feu.exe' : 'feu') : null;
}

function cacheDir() {
  const root = process.platform === 'win32'
    ? process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
    : process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(root, 'feush-mcp');
}

function download(url, redirects = 5) {
  return new Promise((resolve, reject) => {
    if (!url.startsWith('https://') && !/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) {
      reject(new Error(`refusing a non-HTTPS download: ${url}`));
      return;
    }
    const client = url.startsWith('https://') ? https : require('node:http');
    const request = client.get(url, { headers: { 'User-Agent': 'feush-mcp' } }, (response) => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location && redirects > 0) {
        response.resume();
        resolve(download(new URL(response.headers.location, url).toString(), redirects - 1));
        return;
      }
      if (response.statusCode !== 200) {
        response.resume();
        reject(new Error(`download failed (${response.statusCode}): ${url}`));
        return;
      }
      const chunks = [];
      let size = 0;
      response.on('data', (chunk) => {
        size += chunk.length;
        if (size > MAX_BYTES) request.destroy(new Error('download too large'));
        else chunks.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(chunks)));
      response.on('error', reject);
    });
    request.setTimeout(5 * 60 * 1000, () => request.destroy(new Error('download timed out')));
    request.on('error', reject);
  });
}

// Formato minisign (el de Tauri): las firmas y la llave vienen en base64 sobre el texto completo
function minisignLines(b64) {
  return Buffer.from(b64.toString().trim(), 'base64').toString('utf8').split('\n').map((line) => line.trim());
}

function ed25519Key(raw) {
  const der = Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), raw]);
  return crypto.createPublicKey({ key: der, format: 'der', type: 'spki' });
}

function verifySignature(file, sigFileB64, expectedName) {
  const keyBytes = Buffer.from(minisignLines(PUBLIC_KEY_B64)[1], 'base64');
  const lines = minisignLines(sigFileB64);
  const sig = Buffer.from(lines[1], 'base64');
  const trusted = lines[2].replace(/^trusted comment: /, '');
  const globalSig = Buffer.from(lines[3], 'base64');
  const algorithm = sig.subarray(0, 2).toString('latin1');
  if (!sig.subarray(2, 10).equals(keyBytes.subarray(2, 10))) throw new Error('signed with a different key');
  const key = ed25519Key(keyBytes.subarray(10, 42));
  const message = algorithm === 'ED' ? crypto.createHash('blake2b512').update(file).digest() : file;
  if (!crypto.verify(null, message, key, sig.subarray(10, 74))) throw new Error('invalid signature');
  const signedComment = Buffer.concat([sig.subarray(10, 74), Buffer.from(trusted, 'utf8')]);
  if (!crypto.verify(null, signedComment, key, globalSig)) throw new Error('invalid trusted comment');
  // El comentario firmado dice qué archivo es: impide pasar el paquete de otra plataforma
  const named = /\tfile:(\S+)/.exec(trusted);
  if (!named || !named[1].startsWith('feu-') || !named[1].endsWith(expectedName)) {
    throw new Error('the signature belongs to another file');
  }
  return named[1];
}

function extract(archivePath, target) {
  // tar viene en Windows 10 y posteriores y también abre zip. Se usa el del sistema: el tar de Git
  // confunde «C:» con un servidor remoto.
  const tar = process.platform === 'win32'
    ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe')
    : 'tar';
  const result = spawnSync(tar, ['-xf', archivePath, '-C', target], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (result.status !== 0) throw new Error('could not extract feu');
}

async function installedFeu() {
  const target = platformArchive();
  const file = `feu-${target.name}.${target.ext}`;
  const dir = cacheDir();
  const exe = path.join(dir, 'bin', target.exe);
  if (fs.existsSync(exe) && process.env.FEUSH_MCP_REFRESH !== '1') return exe;

  log(`downloading ${file} from ${BASE}`);
  const [archive, signature] = await Promise.all([download(`${BASE}/${file}`), download(`${BASE}/${file}.sig`)]);
  const signedName = verifySignature(archive, signature, `-${target.name}.${target.ext}`);
  log(`signature OK (${signedName})`);

  const staging = fs.mkdtempSync(path.join(os.tmpdir(), 'feush-mcp-'));
  try {
    const archivePath = path.join(staging, file);
    fs.writeFileSync(archivePath, archive);
    fs.mkdirSync(path.join(staging, 'out'));
    extract(archivePath, path.join(staging, 'out'));
    fs.mkdirSync(path.join(dir, 'bin'), { recursive: true });
    fs.copyFileSync(path.join(staging, 'out', target.exe), exe);
    if (process.platform !== 'win32') fs.chmodSync(exe, 0o755);
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
  return exe;
}

async function main() {
  const feu = process.env.FEUSH_MCP_REFRESH === '1' ? null : feuOnPath();
  const exe = feu || (await installedFeu());
  const child = spawn(exe, ['mcp', ...process.argv.slice(2)], { stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => child.kill(signal));
  child.on('exit', (code, signal) => process.exit(signal ? 1 : code ?? 1));
}

if (require.main === module) {
  main().catch((error) => {
    log(error.message);
    process.exit(1);
  });
}

module.exports = { verifySignature, platformArchive };
