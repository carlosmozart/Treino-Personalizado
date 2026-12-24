// A conferência do pacote (scripts/check-apk.mjs) precisa recusar o que já deu ou pode dar errado.
import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { checkBadging, checkContent, signerOf } from '../scripts/check-apk.mjs';
import { readZip } from '../scripts/zip.mjs';

/** Um zip de verdade, metade guardado e metade compactado. */
function zip(files) {
  const parts = [], index = [];
  let offset = 0;
  Object.entries(files).forEach(([name, text], i) => {
    const method = i % 2 ? 8 : 0, data = method ? deflateRawSync(Buffer.from(text)) : Buffer.from(text), n = Buffer.from(name);
    const local = Buffer.alloc(30), central = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(method, 8); local.writeUInt16LE(n.length, 26);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(method, 10); central.writeUInt32LE(data.length, 20);
    central.writeUInt16LE(n.length, 28); central.writeUInt32LE(offset, 42);
    parts.push(local, n, data); index.push(central, n);
    offset += 30 + n.length + data.length;
  });
  const dir = Buffer.concat(index), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(index.length / 2, 10); end.writeUInt32LE(offset, 16);
  return readZip(Buffer.concat([...parts, dir, end]));
}
const page = v => `<html><meta name="app-version" content="${v}"></html>`;
const build = { 'index.html': page('3.43.0'), 'assets/index-a1.js': 'app()', 'sw.js': 'cache()' };
const expected = new Map(Object.entries(build).map(([k, v]) => [k, Buffer.from(v)]));
const apk = (files, base = '') => zip({ 'classes.dex': 'x', ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`${base}assets/public/${k}`, v])) });
const check = (files, base) => checkContent(apk(files, base), expected, '3.43.0');

test('aceita o pacote igual ao build, com os arquivos do Capacitor, em APK e AAB', () => {
  assert.deepEqual(check({ ...build, 'cordova.js': '', 'cordova_plugins.js': '' }), []);
  assert.deepEqual(check(build, 'base/'), []);
});
test('recusa o app 2.x, um build de outra versão e um pacote sem o app', () => {
  const old = check({ 'index.html': '<html>2.x</html>', 'js/core/app.js': 'velho()' });
  assert.ok(old.includes('o app dentro do pacote é da versão desconhecida, deveria ser 3.43.0'));
  assert.ok(old.includes('não faz parte do build: js/core/app.js'));
  assert.match(check({ ...build, 'index.html': page('3.42.0') })[0], /versão 3\.42\.0, deveria ser 3\.43\.0/);
  assert.match(check({})[0], /não tem a página do app/);
});
test('recusa arquivo faltando, alterado, sobrando e mapa de código', () => {
  const { 'sw.js': _, ...missing } = build;
  assert.deepEqual(check(missing), ['falta no pacote: sw.js']);
  assert.deepEqual(check({ ...build, 'assets/index-a1.js': 'outro()' }), ['diferente do build: assets/index-a1.js']);
  assert.deepEqual(check({ ...build, 'assets/index-velho.js': 'x' }), ['não faz parte do build: assets/index-velho.js']);
  assert.deepEqual(check({ ...build, 'assets/index-a1.js.map': '{}' }), ['mapa de código no pacote: assets/index-a1.js.map']);
});
test('confere id, versão e código do Android, no oficial e no de teste', () => {
  const line = (id, code, name) => `package: name='${id}' versionCode='${code}' versionName='${name}' platformBuildVersionName='16'`;
  assert.deepEqual(checkBadging(line('com.treinopersonalizado.app', 34300, '3.43.0'), '3.43.0', false), []);
  assert.deepEqual(checkBadging(line('com.treinopersonalizado.app.novo', 34300, '3.43.0-novo'), '3.43.0', true), []);
  assert.equal(checkBadging(line('com.treinopersonalizado.app.novo', 34200, '3.42.0'), '3.43.0', false).length, 3);
  assert.equal(checkBadging('', '3.43.0', false).length, 3);
});
test('reconhece a chave de debug', () => {
  const hash = 'ab'.repeat(32);
  assert.deepEqual(signerOf(`Signer #1 certificate DN: C=US, O=Android, CN=Android Debug\nSigner #1 certificate SHA-256 digest: ${hash}`), { hash, debug: true });
  assert.deepEqual(signerOf(`Signer #1 certificate DN: CN=Treino\nSigner #1 certificate SHA-256 digest: ${hash}`), { hash, debug: false });
});
test('um arquivo que não é pacote dá um erro claro', () => { assert.throws(() => readZip(Buffer.from('oi')), /não é um pacote válido/); });
