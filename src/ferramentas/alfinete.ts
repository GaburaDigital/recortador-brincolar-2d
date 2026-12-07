// Alfinete: clique para prender um comentário numerado num ponto do desenho.
// Clique num alfinete para editar o texto; arraste para mudar de lugar.

import type { Ferramenta, EventoPonteiro, Visao } from '../visao';
import { estado, poseAtiva, avisar } from '../estado';
import { registrar } from '../historico';
import { novoId } from '../util';
import type { Alfinete } from '../tipos';
import { abrirDialogo, el } from '../interface/dialogos';

export async function editarAlfinete(a: Alfinete, novo = false): Promise<void> {
  const txt = el('textarea', { rows: 5, style: 'width:100%', placeholder: 'Ex.: "esta mecha balança quando ela pula", "trocar a cor do laço para azul"' }) as HTMLTextAreaElement;
  txt.value = a.texto;
  const r = await abrirDialogo(`Alfinete ${a.n}`, el('div', {}, txt), [
    { rotulo: novo ? 'Cancelar' : 'Apagar alfinete', valor: novo ? 'cancelar' : 'apagar' },
    { rotulo: 'OK', valor: 'ok', principal: true },
  ], 460);
  const pose = poseAtiva();
  if (r === 'ok') {
    registrar(novo ? 'Novo alfinete' : 'Editar alfinete');
    a.texto = txt.value.trim();
    if (novo) pose.alfinetes.push(a);
  } else if (r === 'apagar') {
    registrar('Apagar alfinete');
    pose.alfinetes = pose.alfinetes.filter(x => x.id !== a.id);
  }
  avisar('pose', 'documento');
}

export class FerramentaAlfinete implements Ferramenta {
  nome = 'alfinete';
  cursor = 'crosshair';
  private arrastando: { a: Alfinete; ini: { x: number; y: number }; moveu: boolean } | null = null;
  constructor(private visao: () => Visao) {}

  private achar(x: number, y: number): Alfinete | null {
    const v = this.visao();
    const k = estado.escalaUI;
    for (const a of [...poseAtiva().alfinetes].reverse()) {
      // a cabeça do alfinete fica acima do ponto
      const cx = a.x, cy = a.y - (21 * k) / v.zoom;
      if (Math.hypot(cx - x, cy - y) <= (13 * k) / v.zoom || Math.hypot(a.x - x, a.y - y) <= (6 * k) / v.zoom) return a;
    }
    return null;
  }

  aoPressionar(e: EventoPonteiro): void {
    const a = this.achar(e.x, e.y);
    if (a) { this.arrastando = { a, ini: { x: e.x, y: e.y }, moveu: false }; return; }
    const pose = poseAtiva();
    const n = pose.alfinetes.reduce((m, x) => Math.max(m, x.n), 0) + 1;
    void editarAlfinete({ id: novoId('alf'), n, x: Math.round(e.x), y: Math.round(e.y), texto: '' }, true);
  }
  aoMover(e: EventoPonteiro): void {
    const d = this.arrastando;
    if (!d) return;
    if (!d.moveu && Math.hypot(e.x - d.ini.x, e.y - d.ini.y) * this.visao().zoom < 4) return;
    if (!d.moveu) registrar('Mover alfinete');
    d.moveu = true;
    d.a.x = Math.round(e.x); d.a.y = Math.round(e.y);
    this.visao().pedirDesenho();
  }
  aoSoltar(): void {
    const d = this.arrastando;
    this.arrastando = null;
    if (d && !d.moveu) void editarAlfinete(d.a);
    else if (d) avisar('pose');
  }
}
