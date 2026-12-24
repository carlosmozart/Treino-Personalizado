// Copia o app já compilado (app/dist) para www/, de onde o Capacitor o leva para o Android.
// "www" é sempre uma saída gerada: nada ali é editado à mão. A versão web continua com os mapas de
// código; o APK, não (ver web-files.mjs).
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packagedWebFiles, versionOfHtml } from './web-files.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'app', 'dist');
const www = join(root, 'www');
const stop = text => { console.error(text); process.exit(1); };

const html = await readFile(join(dist, 'index.html'), 'utf8').catch(() => null);
if (html === null) stop('Falta o app compilado (app/dist). Rode antes: npm run build --prefix app');
const { version } = JSON.parse(await readFile(join(root, 'app', 'package.json'), 'utf8'));
if (versionOfHtml(html) !== version) stop(`O app compilado (app/dist) é da versão ${versionOfHtml(html) ?? 'desconhecida'}, e o projeto está na ${version}. Rode de novo: npm run build --prefix app`);

await rm(www, { recursive: true, force: true });
for (const [path, content] of await packagedWebFiles(dist)) {
  const target = join(www, path);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}
console.log(`App ${version} copiado de app/dist para www/.`);
