// Backup do app novo e leitura de qualquer backup já exportado (novo, antigo v1 ou com senha).
import { SCHEMA_VERSION, type AppData } from './model';
import { decryptBackup, isEncryptedBackup, type EncryptedBackup } from './backup-crypto';
import { appDataProblem, isObj, isStr } from './backup-validate';
import { isLegacyBackupEnvelope, parseLegacyData } from './legacy/validate';
import { migrateLegacy, type MigrationReport } from './legacy/migrate';
import { MAX_ROTATION_SLOTS, REST_SLOT, rotationSlots } from './rotation';
import { normalizeAppData } from './sync';

export const BACKUP_VERSION = 3;
/** Teto do conteúdo, em bytes, ao gravar e ao ler: protege celulares modestos de arquivos errados ou enormes. */
export const MAX_BACKUP_BYTES = 15 * 1024 * 1024;
/** O mesmo conteúdo com senha vira texto (base64) e cresce um terço, mais o cabeçalho. */
export const MAX_BACKUP_FILE_BYTES = Math.ceil(MAX_BACKUP_BYTES / 3) * 4 + 4096;

export interface BackupFile {
  app: 'treino-personalizado';
  backupVersion: typeof BACKUP_VERSION;
  appVersion: string;
  exportedAt: string;
  data: AppData;
}

export function buildBackup(data: AppData, appVersion: string, now = new Date()): BackupFile {
  return { app: 'treino-personalizado', backupVersion: BACKUP_VERSION, appVersion, exportedAt: now.toISOString(), data };
}

export type BackupReadResult =
  | { kind: 'ok'; data: AppData; source: 'current' | 'legacy'; exportedAt: string; appVersion: string; report?: MigrationReport }
  | { kind: 'needs-password' }
  | { kind: 'invalid'; reason: string };

/** Os dados são completos e utilizáveis pelo app? */
export const isAppData = (v: unknown): v is AppData => appDataProblem(v) === null;

/** Tamanho em UTF-8, o que o arquivo ocupa de verdade (um "ã" são dois bytes). */
export function utf8Bytes(text: string): number {
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff) { n += 4; i++; }
    else n += 3;
  }
  return n;
}

/** Os dados do arquivo prontos para o app: plano ativo que existe, ids sem repetição e campos novos preenchidos. */
function complete(data: AppData, now: Date): AppData {
  const ids = new Set<string>();
  const workouts = data.workouts.map(w => {
    let id = w.id;
    for (let n = 2; ids.has(id); n++) id = `${w.id}-${n}`;
    ids.add(id);
    return id === w.id ? w : { ...w, id };
  });
  const plans = Object.fromEntries(Object.entries(data.plans).map(([id, plan]) => [id, {
    ...plan, description: plan.description ?? '', trainingTime: plan.trainingTime ?? '',
    days: Object.fromEntries(Object.entries(plan.days).map(([k, d]) => [k, {
      ...d, focus: d.focus ?? '', optional: d.optional ?? false,
      exercises: d.exercises.map(ex => ({ ...ex, minutes: ex.minutes ?? 0, km: ex.km ?? 0, optional: ex.optional ?? false, alternatives: ex.alternatives ?? [] }))
    }])) as AppData['plans'][string]['days']
  }]));
  for (const plan of Object.values(plans)) {
    const r = plan.rotation;
    if (r && r.order.length >= MAX_ROTATION_SLOTS && r.order.slice(0, MAX_ROTATION_SLOTS).every(s => s === REST_SLOT)) {
      plan.rotation = { ...r, order: rotationSlots(plan), startIndex: 0 };
    }
  }
  const activePlanId = data.activePlanId && !plans[data.activePlanId] ? Object.keys(plans)[0] ?? null : data.activePlanId;
  return normalizeAppData({ ...data, plans, workouts, activePlanId }, now);
}

const NEWER = 'Este backup foi feito por uma versão mais nova do app. Atualize o app para abrir.';
const TOO_BIG = 'Arquivo grande demais para ser um backup do app.';

/**
 * O próprio app consegue abrir o arquivo que acabou de montar (KT03)? Devolve null, ou o motivo. Só
 * depois disto o backup é dado como bom.
 */
export async function backupFileProblem(text: string, data: AppData, password?: string): Promise<string | null> {
  const r = await readBackup(text, password);
  if (r.kind === 'invalid') return r.reason;
  if (r.kind === 'needs-password') return 'A senha não abriu o arquivo.';
  const same = r.data.workouts.length === data.workouts.length && Object.keys(r.data.plans).length === Object.keys(data.plans).length;
  return same ? null : 'O arquivo não tem todos os treinos e planos.';
}

/**
 * Lê o texto de um arquivo de backup. Com senha errada, o arquivo protegido é recusado
 * (AES-GCM autentica); sem senha, devolve `needs-password` para a interface pedir.
 */
export async function readBackup(text: string, password?: string, now = new Date()): Promise<BackupReadResult> {
  const file = parseFile(text);
  if ('kind' in file) return file;
  const { parsed } = file;
  if (!isSealed(parsed) || !password) return readOpen(parsed, now);
  let inner: unknown;
  try { inner = await decryptBackup(parsed, password); } catch { return { kind: 'invalid', reason: 'Senha incorreta ou arquivo alterado.' }; }
  if (isObj(inner) && isEncryptedBackup(inner)) return { kind: 'invalid', reason: 'Backup protegido dentro de outro.' };
  return readOpen(inner, now);
}

/** O mesmo, sem senha: o arquivo protegido devolve `needs-password`. */
export function readPlainBackup(text: string, now: Date): BackupReadResult {
  const file = parseFile(text);
  return 'kind' in file ? file : readOpen(file.parsed, now);
}

const isSealed = (parsed: unknown): parsed is EncryptedBackup => isObj(parsed) && parsed.app === 'treino-personalizado' && isEncryptedBackup(parsed);

function parseFile(text: string): { parsed: unknown } | Extract<BackupReadResult, { kind: 'invalid' }> {
  const bytes = utf8Bytes(text);
  if (bytes > MAX_BACKUP_FILE_BYTES) return { kind: 'invalid', reason: TOO_BIG };
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return { kind: 'invalid', reason: bytes > MAX_BACKUP_BYTES ? TOO_BIG : 'O arquivo não é um backup do app (JSON inválido).' }; }
  if (bytes > MAX_BACKUP_BYTES && !(isObj(parsed) && isEncryptedBackup(parsed))) return { kind: 'invalid', reason: TOO_BIG };
  return { parsed };
}

function readOpen(parsed: unknown, now: Date): BackupReadResult {
  if (!isObj(parsed) || parsed.app !== 'treino-personalizado') return { kind: 'invalid', reason: 'O arquivo não é um backup do Treino Personalizado.' };
  if (isSealed(parsed)) return { kind: 'needs-password' };

  const exportedAt = isStr(parsed.exportedAt) ? parsed.exportedAt : '';
  const appVersion = isStr(parsed.appVersion) ? parsed.appVersion : '';
  if (parsed.backupVersion === BACKUP_VERSION) {
    if (isObj(parsed.data) && typeof parsed.data.schemaVersion === 'number' && parsed.data.schemaVersion > SCHEMA_VERSION) return { kind: 'invalid', reason: NEWER };
    const problem = appDataProblem(parsed.data);
    return problem === null
      ? { kind: 'ok', data: complete(parsed.data as AppData, now), source: 'current', exportedAt, appVersion }
      : { kind: 'invalid', reason: `O backup está incompleto ou corrompido em: ${problem}. Nada foi alterado.` };
  }
  if (isLegacyBackupEnvelope(parsed)) {
    const legacy = parseLegacyData(parsed.data);
    if (!Object.keys(legacy.values).length) return { kind: 'invalid', reason: 'O backup antigo não tem dados reconhecíveis.' };
    const { data, report } = migrateLegacy(legacy, now);
    const problem = appDataProblem(data);
    if (problem !== null) return { kind: 'invalid', reason: `O backup antigo tem dados que o app não consegue usar em: ${problem}. Nada foi alterado.` };
    return { kind: 'ok', data, source: 'legacy', exportedAt, appVersion, report };
  }
  if (typeof parsed.backupVersion === 'number' && parsed.backupVersion > BACKUP_VERSION) return { kind: 'invalid', reason: NEWER };
  return { kind: 'invalid', reason: 'Versão de backup desconhecida.' };
}
