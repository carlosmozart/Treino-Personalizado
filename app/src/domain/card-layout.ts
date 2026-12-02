// Cartões que a pessoa escolhe e ordena (X6 no Progresso, Y5 no Início). A escolha fica no
// aparelho (não entra no backup nem na junção).

export interface CardLayout<Id extends string> { order: Id[]; hidden: Id[] }

export interface CardDef<Id extends string> {
  id: Id;
  label: string;
  /** Sempre visível: dá para mudar de lugar, não para esconder. */
  fixed?: boolean;
}

/** As funções de um conjunto de cartões (lista na ordem padrão). */
export function cardLayout<Id extends string>(cards: readonly CardDef<Id>[]) {
  const ids = cards.map(c => c.id);
  const isId = (x: unknown): x is Id => typeof x === 'string' && (ids as string[]).includes(x);
  const unique = (list: Id[]) => [...new Set(list)];
  const fixed = new Set(cards.filter(c => c.fixed).map(c => c.id));
  const DEFAULT: CardLayout<Id> = { order: [...ids], hidden: [] };

  /**
   * Lê o que estava guardado. Cartão que não existe mais é ignorado; cartão novo (de uma versão
   * mais recente) entra visível, no lugar em que vem por padrão em relação aos vizinhos.
   */
  function parse(raw: string | null | undefined): CardLayout<Id> {
    let saved: { order?: unknown; hidden?: unknown } = {};
    try { const v: unknown = JSON.parse(raw ?? ''); if (v && typeof v === 'object') saved = v as typeof saved; } catch { /* nada guardado */ }
    const order = unique(Array.isArray(saved.order) ? saved.order.filter(isId) : []);
    for (const id of ids) {
      if (order.includes(id)) continue;
      const before = ids.slice(0, ids.indexOf(id)).reverse().find(x => order.includes(x));
      order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
    }
    const hidden = unique(Array.isArray(saved.hidden) ? saved.hidden.filter(isId) : []).filter(id => !fixed.has(id));
    return { order, hidden };
  }

  const visible = (l: CardLayout<Id>): Id[] => l.order.filter(id => !l.hidden.includes(id));

  function move(l: CardLayout<Id>, id: Id, delta: -1 | 1): CardLayout<Id> {
    const from = l.order.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= l.order.length) return l;
    const order = [...l.order];
    [order[from], order[to]] = [order[to]!, order[from]!];
    return { ...l, order };
  }

  function setShown(l: CardLayout<Id>, id: Id, shown: boolean): CardLayout<Id> {
    if (fixed.has(id)) return l;
    const hidden = l.hidden.filter(x => x !== id);
    return { ...l, hidden: shown ? hidden : [...hidden, id] };
  }

  const isDefault = (l: CardLayout<Id>) => l.hidden.length === 0 && l.order.every((id, i) => id === ids[i]);
  const label = (id: Id) => cards.find(c => c.id === id)!.label;
  const isFixed = (id: Id) => fixed.has(id);

  return { DEFAULT, parse, serialize: (l: CardLayout<Id>) => JSON.stringify(l), visible, move, setShown, isDefault, label, isFixed };
}

export type CardLayoutApi<Id extends string> = ReturnType<typeof cardLayout<Id>>;
