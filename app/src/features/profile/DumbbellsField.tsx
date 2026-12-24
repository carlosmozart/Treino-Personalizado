// Y48: os halteres que a pessoa tem, em Perfil › Treino › Carga e progressão. Com a lista, a carga
// dos exercícios com halteres anda neles, como a pilha da máquina (T23).
import { useState } from 'react';
import { formatStack, parseStack } from '../../domain/stack';

export function DumbbellsField({ value, onChange }: { value: readonly number[] | undefined; onChange: (next: number[] | undefined) => void }) {
  const [text, setText] = useState(value?.length ? value.join('; ').replace(/\./g, ',') : '');
  const parsed = parseStack(text);
  const changed = parsed.join(';') !== (value ?? []).join(';');
  return (
    <div className="py-1">
      <label className="block font-semibold">Halteres que você tem (kg, cada um)
        <input value={text} onChange={e => setText(e.target.value)} placeholder="Ex.: 2; 4; 6; 8; 10; 12,5 ou 2-30/2" aria-label="Halteres que você tem"
          className="mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 text-base font-normal text-ink" />
      </label>
      <p className="mt-1 text-xs text-faint">
        {parsed.length ? `${parsed.length} halteres: ${formatStack(parsed)}. A carga dos exercícios com halteres anda neles.` : 'Opcional: com a lista, a carga dos exercícios com halteres sobe e desce nos halteres que existem, em vez de 2,5 em 2,5.'}
      </p>
      {changed && (
        <button type="button" onClick={() => onChange(parsed.length ? parsed : undefined)} className="mt-1 h-11 rounded-lg bg-surface-2 px-3 text-sm font-semibold">
          {parsed.length ? 'Salvar os halteres' : 'Tirar a lista'}
        </button>
      )}
    </div>
  );
}
