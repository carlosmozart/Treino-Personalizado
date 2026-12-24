#!/usr/bin/env node
// Abre o APK (ou AAB) pronto e confere se ele leva o app certo (KT02): os arquivos são os mesmos do
// build em app/dist, sem sobra de outra versão nem mapa de código, e a versão, o id e a assinatura
// são os esperados. Sai com erro se algo estiver fora do lugar.
//
//   node scripts/check-apk.mjs <pacote>                       pacote de debug
//   node scripts/check-apk.mjs <pacote> --teste               APK de teste (id com .novo)
//   node scripts/check-apk.mjs <pacote> --oficial [--mesma-chave <apk publicado>]
//                                                             release: recusa a chave de debug e, com
//                                                             o APK anterior, uma chave diferente
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { versionCodeOf } from './release-check.mjs';
import { packagedWebFiles, versionOfHtml } from './web-files.mjs';
import { readZip } from './zip.mjs';

export const APP_ID = 'com.treinopersonalizado.app';
/** O que o próprio Capacitor põe ao lado do app. */
const CAPACITOR_FILES = new Set(['cordova.js', 'cordova_plugins.js']);

/** Confere os arquivos do app dentro do pacote contra os do build. Lista vazia = tudo certo. */
export function checkContent(zip, expected, version) {
  const problems = [];
  const found = new Map();
  for (const file of zip) {
    const path = /^(?:base\/)?assets\/public\/(.+)$/.exec(file.name)?.[1];
    if (path && !path.endsWith('/')) found.set(path, file);
  }
  const page = found.get('index.html');
  const built = page && versionOfHtml(page.read().toString('utf8'));
  if (!page) problems.push('o pacote não tem a página do app (index.html)');
  else if (built !== version) problems.push(`o app dentro do pacote é da versão ${built ?? 'desconhecida'}, deveria ser ${version}`);
  for (const [path, content] of expected) {
    const file = found.get(path);
    if (!file) problems.push(`falta no pacote: ${path}`);
    else if (!file.read().equals(content)) problems.push(`diferente do build: ${path}`);
  }
  for (const path of found.keys()) {
    if (path.endsWith('.map')) problems.push(`mapa de código no pacote: ${path}`);
    else if (!expected.has(path) && !CAPACITOR_FILES.has(path)) problems.push(`não faz parte do build: ${path}`);
  }
  return problems;
}

/** Confere o id e a versão que o Android enxerga (saída do "aapt2 dump badging"). */
export function checkBadging(text, version, test) {
  const [, id, code, name] = /^package: name='([^']*)' versionCode='([^']*)' versionName='([^']*)'/m.exec(text) ?? [];
  const problems = [];
  const same = (label, got, want) => { if (got !== want) problems.push(`${label}: está ${got ?? 'ausente'}, deveria ser ${want}`); };
  same('id do app', id, test ? `${APP_ID}.novo` : APP_ID);
  same('versionName', name, test ? `${version}-novo` : version);
  same('versionCode', code, String(versionCodeOf(version)));
  return problems;
}

/** O certificado que assinou (saída do "apksigner verify --print-certs"). */
export function signerOf(text) {
  return { hash: /certificate SHA-256 digest: ([0-9a-f]{64})/i.exec(text)?.[1], debug: /certificate DN: .*CN=Android Debug/i.test(text) };
}

function buildTool(name) {
  const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(process.env.LOCALAPPDATA ?? homedir(), 'Android', 'Sdk')]
    .find(dir => dir && existsSync(join(dir, 'build-tools')));
  const latest = sdk && readdirSync(join(sdk, 'build-tools')).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })).at(-1);
  if (!latest) throw new Error('não achei o Android SDK (build-tools). Defina ANDROID_HOME');
  return join(sdk, 'build-tools', latest, name);
}

function output(command, args) {
  const r = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (r.error || r.status !== 0) throw new Error(`${command} falhou: ${r.error?.message ?? (r.stderr || r.stdout).trim()}`);
  return r.stdout;
}
const badging = apk => output(buildTool(process.platform === 'win32' ? 'aapt2.exe' : 'aapt2'), ['dump', 'badging', apk]);
// o apksigner é um script no Windows; pelo .jar funciona igual nos dois
const signer = apk => signerOf(output(process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'java') : 'java',
  ['-jar', join(dirname(buildTool('x')), 'lib', 'apksigner.jar'), 'verify', '--print-certs', apk]));

async function main(args) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const previousAt = args.indexOf('--mesma-chave');
  const previous = previousAt >= 0 ? args[previousAt + 1] : undefined;
  const target = args.find((a, i) => !a.startsWith('--') && (previousAt < 0 || i !== previousAt + 1));
  const official = args.includes('--oficial');
  if (!target || (previousAt >= 0 && !previous)) throw new Error('uso: node scripts/check-apk.mjs <pacote> [--teste | --oficial [--mesma-chave <apk>]]');

  const { version } = JSON.parse(await readFile(join(root, 'app', 'package.json'), 'utf8'));
  const expected = await packagedWebFiles(join(root, 'app', 'dist'));
  const bytes = await readFile(target);
  const problems = checkContent(readZip(bytes), expected, version);
  let signature = 'não conferida';
  if (target.endsWith('.aab')) console.log('AAB: o id, a versão e a assinatura não são conferidos aqui (só o conteúdo).');
  else {
    problems.push(...checkBadging(badging(target), version, args.includes('--teste')));
    const cert = signer(target);
    signature = `${cert.hash}${cert.debug ? ' (chave de debug)' : ''}`;
    if (!cert.hash) problems.push('o pacote não está assinado');
    if (official && cert.debug) problems.push('assinado com a chave de debug: o Android recusaria a atualização');
    if (previous) {
      const before = signer(previous).hash;
      if (!before || before !== cert.hash) problems.push(`assinado com outra chave (${cert.hash}); a versão publicada usa ${before}`);
    }
  }
  if (problems.length) {
    console.error(`\n${target}: ${problems.length} ${problems.length === 1 ? 'problema' : 'problemas'}:`);
    for (const p of problems.slice(0, 40)) console.error(`  - ${p}`);
    if (problems.length > 40) console.error(`  … e mais ${problems.length - 40}`);
    process.exit(1);
  }
  console.log(`${target}: app ${version}, ${expected.size} arquivos iguais aos do build.`);
  console.log(`Assinatura: ${signature}`);
  console.log(`SHA-256: ${createHash('sha256').update(bytes).digest('hex')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error => { console.error(`Conferência do pacote: ${error.message}`); process.exit(1); });
}
