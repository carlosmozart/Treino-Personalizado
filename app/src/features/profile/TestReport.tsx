import { useEffect, useRef, useState } from 'react';
import { backupFileProblem, buildBackup, utf8Bytes } from '../../domain/backup';
import { muscleRecovery } from '../../domain/recovery';
import type { AppData } from '../../domain/model';
import { compareEngines, engineAnswers, engineAsk, engineLines, type EngineAnswers, type EngineDiff } from '../../domain/engine-compare';
import { percentiles, testReport, type Check, type ReportInput, type Timing } from '../../domain/test-report';
import { checklist, type Marks } from '../../domain/test-checklist';
import { yearReview } from '../../domain/year-review';
import { exercisesInHistory } from '../../domain/workouts';
import { useAutoBackupStatus } from '../../platform/auto-backup-status';
import { canAutoBackup, listAppCopies, saveBackupFile } from '../../platform/backup-file';
import { useErrorLog } from '../../platform/error-log';
import { deviceReport, isTestApp, mergeEvents, readDiagnostics, type Diagnostics } from '../../platform/diagnostics';
import { rehearseHere } from '../../platform/data-copy';
import { rehearsalLines } from '../../storage/rehearsal';
import { readEvents, readMarks } from '../../platform/event-log';
import { hcStatus, healthConnectExists } from '../../platform/health-connect';
import { describeCore, engineBridge, parseDescription } from '../../platform/native-core';
import { takeAction, useNativeScreens } from '../../platform/native-screens';
import { restTimerPlugin } from '../../platform/rest-timer';
import { isNative } from '../../platform/platform';
import { deviceFrom } from '../../platform/problem-report';
import { toDateKey } from '../../domain/dates';
import { base, lastSwitch, useAppStore } from '../../store';
import { Sheet } from '../../ui/Sheet';
import { Toggle } from './SettingsSection';

type Gathered = Omit<ReportInput, 'withTraining' | 'note'> & { testing: boolean };
/** Alarme mais atrasado que isto já atrapalha o treino. */
const LATE_ALARM_MS = 5000;
const pause = () => new Promise(resolve => setTimeout(resolve, 0));
const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

function deviceLines(): string[] {
  const chrome = /Chrome\/([\d.]+)/.exec(navigator.userAgent)?.[1];
  return [
    `Versão ${__APP_VERSION__} · ${isNative() ? 'aplicativo Android' : 'navegador'}`,
    `${deviceFrom(navigator.userAgent)}${chrome ? ` · WebView ${chrome}` : ''}`,
    `Tela ${window.innerWidth}×${window.innerHeight} · texto ${parseFloat(getComputedStyle(document.documentElement).fontSize) || 16} px · fuso ${Intl.DateTimeFormat().resolvedOptions().timeZone}`
  ];
}

/** Repete cada conta algumas vezes, com folga entre elas para a tela não travar. */
async function measure(data: AppData, now: Date): Promise<Timing[]> {
  const jobs: [string, () => unknown][] = [
    ['Retrospectiva do ano', () => yearReview(data, now.getFullYear(), now)],
    ['Lista de exercícios', () => exercisesInHistory(data.workouts)],
    ['Recuperação muscular', () => muscleRecovery(data, now)],
    ['Montar o backup', () => JSON.stringify(buildBackup(data, __APP_VERSION__))]
  ];
  const out: Timing[] = [];
  for (const [name, job] of jobs) {
    const ms: number[] = [];
    for (let i = 0, spent = 0; i < 10 && (i < 3 || spent < 400); i++) {
      await pause();
      const t = performance.now();
      job();
      ms.push(performance.now() - t);
      spent += ms[i]!;
    }
    out.push({ name, ...percentiles(ms) });
  }
  return out;
}

async function storageChecks(data: AppData): Promise<Check[]> {
  const out: Check[] = [];
  const text = JSON.stringify(buildBackup(data, __APP_VERSION__));
  const problem = await backupFileProblem(text, data);
  out.push({ ok: !problem, text: problem ? `O backup não abre de volta: ${problem}` : `O backup abre de volta (${Math.max(1, Math.round(utf8Bytes(text) / 1024))} KB)` });
  const { saveError } = useAppStore.getState();
  out.push({ ok: !saveError, text: saveError ? `Falha ao gravar: ${saveError}` : 'Gravação no aparelho' });
  if (canAutoBackup()) {
    const auto = useAutoBackupStatus.getState();
    out.push({ ok: !auto.error, text: auto.error ? `Cópia automática falhou: ${auto.error}` : `Cópia automática em ${auto.place === 'downloads' ? 'Downloads' : 'dentro do app'}, última ${auto.savedAt ?? 'ainda não feita'}` });
    out.push(await listAppCopies().then(c => ({ ok: true, text: `${c.length} cópias dentro do app` }), e => ({ ok: false, text: `Não deu para listar as cópias: ${reason(e)}` })));
  }
  const core = describeCore();
  if (core) {
    out.push(await core().then(parseDescription).then(
      d => (d ? { ok: true, text: `Núcleo do Android: contrato ${d.contract}, base ${d.base}, recursos ${d.features.join(', ')}` } : { ok: false, text: 'Núcleo do Android: resposta fora do formato' }),
      e => ({ ok: false, text: `Núcleo do Android: ${reason(e)}` })));
  }
  const rest = restTimerPlugin();
  if (rest) {
    out.push(await rest.getState().then(({ lastEnd: end }) => (end
      ? { ok: end.lateMs < LATE_ALARM_MS, text: `Último alarme do descanso: atrasou ${(end.lateMs / 1000).toFixed(1).replace('.', ',')} s (${end.exact ? 'alarme exato' : 'sem a permissão de alarme exato'})` }
      : { ok: true, text: 'Alarme do descanso: ainda não tocou nesta versão' }), e => ({ ok: false, text: `Alarme do descanso: ${reason(e)}` })));
  }
  if (healthConnectExists()) {
    out.push(await hcStatus().then(s => ({ ok: true, text: `Health Connect: ${s.status}, permissões: ${s.granted.join(', ') || 'nenhuma'}` }), e => ({ ok: false, text: `Health Connect: ${reason(e)}` })));
  }
  return out;
}

/** KT15: o motor em Kotlin responde às mesmas perguntas; o que ele diz não é usado em nada. */
async function compareNative(data: AppData, now: Date): Promise<{ diff: EngineDiff; ms: number } | null> {
  const engine = engineBridge();
  if (!engine) return null;
  const ask = engineAsk(data, now), start = performance.now();
  const theirs = await engine(ask) as EngineAnswers, ms = performance.now() - start;
  await pause();
  return { diff: compareEngines(data, ask, engineAnswers(data, ask), theirs), ms };
}

async function gather(): Promise<Gathered | null> {
  const { data } = useAppStore.getState();
  if (!data) return null;
  const now = new Date();
  const checks = await storageChecks(data);
  let native: Diagnostics | null = null;
  try { native = await readDiagnostics(); } catch (e) { checks.push({ ok: false, text: `Aparelho: ${reason(e)}` }); }
  // KT13: com o banco novo em uso, confere se ele tem o que está na tela
  if (base.kind === 'room') {
    await useAppStore.getState().flush();
    checks.push(await base.verify(useAppStore.getState().data ?? data).then(
      bad => ({ ok: !bad?.length, text: bad?.length ? `Banco novo diferente da tela: ${bad.join(', ')}` : 'Banco novo em uso, igual ao que está na tela' }),
      e => ({ ok: false, text: `Banco novo: ${reason(e)}` })));
  }
  // KT12: só no APK de teste, com os dados de verdade e sem mudar nada neles
  const change = lastSwitch();
  const rehearsal = isTestApp(native) && base.kind === 'indexeddb' ? await rehearseHere(useAppStore.getState().flush) : null;
  if (rehearsal) {
    const text = { same: 'a cópia ficou igual', different: 'a cópia ficou diferente', failed: `não terminou: ${rehearsal.reason ?? ''}` }[rehearsal.outcome];
    checks.push({ ok: rehearsal.outcome === 'same', text: `Ensaio do banco novo: ${text}` });
  }
  let engine: Awaited<ReturnType<typeof compareNative>> = null;
  if (isTestApp(native)) {
    try { engine = await compareNative(data, now); } catch (e) { checks.push({ ok: false, text: `Motor novo: ${reason(e)}` }); }
    if (engine) checks.push({ ok: !Object.keys(engine.diff.kinds).length, text: `Motor novo ao lado do atual: ${engineLines(engine.diff)[0]}` });
  }
  return {
    ...(engine ? { engine: { lines: [...engineLines(engine.diff), `Tempo no Android: ${Math.round(engine.ms)} ms`], details: engine.diff.details } } : {}),
    ...(rehearsal ? { rehearsal: rehearsalLines(rehearsal) } : {}),
    ...(change ? { baseSwitch: [`${change.at}: ${{ same: 'feita', different: 'a cópia ficou diferente, nada mudou', failed: `não feita (${change.reason ?? '?'})` }[change.outcome]}`, ...change.lines] } : {}),
    data, now, device: deviceLines(), checks, timings: await measure(data, now), testing: isTestApp(native),
    ...(native ? { android: deviceReport(native) } : {}), marks: { ...readMarks(), ...native?.journal.marks },
    events: mergeEvents(readEvents(), native), errors: useErrorLog.getState().entries
  };
}

/** Relatório de conferência: a pessoa vê o texto inteiro antes de salvar; nada é enviado. */
export function TestReportButton() {
  const [open, setOpen] = useState(false);
  // KT16: pedido pela tela Sobre em Kotlin
  const asked = useNativeScreens(s => s.action === 'relatorio');
  useEffect(() => { if (asked) { takeAction(); setOpen(true); } }, [asked]);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="h-11 font-semibold text-primary">Gerar relatório</button>
      <Sheet title="Relatório do app" open={open} onClose={() => setOpen(false)}>{open && <ReportBody />}</Sheet>
    </>
  );
}

/** Só no APK de teste: o que ainda falta experimentar. O app marca sozinho. */
function Steps({ marks }: { marks: Marks }) {
  const steps = checklist(marks);
  const left = steps.filter(s => !s.done);
  return (
    <details className="rounded-xl bg-surface-2 p-3 text-sm">
      <summary className="flex min-h-11 cursor-pointer items-center font-semibold">Roteiro de teste: {steps.length - left.length} de {steps.length} feitos</summary>
      <p className="text-muted">{left.length ? 'O app marca sozinho. Falta:' : 'Tudo experimentado.'}</p>
      <ul className="mt-1 list-disc space-y-1 pl-5">{left.map(s => <li key={s.label}>{s.label}{s.seen ? ` (${s.seen} de ${s.of})` : ''}</li>)}</ul>
    </details>
  );
}

function ReportBody() {
  const [facts, setFacts] = useState<Gathered | null>(null);
  const [withTraining, setWithTraining] = useState(true);
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    gather().then(setFacts, e => { useErrorLog.getState().report(e, 'Relatório'); setMessage('Não foi possível montar o relatório.'); });
  }, []);
  const text = facts ? testReport({ ...facts, withTraining, note }) : '';

  const save = async () => {
    try {
      const result = await saveBackupFile(`vigor-relatorio-${toDateKey(facts!.now)}.txt`, text);
      setMessage(result === 'saved' ? 'Relatório salvo.' : '');
    } catch (e) {
      useErrorLog.getState().report(e, 'Relatório');
      setMessage('Não foi possível salvar o relatório.');
    }
  };
  const copy = () => navigator.clipboard.writeText(text).then(() => setMessage('Relatório copiado.'), () => setMessage('Não foi possível copiar. Use "Salvar arquivo".'));

  return (
    <div className="space-y-3 pb-2">
      <p className="text-sm text-muted">Ajuda a achar um defeito: mostra o que o app sugeriu, o que você fez e se os dados estão em ordem. Nada é enviado; você escolhe para quem mandar.</p>
      <Toggle label="Incluir treinos, cargas e plano" checked={withTraining} onChange={setWithTraining} />
      <p className="text-xs text-faint">Entram o modelo do celular, as permissões do app e o que ele registrou sozinho. Não entram: seu nome, peso, valores de saúde, Protocolo, notas e fotos.</p>
      {facts?.testing && <Steps marks={facts.marks ?? {}} />}
      <label className="block text-sm font-semibold">Aconteceu algo estranho? (opcional)
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={2000} className="mt-1 block w-full rounded-xl border border-line bg-surface p-3 text-base font-normal" />
      </label>
      {facts
        ? <pre tabIndex={0} role="region" aria-label="Texto do relatório" className="max-h-[40vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-surface-2 p-3 text-xs">{text}</pre>
        : <p role="status" className="rounded-xl bg-surface-2 p-3 text-sm text-muted">{message || 'Conferindo os dados… Pode levar até dois minutos.'}</p>}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={!facts} onClick={() => void save()} className="h-12 rounded-xl bg-primary font-bold text-white disabled:opacity-50">Salvar arquivo</button>
        <button type="button" disabled={!facts} onClick={() => void copy()} className="h-12 rounded-xl bg-surface-2 font-bold disabled:opacity-50">Copiar texto</button>
      </div>
      {facts && message && <p role="status" className="text-sm text-muted">{message}</p>}
    </div>
  );
}
