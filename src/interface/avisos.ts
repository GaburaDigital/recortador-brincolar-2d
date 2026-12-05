// Mensagens rápidas no canto da tela e na barra de status.

let barra: HTMLElement | null = null;
let caixa: HTMLElement | null = null;

export function prepararAvisos(barraStatus: HTMLElement): void {
  barra = barraStatus;
  caixa = document.createElement('div');
  caixa.className = 'avisos';
  document.body.appendChild(caixa);
}

export function mostrarAviso(texto: string, tipo: 'info' | 'erro' | 'ok' = 'info'): void {
  if (barra) barra.textContent = texto;
  if (!caixa) return;
  const el = document.createElement('div');
  el.className = 'aviso aviso-' + tipo;
  el.textContent = texto;
  caixa.appendChild(el);
  setTimeout(() => el.classList.add('saindo'), 2600);
  setTimeout(() => el.remove(), 3200);
}

export function status(texto: string): void {
  if (barra) barra.textContent = texto;
}
