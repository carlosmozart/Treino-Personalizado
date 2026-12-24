import { Card, INPUT } from './profile-ui';
import { useState, type ReactNode } from 'react';
import { updateProfile, updateSettings } from '../../domain/actions';
import { levelInfo } from '../../domain/gamification';
import { TMB_FORMULAS, type ActivityLevel, type Sex, type TmbFormulaId } from '../../domain/health';
import { healthSummary } from '../../domain/profile-view';
import type { UserProfile } from '../../domain/model';
import { useAppStore } from '../../store';
import { useNow } from '../../hooks/use-now';
import { NumberField } from '../../ui/NumberField';
import { formatNumber } from '../../ui/format';
import { AboutCard, SettingsSearch, TrainingSettings } from './SettingsSection';
import { AppearanceCard, SeasonCard } from './AppearanceCard';
import { BackupCard } from './BackupCard';
import { WeightLogSheet } from '../home/WeightLogSheet';
import { RpgCard } from '../rpg/RpgCard';
import { ScreenTitle } from '../help/HelpButton';
import { flashAnchor, goToHelp } from '../help/help-nav';

const ACTIVITY: Record<ActivityLevel, string> = { sedentario: 'Sedentário', moderado: 'Moderado (3–5 treinos)', intenso: 'Intenso (6–7 treinos)' };
const TONE = { info: 'text-primary', success: 'text-success', warning: 'text-warning', danger: 'text-danger' } as const;

// KT09: a tela é comprida; estes atalhos levam direto ao cartão
const SHORTCUTS = [['seus-dados', 'Meus dados'], ['ajustes-treino', 'Ajustes do treino'], ['aparencia', 'Texto e tema'], ['backup', 'Backup e restauração']] as const;

/** Perfil, saúde e configurações (O19, O21). KT09: dados, treino, leitura e backup antes de RPG e enfeites. */
export function ProfileScreen() {
  const data = useAppStore(s => s.data);
  const run = useAppStore(s => s.run);
  const now = new Date(useNow(60_000));
  const [weighing, setWeighing] = useState(false);
  const [protocolJustOn, setProtocolJustOn] = useState(false);
  if (!data) return null;
  const p = data.profile;
  const set = (patch: Partial<Omit<UserProfile, 'weighIns' | 'weightKg'>>) => run((d, t) => updateProfile(d, patch, t));
  const h = healthSummary(p, now);
  const level = levelInfo(data.gamification.totalXP);

  return (
    <>
      <ScreenTitle>{p.name.trim() || 'Perfil'}</ScreenTitle>
      <p className="text-muted">{[h.age !== null ? `${h.age} anos` : '', `Nível ${level.level}`, `${formatNumber(data.gamification.totalXP)} XP`].filter(Boolean).join(' · ')}</p>

      <SettingsSearch />
      <nav aria-label="Atalhos do Perfil" className="mt-2 flex flex-wrap gap-2">
        {SHORTCUTS.map(([anchor, label]) => (
          <button key={anchor} type="button" onClick={() => void flashAnchor(anchor)} className="min-h-11 flex-auto rounded-xl bg-surface-2 px-3 text-sm font-semibold">{label}</button>
        ))}
      </nav>

      <Card title="Seus dados" help="seus-dados">
        <Field label="Nome">
          <input value={p.name} onChange={e => set({ name: e.target.value })} className={INPUT} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nascimento">
            <input type="date" value={p.birthdate} onChange={e => set({ birthdate: e.target.value })} className={INPUT} />
          </Field>
          <Field label="Sexo">
            <select value={p.sex} onChange={e => set({ sex: e.target.value as Sex })} className={INPUT}>
              <option value="">—</option><option value="masculino">Masculino</option><option value="feminino">Feminino</option>
            </select>
          </Field>
          <Field label="Altura (cm)">
            <NumberField label="Altura em cm" value={p.heightCm ?? 0} onChange={n => set({ heightCm: n > 0 ? n : null })} />
          </Field>
          <Field label="% de gordura">
            <NumberField label="Percentual de gordura" decimal value={p.bodyFatPercent ?? 0} onChange={n => set({ bodyFatPercent: n > 0 ? n : null })} />
          </Field>
          <Field label="Meta de peso (kg)">
            <NumberField label="Meta de peso em kg" decimal value={p.weightGoal?.targetWeight ?? p.targetWeightKg ?? 0}
              onChange={n => set(p.weightGoal ? { weightGoal: { ...p.weightGoal, targetWeight: n } } : { targetWeightKg: n > 0 ? n : null })} />
          </Field>
          <div className="text-sm font-semibold text-muted">Peso atual
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-2 text-ink">
              <span className="text-base">{h.weightKg ? `${formatNumber(h.weightKg)} kg` : '—'}</span>
              <button type="button" onClick={() => setWeighing(true)} aria-label="Registrar peso" className="h-11 shrink-0 rounded-xl bg-surface-2 px-3 text-sm font-bold">+ Registrar</button>
            </div>
          </div>
        </div>
        <Field label="Atividade">
          <select value={p.activityLevel} onChange={e => set({ activityLevel: e.target.value as ActivityLevel })} className={INPUT}>
            {Object.entries(ACTIVITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <p className="text-xs text-faint">Cada pesagem entra no histórico de peso (gráfico no Início e no Progresso).</p>
        <WeightLogSheet open={weighing} onClose={() => setWeighing(false)} initial={h.weightKg} />
      </Card>

      <Card title="Saúde" help="saude">
        {h.missing.length > 0 && <p className="text-sm text-warning">Para todos os cálculos, preencha: {h.missing.join(', ')}.</p>}
        <dl className="grid grid-cols-2 gap-3">
          <Stat label="IMC" value={h.bmi ? formatNumber(h.bmi) : '—'}>
            {h.bmiClass && <span className={`text-sm font-semibold ${TONE[h.bmiClass.tone]}`}>{h.bmiClass.label}</span>}
          </Stat>
          <Stat label="Peso saudável" value={h.ideal ? `${formatNumber(h.ideal.min)}–${formatNumber(h.ideal.max)}` : '—'}><span className="text-sm text-muted">kg</span></Stat>
          <Stat label="Metabolismo basal" value={h.tmb ? `${h.tmb}` : '—'}><span className="text-sm text-muted">kcal/dia</span></Stat>
          <Stat label="Gasto diário" value={h.tdee ? `${h.tdee}` : '—'}><span className="text-sm text-muted">kcal, com a atividade já incluída</span></Stat>
          <Stat label="Água" value={h.waterMl ? formatNumber(h.waterMl / 1000) : '—'}><span className="text-sm text-muted">litros por dia, {p.waterGoalMl ? 'sua meta' : 'sugestão'}</span></Stat>
        </dl>
        <Field label="Minha meta de água (ml)">
          <NumberField label="Minha meta de água em ml (0 usa a sugestão)" value={p.waterGoalMl ?? 0} onChange={n => set({ waterGoalMl: n > 0 ? n : undefined })} />
        </Field>
        <Field label="Fórmula do metabolismo">
          <select value={p.tmbFormula} onChange={e => set({ tmbFormula: e.target.value as TmbFormulaId })} className={INPUT}>
            {Object.entries(TMB_FORMULAS).map(([k, f]) => <option key={k} value={k}>{f.label}{f.recommended ? ' (padrão)' : ''}</option>)}
          </select>
        </Field>
        <More>
          {h.bmiClass && <p>{h.bmiClass.explain}</p>}
          <p className="mt-2">{TMB_FORMULAS[p.tmbFormula]?.explain}</p>
          <p className="mt-2">O IMC não separa gordura de músculo; use junto com as medidas e o % de gordura. As faixas são para adultos de 20 a 59 anos: antes dos 20 o app não classifica, e dos 60 em diante a referência é outra.</p>
          <p className="mt-2">O gasto diário já inclui a sua atividade: não some a ele as calorias do treino. A água sugerida é um ponto de partida (35 ml por kg, mais um extra pela atividade); se o seu médico indicou outra quantidade, use a dele.</p>
        </More>
        {/* Z1: seção opcional de protocolo */}
        <label data-help="protocolo-ligar" className="flex min-h-12 items-center justify-between gap-3 border-t border-line pt-3">
          <span>
            <span className="block font-semibold">Protocolo: hormônios, peptídeos e medicamentos</span>
            <span className="block text-sm text-muted">Para quem já faz uso: mostra a aba Protocolo no Progresso, com o histórico de doses, sintomas, pressão e exames. O app não incentiva o uso nem indica doses.</span>
          </span>
          <input type="checkbox" role="switch" checked={!!data.settings.protocolEnabled} aria-label="Protocolo: hormônios, peptídeos e medicamentos"
            onChange={e => { const on = e.target.checked; run((d, t) => updateSettings(d, { protocolEnabled: on }, t)); setProtocolJustOn(on); }} className="size-6 shrink-0 accent-[var(--color-primary)]" />
        </label>
        {/* ao ligar, diz onde a seção apareceu e leva até ela (antes a pessoa ficava sem saber onde estava) */}
        {protocolJustOn && data.settings.protocolEnabled && <ProtocolFound onClose={() => setProtocolJustOn(false)} />}
      </Card>

      <TrainingSettings />
      <AppearanceCard />
      <BackupCard />
      <RpgCard />
      <SeasonCard />
      <AboutCard />
    </>
  );
}


function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block text-sm font-semibold text-muted">{label}{children}</label>;
}

function Stat({ label, value, children }: { label: string; value: string; children?: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd><span className="block text-2xl font-black">{value}</span>{children}</dd>
    </div>
  );
}

/** Resumo curto com "Saiba mais" expansível (O21). */
function More({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="h-11 font-semibold text-primary">
        {open ? 'Menos' : 'Saiba mais'}
      </button>
      {open && <div className="text-sm text-muted">{children}</div>}
    </div>
  );
}

/** Logo depois de ligar o Protocolo: onde ele fica e um atalho até lá. */
function ProtocolFound({ onClose }: { onClose: () => void }) {
  return (
    <div role="status" className="rounded-xl border border-primary/50 bg-surface-2 p-3 text-sm">
      <p className="font-semibold">Protocolo ligado.</p>
      <p className="mt-1 text-muted">Ele fica em <b className="text-ink">Progresso › Protocolo</b>: é lá que se cadastra o protocolo e se registram as doses, o diário e os exames. As doses do dia também aparecem no Início.</p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" onClick={onClose} className="h-11 rounded-xl bg-surface font-semibold">Entendi</button>
        <button type="button" onClick={() => { onClose(); void goToHelp({ tab: 'progresso', view: 'protocol', anchor: 'progresso-vistas' }); }}
          className="h-11 rounded-xl bg-primary font-bold text-white">Abrir o Protocolo</button>
      </div>
    </div>
  );
}
