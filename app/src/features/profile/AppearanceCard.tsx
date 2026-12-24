import { TEXT_SCALES, textScaleOf } from '../../domain/text-scale';
import { updateSettings } from '../../domain/actions';
import { toDateKey } from '../../domain/dates';
import { type Settings, type ThemePref } from '../../domain/model';
import { useAppStore } from '../../store';
import { ACCENTS } from '../../ui/theme';
import { hasPrize } from '../../domain/prizes';
import { askMotionPermission } from '../../domain/shake';
import { Card } from './profile-ui';
import { Toggle } from './SettingsSection';
import { activeSeason, seasonalPref, seasonColors, type SeasonalPref } from '../../domain/seasonal';

/** Perfil → Aparência: tema, tamanho do texto, cor e movimento. */
export function AppearanceCard() {
  const settings = useAppStore(s => s.data?.settings);
  const run = useAppStore(s => s.run);
  if (!settings) return null;
  const set = (patch: Partial<Settings>) => run((d, t) => updateSettings(d, patch, t));
  return (
    <Card title="Aparência" help="aparencia">
      <ThemeChoice value={settings.theme ?? 'system'} onChange={v => set({ theme: v })} />
      {/* W17: tamanho do texto em passos; a tela toda muda na hora, e a frase abaixo serve de prévia */}
      <p className="mt-3 text-sm font-semibold text-muted">Tamanho do texto</p>
      <div role="radiogroup" aria-label="Tamanho do texto" className="mt-1 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
        {TEXT_SCALES.map(t => {
          const on = textScaleOf(settings) === t.id;
          return (
            <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => set({ textScale: t.id })}
              className={`min-h-11 flex-auto rounded-lg px-2 text-sm font-semibold ${on ? 'bg-primary text-white' : 'text-muted'}`}>{t.label}</button>
          );
        })}
      </div>
      <p className="mt-2 rounded-xl bg-surface-2 px-3 py-2" data-testid="previa-do-texto">
        <span className="block font-bold">Supino Reto · 80 kg × 8</span>
        <span className="block text-sm text-muted">É assim que o texto fica no treino. "Padrão" segue o tamanho do seu celular.</span>
      </p>
      {/* M25: cor de destaque */}
      <p className="mt-3 text-sm font-semibold text-muted">Cor de destaque</p>
      <div role="radiogroup" aria-label="Cor de destaque" className="mt-1 flex flex-wrap gap-2">
        {ACCENTS.filter(a => !a.prize || hasPrize(settings, a.prize)).map(a => {
          const on = (settings.accent ?? 'azul') === a.id;
          return (
            <button key={a.id} type="button" role="radio" aria-checked={on} aria-label={a.label} onClick={() => set({ accent: a.id })}
              className={`flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold ${on ? 'bg-surface-2 ring-2 ring-[var(--color-ink)]' : 'bg-surface-2 text-muted'}`}>
              <span aria-hidden="true" className="size-5 rounded-full" style={{ background: a.hex }} />{a.label}
            </button>
          );
        })}
      </div>
      {seasonColors(settings, toDateKey(new Date())) && (
        <p data-testid="cor-da-epoca" className="mt-2 text-xs text-faint">
          Agora o app está com as cores do tema de época. A sua cor volta quando o tema acabar; para usá-la já, desligue "Cores da época" em Temas de época.
        </p>
      )}
      {/* W18: acessibilidade: vale para o app todo, com ou sem tema de época */}
      <Toggle label="Menos movimento (sem animações nem neve)" checked={settings.reduceMotion ?? false} onChange={v => set({ reduceMotion: v })} />
      <Toggle label="Resumo da semana e do mês no Início" checked={settings.recaps ?? true} onChange={v => set({ recaps: v })} />
    </Card>
  );
}

/** Os enfeites de época ficam à parte, depois do que se usa para treinar (KT09). */
export function SeasonCard() {
  const settings = useAppStore(s => s.data?.settings);
  const run = useAppStore(s => s.run);
  if (!settings) return null;
  const set = (patch: Partial<Settings>) => run((d, t) => updateSettings(d, patch, t));
  return (
    <Card title="Temas de época" help="temas-de-epoca">
      <SeasonalChoice settings={settings} set={set} />
      {/* Y17: presente do calendário do advento */}
      {hasPrize(settings, 'enfeite-sequencia') && (
        <Toggle label="Gorrinho de Natal na sequência do Início (presente do advento)" checked={settings.streakHat !== false} onChange={v => set({ streakHat: v })} />
      )}
    </Card>
  );
}

const THEMES: { id: ThemePref; label: string }[] = [
  { id: 'system', label: 'Sistema' },
  { id: 'light', label: 'Claro' },
  { id: 'dark', label: 'Escuro' }
];

function ThemeChoice({ value, onChange }: { value: ThemePref; onChange: (v: ThemePref) => void }) {
  return (
    <div role="radiogroup" aria-label="Tema" className="flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
      {THEMES.map(t => (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} onClick={() => onChange(t.id)}
          className={`min-h-11 flex-auto rounded-lg px-2 text-sm font-semibold ${value === t.id ? 'bg-primary text-white' : 'text-muted'}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

const SEASONAL: { id: SeasonalPref; label: string }[] = [
  { id: 'auto', label: 'Automático' },
  { id: 'on', label: 'Sempre' },
  { id: 'off', label: 'Desligado' }
];

/** Temas de época: Halloween (aranha, morcegos, abóbora escondida) e Natal (neve, pisca-pisca, presente, calendário do advento). */
function SeasonalChoice({ settings, set }: { settings: Settings; set: (patch: Partial<Settings>) => void }) {
  const pref = seasonalPref(settings);
  const now = activeSeason(settings, toDateKey(new Date()));
  return (
    <div>
      <div role="radiogroup" aria-label="Temas de época" className="mt-1 flex flex-wrap gap-1 rounded-xl bg-surface-2 p-1">
        {SEASONAL.map(o => (
          <button key={o.id} type="button" role="radio" aria-checked={pref === o.id} onClick={() => set({ seasonalTheme: o.id })}
            className={`min-h-11 flex-auto rounded-lg px-2 text-sm font-semibold ${pref === o.id ? 'bg-primary text-white' : 'text-muted'}`}>{o.label}</button>
        ))}
      </div>
      <p className="mt-1 text-xs text-faint">
        {pref === 'off' ? 'Sem decorações de época.'
          : pref === 'on' ? 'O ano todo: Natal de novembro a janeiro e Halloween no resto do ano.'
          : `Halloween de 20 a 31 de outubro${now === 'halloween' ? ' (valendo agora)' : ''} e Natal em dezembro${now === 'natal' ? ' (valendo agora)' : ''}, com calendário do advento até o dia 24.`}
      </p>
      {pref !== 'off' && (
        <>
          <Toggle label="Cores da época (abóbora no Halloween, vermelho no Natal)" checked={settings.seasonalColors ?? true} onChange={v => set({ seasonalColors: v })} />
          <Toggle label="Também durante o treino (só um enfeite parado)" checked={settings.seasonalInWorkout ?? true} onChange={v => set({ seasonalInWorkout: v })} />
          {/* Y15: no iPhone, ligar pede a licença do acelerômetro (precisa de um toque) */}
          <Toggle label="Sacudir o celular faz nevar (globo de neve, no Natal)" checked={settings.snowGlobe !== false}
            onChange={v => { set({ snowGlobe: v }); if (v) void askMotionPermission(); }} />
        </>
      )}
    </div>
  );
}

