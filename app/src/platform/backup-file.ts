// Gravação do arquivo de backup: no APK pelo plugin nativo BackupFile (o WebView ignora links de
// download — bug corrigido no app antigo na 2.21.2); no navegador, download comum.
import { logEvent } from './event-log';
import { isNative } from './platform';

/** Onde a cópia automática fica: dentro do app (some se ele for desinstalado) ou em Downloads. */
export type CopyPlace = 'app' | 'downloads';
export interface AppCopy { name: string }

interface BackupFilePlugin {
  save(o: { fileName: string; content: string } | { fileName: string; staged: true }): Promise<{ uri: string }>;
  stage(o: { fileName: string; chunk: string; first: boolean }): Promise<void>;
  autoInfo?(): Promise<{ downloads: boolean }>;
  autoSave(o: { fileName: string; content: string; keep: number; place: CopyPlace }): Promise<unknown>;
  listCopies?(): Promise<{ copies: AppCopy[] }>;
  readCopy?(o: { name: string }): Promise<{ content: string }>;
}

function plugin(): BackupFilePlugin | undefined {
  return (globalThis as { Capacitor?: { Plugins?: { BackupFile?: BackupFilePlugin } } }).Capacitor?.Plugins?.BackupFile;
}

const errorCode = (e: unknown) => (e && typeof e === 'object' && 'code' in e ? String((e as { code: unknown }).code) : '');

function download(fileName: string, parts: string[]) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(parts, { type: fileName.endsWith('.csv') ? 'text/csv;charset=utf-8' : fileName.endsWith('.txt') ? 'text/plain;charset=utf-8' : 'application/json' }));
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Espera o seletor de pasta: 'cancelled' quando a pessoa o fecha. */
async function picked(save: Promise<unknown>): Promise<'saved' | 'cancelled'> {
  // o Android anota os detalhes; aqui fica o que a tela soube (o seletor pode voltar com a página já recriada)
  try { await save; logEvent('a tela soube que o arquivo foi salvo'); return 'saved'; }
  catch (e) {
    if (errorCode(e) === 'CANCELLED') { logEvent('a tela soube do cancelamento'); return 'cancelled'; }
    logEvent(`a tela soube da falha ao salvar: ${errorCode(e)}`);
    throw e;
  }
}

/**
 * Salva escolhendo o destino. 'cancelled' quando a pessoa fecha o seletor. Serve ao backup (.json)
 * ao histórico em planilha (.csv, T9) e ao relatório do app (.txt).
 */
export async function saveBackupFile(fileName: string, content: string): Promise<'saved' | 'cancelled'> {
  const native = isNative() ? plugin() : undefined;
  if (native) return picked(native.save({ fileName, content }));
  download(fileName, [content]);
  return 'saved';
}

/**
 * O mesmo para arquivos grandes (a cópia das fotos): o conteúdo vai em partes, então o tamanho não
 * esbarra no limite de uma chamada ao Android nem precisa caber inteiro num texto só.
 */
export async function saveLargeFile(fileName: string, parts: AsyncIterable<string>): Promise<'saved' | 'cancelled'> {
  const native = isNative() ? plugin() : undefined;
  if (native) {
    let first = true;
    for await (const chunk of parts) { await native.stage({ fileName, chunk, first }); first = false; }
    return picked(native.save({ fileName, staged: true }));
  }
  const all: string[] = [];
  for await (const chunk of parts) all.push(chunk);
  download(fileName, all);
  return 'saved';
}

/** O texto de um arquivo, aos pedaços (um arquivo grande não cabe bem num texto só). */
export async function* textChunks(file: Blob): AsyncGenerator<string> {
  const reader = file.stream().getReader();
  const decoder = new TextDecoder();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    yield decoder.decode(value, { stream: true });
  }
  yield decoder.decode();
}

/** Backup automático só existe no APK (O11). */
export const canAutoBackup = () => isNative() && !!plugin();

/** Dá para gravar em Downloads sem perguntar (Android 10 ou mais novo)? */
export async function canCopyToDownloads(): Promise<boolean> {
  try { return (await plugin()?.autoInfo?.())?.downloads !== false; } catch { return true; }
}

/** As cópias guardadas dentro do app, da mais nova para a mais antiga. */
export async function listAppCopies(): Promise<AppCopy[]> {
  return isNative() ? (await plugin()?.listCopies?.())?.copies ?? [] : [];
}

export async function readAppCopy(name: string): Promise<string> {
  const copy = await plugin()?.readCopy?.({ name });
  if (!copy) throw new Error('As cópias no app não estão disponíveis.');
  return copy.content;
}

/** Sem senha, a cópia nunca sai do app: em Downloads, quem abrisse a pasta leria tudo. */
export async function autoSaveBackupFile(fileName: string, content: string, locked: boolean, keep = 7): Promise<void> {
  const native = plugin();
  if (!isNative() || !native) return;
  await native.autoSave({ fileName, content, keep, place: locked ? 'downloads' : 'app' });
}
