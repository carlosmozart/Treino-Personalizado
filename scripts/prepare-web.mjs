// Copia o app já compilado (app/dist) para www/, de onde o Capacitor o leva para o Android.
// "www" é sempre uma saída gerada: nada ali é editado à mão.
import { cp, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'app', 'dist');
const www = join(root, 'www');

if (!(await stat(join(dist, 'index.html')).catch(() => null))) {
  console.error('Falta o app compilado (app/dist). Rode antes: npm run build --prefix app');
  process.exit(1);
}

// O APK não leva os mapas de código (.map): só servem para depurar, ocupam um terço do conteúdo e
// expõem o código inteiro à análise do Play Protect. A versão web continua com eles.
await rm(www, { recursive: true, force: true });
await mkdir(www, { recursive: true });
await cp(dist, www, { recursive: true, filter: file => !file.endsWith('.map') });
for (const file of await readdir(www, { recursive: true })) {
  if (!file.endsWith('.js')) continue;
  const text = await readFile(join(www, file), 'utf8');
  const clean = text.replace(/^\/\/# sourceMappingURL=.*(\r?\n)?/gm, '');
  if (clean !== text) await writeFile(join(www, file), clean);
}
console.log('App copiado de app/dist para www/.');
