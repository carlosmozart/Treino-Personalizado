// Procura o que passou da borda da tela, para o relatório mostrar um corte com a fonte ampliada sem
// depender de um print. Anota a etiqueta e as classes, nunca o texto (pode ser dado da pessoa).
const SELECTOR = 'button, a, input, select, h1, h2, h3, p, [role="switch"], [role="timer"]';

const scrolls = (el: Element) => /auto|scroll|hidden|clip/.test(getComputedStyle(el).overflowX);

/** Só o que não está dentro de uma faixa que rola de lado (ou que esconde de propósito). */
function inStrip(el: Element, root: Element): boolean {
  for (let p = el.parentElement; p && p !== root; p = p.parentElement) if (p.scrollWidth > p.clientWidth + 1 && scrolls(p)) return true;
  return false;
}

export function findCuts(root: Element, width: number): string[] {
  const out = new Set<string>();
  for (const el of root.querySelectorAll<HTMLElement>(SELECTOR)) {
    // o presente e a abóbora da época espiam pela beira de propósito
    if (el.matches('.hw-peek')) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 || r.height <= 1) continue;
    const beyond = r.right > width + 1 || r.left < -1;
    const spills = el.tagName === 'BUTTON' && el.scrollWidth > el.clientWidth + 2 && !scrolls(el);
    if ((beyond || spills) && !inStrip(el, root)) out.add(`${beyond ? 'fora da tela' : 'texto maior que o botão'}: ${el.tagName.toLowerCase()}.${String(el.className).replace(/\s+/g, '.').slice(0, 90)}`);
    if (out.size >= 5) break;
  }
  return [...out];
}
