// M24: importar do Strong e do Hevy. Y15: reconhecer a sacudida.
import { describe, expect, it } from 'vitest';
import { libraryEntries } from '../data/exercise-library';
import { IMPORT_NAMES } from '../data/import-names';
import { importWorkouts, libraryName, parseCsv, parseDuration, parseWhen, readImportFile } from './import-apps';
import { createShakeDetector } from './shake';
import { sampleData } from './testing';

const STRONG = [
  'Date;Workout Name;Duration;Exercise Name;Set Order;Weight;Reps;Distance;Seconds;Notes;Workout Notes;RPE',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Bench Press (Barbell)";W;40;10;0;0;"";"";',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Bench Press (Barbell)";1;80;8;0;0;"";"";8',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Bench Press (Barbell)";2;80;7;0;0;"";"";',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Bench Press (Barbell)";D;60;10;0;0;"";"";',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Plank";1;0;0;0;60;"";"";',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Cable Woodchopper";1;20;12;0;0;"";"";',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Running (Treadmill)";1;0;0;3.2;1200;"";"";',
  '2026-11-10 18:30:00;"Treino A";1h 5m;"Rest Timer";Rest Timer;0;0;0;90;"";"";',
  '2026-11-12 07:00:00;"Treino B";45m;"Squat (Barbell)";1;100;5;0;0;"";"";'
].join('\n');

const HEVY = [
  '"title","start_time","end_time","description","exercise_title","superset_id","exercise_notes","set_index","set_type","weight_kg","reps","distance_km","duration_seconds","rpe"',
  '"Push","15 Nov 2026, 08:30","15 Nov 2026, 09:40","","Lat Pulldown (Cable)","","",0,"warmup",30,12,,,',
  '"Push","15 Nov 2026, 08:30","15 Nov 2026, 09:40","","Lat Pulldown (Cable)","","",1,"normal",60,10,,,8.5',
  '"Push","15 Nov 2026, 08:30","15 Nov 2026, 09:40","","Lat Pulldown (Cable)","","",2,"failure",60,9,,,',
  '"Push","15 Nov 2026, 08:30","15 Nov 2026, 09:40","","Supino Reto (Barra)","","",0,"normal",70,8,,,'
].join('\n');

describe('M24: importar do Strong e do Hevy', () => {
  it('todo nome traduzido existe na biblioteca', () => {
    const library = new Set(libraryEntries().map(e => e.name));
    expect([...IMPORT_NAMES.values()].filter(n => !library.has(n))).toEqual([]);
    expect(libraryName('Bench Press - Close Grip (Barbell)')).toEqual({ name: 'Supino Fechado', matched: true });
    expect(libraryName('supino reto (barra)')).toEqual({ name: 'Supino Reto (Barra)', matched: true });
    expect(libraryName('Cable Woodchopper')).toEqual({ name: 'Cable Woodchopper', matched: false });
  });

  it('CSV com aspas, vírgula dentro de aspas e ponto e vírgula', () => {
    expect(parseCsv('a,b\n"x, y","diz ""oi"""\n')).toEqual([['a', 'b'], ['x, y', 'diz "oi"']]);
    expect(parseCsv('a;b\r\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });

  it('datas e durações nos formatos dos dois apps', () => {
    const at = (d: Date | null) => d && [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
    expect(at(parseWhen('2026-11-10 18:30:00'))).toEqual([2026, 11, 10, 18, 30]);
    expect(at(parseWhen('15 Nov 2026, 08:30'))).toEqual([2026, 11, 15, 8, 30]);
    expect(at(parseWhen('Nov 15, 2026 8:30 PM'))).toEqual([2026, 11, 15, 20, 30]);
    expect(at(parseWhen('15/11/2026 08:30'))).toEqual([2026, 11, 15, 8, 30]);
    expect(parseWhen('ontem')).toBeNull();
    expect(parseDuration('1h 5m')).toBe(65);
    expect(parseDuration('45m')).toBe(45);
    expect(parseDuration('3900')).toBe(65);
  });

  it('Strong: um treino por início, aquecimento, drop-set, prancha por tempo, esteira e o nome que não tem par', () => {
    const p = readImportFile(STRONG)!;
    expect(p.app).toBe('strong');
    expect(p.workouts).toHaveLength(2);
    expect(p.skipped).toBe(1); // o Rest Timer
    const a = p.workouts[0]!;
    expect(a).toMatchObject({ date: '2026-11-10', dayName: 'Treino A', durationMin: 65, source: 'import', importedFrom: 'strong' });
    const [bench, plank, chop, run] = a.entries;
    expect(bench).toMatchObject({ name: 'Supino Reto (Barra)', mode: 'reps' });
    expect(bench!.sets.map(s => [s.kind, s.weight, s.reps, s.technique ?? '', s.rpe ?? 0])).toEqual([
      ['warmup', 40, 10, '', 0], ['work', 80, 8, '', 8], ['work', 80, 7, '', 0], ['work', 60, 10, 'drop', 0]
    ]);
    expect(plank).toMatchObject({ name: 'Prancha Isométrica', mode: 'time', sets: [{ reps: 60 }] });
    expect(chop).toMatchObject({ name: 'Cable Woodchopper', mode: 'reps' });
    expect(run).toMatchObject({ name: 'Esteira', mode: 'cardio', cardio: { minutes: 20, km: 3.2 } });
    expect(p.names.find(n => n.source === 'Cable Woodchopper')).toMatchObject({ matched: false });
  });

  it('Strong em libras: converte para kg, de 0,25 em 0,25', () => {
    const p = readImportFile(STRONG, 'lb')!;
    expect(p.workouts[1]!.entries[0]!.sets[0]!.weight).toBe(45.25); // 100 lb
  });

  it('Hevy: datas por extenso, tipo de série e RPE', () => {
    const p = readImportFile(HEVY)!;
    expect(p.app).toBe('hevy');
    const w = p.workouts[0]!;
    expect(w).toMatchObject({ date: '2026-11-15', dayName: 'Push', durationMin: 70, importedFrom: 'hevy' });
    expect(w.entries[0]!.name).toBe('Puxada Frontal (Polia)');
    expect(w.entries[0]!.sets.map(s => [s.kind, s.weight, s.reps, s.failure ?? false, s.rpe ?? 0])).toEqual([
      ['warmup', 30, 12, false, 0], ['work', 60, 10, false, 8.5], ['work', 60, 9, true, 0]
    ]);
    expect(w.entries[1]!.name).toBe('Supino Reto (Barra)');
  });

  it('arquivo de outro tipo não é lido; importar de novo não duplica', () => {
    expect(readImportFile('nome,idade\nAna,30')).toBeNull();
    const p = readImportFile(STRONG)!;
    const once = importWorkouts(sampleData(), p.workouts, new Date());
    expect(once.added).toBe(2);
    const twice = importWorkouts(once.data, readImportFile(STRONG)!.workouts, new Date());
    expect(twice.added).toBe(0);
    expect(twice.data).toBe(once.data);
  });
});

describe('Y15: sacudir o celular', () => {
  it('três trancos fortes em menos de um segundo fazem uma sacudida; depois, um tempo sem disparar', () => {
    const feed = createShakeDetector();
    const shake = (t0: number) => [feed(0, 9.8, 0, t0), feed(20, 9.8, 0, t0 + 100), feed(-20, 9.8, 0, t0 + 200), feed(20, 9.8, 0, t0 + 300)];
    expect(shake(0)).toEqual([false, false, false, true]);
    expect(shake(1000)).toEqual([false, false, false, false]); // ainda no descanso
    expect(shake(7000).includes(true)).toBe(true);
  });

  it('andar com o celular (mudanças pequenas) ou trancos espaçados não contam', () => {
    const feed = createShakeDetector();
    let fired = false;
    for (let i = 0; i < 50; i++) fired ||= feed(Math.sin(i) * 3, 9.8, Math.cos(i) * 3, i * 50);
    expect(fired).toBe(false);
    expect([feed(0, 9.8, 0, 0), feed(20, 9.8, 0, 100), feed(0, 9.8, 0, 2000), feed(20, 9.8, 0, 4000)].includes(true)).toBe(false);
  });
});
