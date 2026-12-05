// Janelas de diálogo simples (modais) e um ajudante para criar elementos HTML com menos código.

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K, attrs: Record<string, string | number | boolean | ((e: Event) => void)> = {}, ...filhos: (Node | string | null | undefined)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === 'function') e.addEventListener(k.replace(/^on/, ''), v as EventListener);
    else if (k === 'class') e.className = String(v);
    else if (k === 'html') e.innerHTML = String(v);
    else if (typeof v === 'boolean') { if (v) e.setAttribute(k, ''); }
    else e.setAttribute(k, String(v));
  }
  for (const f of filhos) if (f !== null && f !== undefined) e.append(f);
  return e;
}

export interface Botao { rotulo: string; valor: string; principal?: boolean }

/** Abre um diálogo e resolve com o valor do botão clicado (ou null se fechado). */
export function abrirDialogo(titulo: string, conteudo: HTMLElement, botoes: Botao[], largura = 420): Promise<string | null> {
  return new Promise(resolver => {
    const fundo = el('div', { class: 'dialogo-fundo' });
    const caixa = el('div', { class: 'dialogo', style: `width:${largura}px` });
    const fechar = (v: string | null) => { fundo.remove(); document.removeEventListener('keydown', tecla, true); resolver(v); };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(null); }
      if (e.key === 'Enter' && !(e.target instanceof HTMLTextAreaElement)) {
        const p = botoes.find(b => b.principal);
        if (p) { e.stopPropagation(); e.preventDefault(); fechar(p.valor); }
      }
    };
    document.addEventListener('keydown', tecla, true);
    const barra = el('div', { class: 'dialogo-botoes' });
    for (const b of botoes) barra.append(el('button', { class: b.principal ? 'principal' : '', onclick: () => fechar(b.valor) }, b.rotulo));
    caixa.append(
      el('div', { class: 'dialogo-titulo' }, titulo, el('button', { class: 'dialogo-x', title: 'Fechar', onclick: () => fechar(null) }, '×')),
      el('div', { class: 'dialogo-conteudo' }, conteudo),
      barra,
    );
    fundo.append(caixa);
    document.body.append(fundo);
    const primeiro = caixa.querySelector<HTMLElement>('input, select, textarea');
    primeiro?.focus();
  });
}

export async function perguntarTexto(titulo: string, rotulo: string, valor = ''): Promise<string | null> {
  const inp = el('input', { type: 'text', value: valor, style: 'width:100%' });
  const r = await abrirDialogo(titulo, el('label', { class: 'campo' }, rotulo, inp), [
    { rotulo: 'Cancelar', valor: 'n' }, { rotulo: 'OK', valor: 's', principal: true },
  ]);
  return r === 's' ? inp.value.trim() : null;
}

export async function confirmar(titulo: string, texto: string, sim = 'Sim', nao = 'Cancelar'): Promise<boolean> {
  return (await abrirDialogo(titulo, el('p', {}, texto), [{ rotulo: nao, valor: 'n' }, { rotulo: sim, valor: 's', principal: true }])) === 's';
}

export function escolherArquivos(aceitar: string, varios = false): Promise<File[]> {
  return new Promise(ok => {
    const inp = el('input', { type: 'file', accept: aceitar, style: 'display:none' }) as HTMLInputElement;
    inp.multiple = varios;
    inp.addEventListener('change', () => { ok(inp.files ? [...inp.files] : []); inp.remove(); });
    document.body.append(inp);
    inp.click();
  });
}

/** Linha "rótulo + slider + número" usada nos painéis de opções. */
export function controleDeslizante(rotulo: string, min: number, max: number, passo: number, valor: number,
  aoMudar: (v: number) => void, sufixo = ''): HTMLElement {
  const num = el('input', { type: 'number', min, max, step: passo, value: valor, class: 'num' }) as HTMLInputElement;
  const sl = el('input', { type: 'range', min, max, step: passo, value: valor }) as HTMLInputElement;
  sl.addEventListener('input', () => { num.value = sl.value; aoMudar(Number(sl.value)); });
  num.addEventListener('change', () => { sl.value = num.value; aoMudar(Number(num.value)); });
  return el('div', { class: 'deslizante' }, el('span', { class: 'rot' }, rotulo), sl, num, sufixo ? el('span', { class: 'suf' }, sufixo) : null);
}

export function caixaMarcar(rotulo: string, valor: boolean, aoMudar: (v: boolean) => void, dica = ''): HTMLElement {
  const c = el('input', { type: 'checkbox' }) as HTMLInputElement;
  c.checked = valor;
  c.addEventListener('change', () => aoMudar(c.checked));
  return el('label', { class: 'marcar', title: dica }, c, ' ', rotulo);
}
