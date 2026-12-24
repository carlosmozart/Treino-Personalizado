// O que do build do app (app/dist) vai para o pacote do Android, e como. Usado por prepare-web.mjs
// (que copia) e por check-apk.mjs (que confere o pacote pronto).
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** A versão que o build gravou na página (vite.config.ts); undefined num build antigo ou de outro app. */
export const versionOfHtml = html => /<meta name="app-version" content="([^"]+)"/.exec(html)?.[1];

/**
 * Os arquivos do pacote: caminho com "/" → conteúdo. Sem os mapas de código (.map): só servem para
 * depurar, ocupam um terço do conteúdo e expõem o código inteiro à análise do Play Protect.
 */
export async function packagedWebFiles(dist) {
  const files = new Map();
  for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile() || entry.name.endsWith('.map')) continue;
    const full = join(entry.parentPath, entry.name);
    const path = full.slice(dist.length + 1).replaceAll('\\', '/');
    const content = await readFile(full);
    files.set(path, path.endsWith('.js')
      ? Buffer.from(content.toString('utf8').replace(/^\/\/# sourceMappingURL=.*(\r?\n)?/gm, ''))
      : content);
  }
  return files;
}
