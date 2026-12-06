// Caneta Bézier (estilo Inkscape). Dois modos:
//  - Desenhar: clique cria nó reto; clique-e-arraste cria nó curvo; clique no 1º nó fecha; Enter/duplo clique termina.
//  - Editar nós: arraste nós, alças e o meio das linhas; Shift seleciona vários; arraste no vazio seleciona por área.
// Em qualquer modo dá para pegar nós e alças já existentes.

import type { Ferramenta, EventoPonteiro, Visao } from '../visao';
import { estado, poseAtiva, avisar } from '../estado';
import { registrar } from '../historico';
import type { Caminho, NoBezier, TipoNo } from '../tipos';
import {
  novoNo, segmentos, tracarCaminho, segmentoMaisProximo, dividirSegmento, arredondarNo, retoNo, moverNo,
  moverAlca, definirTipoNo, entortarSegmento, caminhoParaMascara, vizinhos, pontoNoSegmento,
} from '../bezier';
import { novoId } from '../util';
import type { ModoSelecao } from '../selecao';
import { mostrarAviso } from '../interface/avisos';

type Arraste =
  | { tipo: 'novoNo'; idx: number; ini: { x: number; y: number }; moveu: boolean }
  | { tipo: 'alca'; idx: number; qual: 'e' | 's' }
  | { tipo: 'no'; ini: { x: number; y: number }; ult: { x: number; y: number } }
  | { tipo: 'segmento'; seg: number; t: number; ini: { x: number; y: number }; base: { a: NoBezier; b: NoBezier } }
  | { tipo: 'area'; ini: { x: number; y: number }; fim: { x: number; y: number } };

export class FerramentaBezier implements Ferramenta {
  nome = 'bezier';
  cursor = 'crosshair';
  modo: 'desenhar' | 'editar' = 'desenhar';
  criando = false;
  selecionados = new Set<number>();
  private arraste: Arraste | null = null;
  private mouse: { x: number; y: number } | null = null;
  private terminouEm = 0;
  aoMudar: (() => void) | null = null;

  constructor(private visao: () => Visao) {}

  caminhoAtivo(): Caminho | null {
    return poseAtiva().caminhos.find(c => c.id === estado.caminhoId) ?? null;
  }

  private tol(px: number): number { return (px * estado.escalaUI) / this.visao().zoom; }

  desativar(): void { this.terminar(); }

  /** Encerra o desenho do caminho atual (fica aberto se não foi fechado). */
  terminar(): void {
    const c = this.caminhoAtivo();
    if (this.criando && c && c.nos.length < 2) {
      poseAtiva().caminhos = poseAtiva().caminhos.filter(x => x !== c);
      estado.caminhoId = null;
    }
    if (this.criando) this.terminouEm = performance.now();
    this.criando = false;
    this.validarSelecao();
    avisar('caminhos');
    this.aoMudar?.();
  }

  private validarSelecao(): void {
    const c = this.caminhoAtivo();
    if (!c) { this.selecionados.clear(); return; }
    for (const i of [...this.selecionados]) if (i >= c.nos.length) this.selecionados.delete(i);
  }

  /** Índices dos nós cujas alças aparecem (selecionados e vizinhos). */
  private nosComAlcas(c: Caminho): Set<number> {
    const s = new Set<number>();
    for (const i of this.selecionados) {
      if (i >= c.nos.length) continue;
      s.add(i);
      const { ant, prox } = vizinhos(c, i);
      if (ant !== null) s.add(ant);
      if (prox !== null) s.add(prox);
    }
    if (this.criando && c.nos.length) s.add(c.nos.length - 1);
    return s;
  }

  aoPressionar(e: EventoPonteiro): void {
    this.validarSelecao();
    const pose = poseAtiva();
    const c = this.caminhoAtivo();
    const t = this.tol(9);

    // 1) desenhando um caminho
    if (this.criando && c && !c.fechado) {
      if (c.nos.length >= 3 && Math.hypot(c.nos[0].x - e.x, c.nos[0].y - e.y) <= t) {
        registrar('Fechar caminho');
        c.fechado = true;
        this.criando = false;
        this.modo = 'editar';
        this.selecionados = new Set([0]);
        this.arraste = { tipo: 'novoNo', idx: 0, ini: { x: e.x, y: e.y }, moveu: false };
        avisar('caminhos');
        this.aoMudar?.();
        mostrarAviso('Caminho fechado. Agora você pode ajustar os nós ou transformar em peça.', 'ok');
        return;
      }
      const ult = c.nos[c.nos.length - 1];
      if (ult && Math.hypot(ult.x - e.x, ult.y - e.y) <= this.tol(3)) { this.terminar(); return; }
      registrar('Caneta: novo nó');
      c.nos.push(novoNo(e.x, e.y));
      this.selecionados = new Set([c.nos.length - 1]);
      this.arraste = { tipo: 'novoNo', idx: c.nos.length - 1, ini: { x: e.x, y: e.y }, moveu: false };
      avisar('caminhos');
      return;
    }

    // 2) alças e nós do caminho ativo
    if (c) {
      for (const i of this.nosComAlcas(c)) {
        const n = c.nos[i];
        for (const qual of ['s', 'e'] as const) {
          const hx = qual === 'e' ? n.ex : n.sx, hy = qual === 'e' ? n.ey : n.sy;
          if (Math.hypot(hx - n.x, hy - n.y) < 0.5) continue;
          if (Math.hypot(hx - e.x, hy - e.y) <= this.tol(8)) {
            registrar('Mover alça');
            this.arraste = { tipo: 'alca', idx: i, qual };
            return;
          }
        }
      }
      for (let i = c.nos.length - 1; i >= 0; i--) {
        const n = c.nos[i];
        if (Math.hypot(n.x - e.x, n.y - e.y) <= t) {
          if (e.shift) {
            if (this.selecionados.has(i)) this.selecionados.delete(i); else this.selecionados.add(i);
          } else if (!this.selecionados.has(i)) this.selecionados = new Set([i]);
          registrar('Mover nós');
          this.arraste = { tipo: 'no', ini: { x: e.x, y: e.y }, ult: { x: e.x, y: e.y } };
          this.aoMudar?.();
          return;
        }
      }
      const seg = segmentoMaisProximo(c, e.x, e.y);
      if (seg && seg.dist <= this.tol(6)) {
        const [i, j] = segmentos(c)[seg.seg];
        if (!e.shift) this.selecionados = new Set([i, j]);
        registrar('Entortar segmento');
        this.arraste = { tipo: 'segmento', seg: seg.seg, t: seg.t, ini: { x: e.x, y: e.y },
          base: { a: { ...c.nos[i] }, b: { ...c.nos[j] } } };
        this.aoMudar?.();
        return;
      }
    }

    // 3) outro caminho da pose: passa a ser o ativo
    for (const outro of pose.caminhos) {
      if (outro === c) continue;
      const seg = segmentoMaisProximo(outro, e.x, e.y);
      const perto = outro.nos.some(n => Math.hypot(n.x - e.x, n.y - e.y) <= t);
      if (perto || (seg && seg.dist <= this.tol(6))) {
        estado.caminhoId = outro.id;
        this.selecionados.clear();
        this.modo = 'editar';
        avisar('caminhos');
        this.aoMudar?.();
        return;
      }
    }

    // 4) área vazia
    if (this.modo === 'editar' || e.shift) {
      if (!e.shift) this.selecionados.clear();
      this.arraste = { tipo: 'area', ini: { x: e.x, y: e.y }, fim: { x: e.x, y: e.y } };
      this.aoMudar?.();
      return;
    }
    registrar('Novo caminho');
    const novo: Caminho = { id: novoId('cam_bz'), nome: `Região ${pose.caminhos.length + 1}`, nos: [novoNo(e.x, e.y)], fechado: false };
    pose.caminhos.push(novo);
    estado.caminhoId = novo.id;
    this.criando = true;
    this.selecionados = new Set([0]);
    this.arraste = { tipo: 'novoNo', idx: 0, ini: { x: e.x, y: e.y }, moveu: false };
    avisar('caminhos');
    this.aoMudar?.();
  }

  aoMover(e: EventoPonteiro): void {
    this.mouse = { x: e.x, y: e.y };
    const c = this.caminhoAtivo();
    const a = this.arraste;
    if (!a || !c) return;
    if (a.tipo === 'novoNo') {
      const n = c.nos[a.idx];
      if (!n) return;
      if (!a.moveu && Math.hypot(e.x - a.ini.x, e.y - a.ini.y) < this.tol(3)) return;
      a.moveu = true;
      // arrastar ao criar = nó curvo simétrico (alças espelhadas)
      n.sx = e.x; n.sy = e.y;
      n.ex = 2 * n.x - e.x; n.ey = 2 * n.y - e.y;
      n.tipo = e.alt ? 'canto' : 'simetrico';
    } else if (a.tipo === 'alca') {
      const n = c.nos[a.idx];
      if (n) moverAlca(n, a.qual, e.x, e.y, e.alt);
    } else if (a.tipo === 'no') {
      let dx = e.x - a.ult.x, dy = e.y - a.ult.y;
      if (e.ctrl) {
        // Ctrl: só na horizontal ou vertical
        const tx = e.x - a.ini.x, ty = e.y - a.ini.y;
        if (Math.abs(tx) > Math.abs(ty)) dy = a.ini.y - a.ult.y; else dx = a.ini.x - a.ult.x;
      }
      for (const i of this.selecionados) if (c.nos[i]) moverNo(c.nos[i], dx, dy);
      a.ult = { x: a.ult.x + dx, y: a.ult.y + dy };
    } else if (a.tipo === 'segmento') {
      entortarSegmento(c, a.seg, a.t, e.x - a.ini.x, e.y - a.ini.y, a.base);
    } else if (a.tipo === 'area') {
      a.fim = { x: e.x, y: e.y };
    }
    avisar('caminhos');
  }

  aoPairar(e: EventoPonteiro): void { this.mouse = { x: e.x, y: e.y }; }

  aoSoltar(): void {
    const a = this.arraste;
    const c = this.caminhoAtivo();
    if (a?.tipo === 'area' && c) {
      const x0 = Math.min(a.ini.x, a.fim.x), x1 = Math.max(a.ini.x, a.fim.x);
      const y0 = Math.min(a.ini.y, a.fim.y), y1 = Math.max(a.ini.y, a.fim.y);
      c.nos.forEach((n, i) => { if (n.x >= x0 && n.x <= x1 && n.y >= y0 && n.y <= y1) this.selecionados.add(i); });
    }
    this.arraste = null;
    this.aoMudar?.();
    avisar('caminhos');
  }

  aoDuploClique(e: EventoPonteiro): void {
    if (this.criando) { this.terminar(); return; }
    // o duplo clique que acabou de terminar o desenho não deve inserir nó
    if (performance.now() - this.terminouEm < 600) return;
    const c = this.caminhoAtivo();
    if (!c) return;
    const seg = segmentoMaisProximo(c, e.x, e.y);
    if (seg && seg.dist <= this.tol(6)) {
      registrar('Inserir nó');
      const i = dividirSegmento(c, seg.seg, seg.t);
      this.selecionados = new Set([i]);
      avisar('caminhos');
      this.aoMudar?.();
    }
  }

  aoTecla(ev: KeyboardEvent): boolean {
    if (ev.key === 'Enter' || ev.key === 'Escape') {
      if (this.criando) { this.terminar(); return true; }
      if (ev.key === 'Escape' && this.selecionados.size) { this.selecionados.clear(); this.aoMudar?.(); avisar('caminhos'); return true; }
      return false;
    }
    if (ev.key === 'Delete' || ev.key === 'Backspace') { this.apagarNos(); return true; }
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'a' && this.caminhoAtivo()) {
      this.selecionados = new Set(this.caminhoAtivo()!.nos.map((_, i) => i));
      this.aoMudar?.(); avisar('caminhos');
      return true;
    }
    return false;
  }

  // ---------- comandos dos botões ----------
  private exigirCaminho(): Caminho | null {
    const c = this.caminhoAtivo();
    if (!c) mostrarAviso('Nenhum caminho ativo. Desenhe um com a caneta.');
    return c;
  }

  definirTipo(tipo: TipoNo): void {
    const c = this.exigirCaminho();
    if (!c || !this.selecionados.size) { if (c) mostrarAviso('Selecione nós primeiro.'); return; }
    registrar('Tipo do nó');
    for (const i of this.selecionados) definirTipoNo(c, i, tipo);
    avisar('caminhos'); this.aoMudar?.();
  }

  arredondar(): void {
    const c = this.exigirCaminho();
    if (!c) return;
    registrar('Arredondar nós');
    const alvo = this.selecionados.size ? [...this.selecionados] : c.nos.map((_, i) => i);
    for (const i of alvo) arredondarNo(c, i);
    avisar('caminhos'); this.aoMudar?.();
  }

  deixarReto(): void {
    const c = this.exigirCaminho();
    if (!c) return;
    registrar('Deixar nós retos');
    const alvo = this.selecionados.size ? [...this.selecionados] : c.nos.map((_, i) => i);
    for (const i of alvo) retoNo(c.nos[i]);
    avisar('caminhos'); this.aoMudar?.();
  }

  /** Segmentos entre nós selecionados viram reta (ou curva). */
  segmentosRetos(reto: boolean): void {
    const c = this.exigirCaminho();
    if (!c) return;
    let alvos = segmentos(c).filter(([i, j]) => this.selecionados.has(i) && this.selecionados.has(j));
    if (!alvos.length) alvos = segmentos(c).filter(([i, j]) => this.selecionados.has(i) || this.selecionados.has(j));
    if (!alvos.length) { mostrarAviso('Selecione os nós das pontas do segmento.'); return; }
    registrar(reto ? 'Segmento reto' : 'Segmento curvo');
    for (const [i, j] of alvos) {
      const a = c.nos[i], b = c.nos[j];
      if (reto) {
        a.sx = a.x; a.sy = a.y; b.ex = b.x; b.ey = b.y;
        a.tipo = 'canto'; b.tipo = 'canto';
      } else {
        a.sx = a.x + (b.x - a.x) / 3; a.sy = a.y + (b.y - a.y) / 3;
        b.ex = a.x + ((b.x - a.x) * 2) / 3; b.ey = a.y + ((b.y - a.y) * 2) / 3;
      }
    }
    avisar('caminhos'); this.aoMudar?.();
  }

  alternarFechado(): void {
    const c = this.exigirCaminho();
    if (!c) return;
    if (c.nos.length < 3 && !c.fechado) { mostrarAviso('Precisa de pelo menos 3 nós para fechar.'); return; }
    registrar(c.fechado ? 'Abrir caminho' : 'Fechar caminho');
    c.fechado = !c.fechado;
    this.criando = false;
    avisar('caminhos'); this.aoMudar?.();
  }

  apagarNos(): void {
    const c = this.caminhoAtivo();
    if (!c) return;
    let alvo = [...this.selecionados].sort((a, b) => b - a);
    if (!alvo.length && this.criando) alvo = [c.nos.length - 1];
    if (!alvo.length) return;
    registrar('Apagar nós');
    for (const i of alvo) c.nos.splice(i, 1);
    this.selecionados.clear();
    if (c.nos.length < 3) c.fechado = false;
    if (c.nos.length === 0) {
      poseAtiva().caminhos = poseAtiva().caminhos.filter(x => x.id !== c.id);
      estado.caminhoId = null;
      this.criando = false;
    }
    avisar('caminhos'); this.aoMudar?.();
  }

  /** Insere um nó no meio de cada segmento entre nós selecionados. */
  inserirNos(): void {
    const c = this.exigirCaminho();
    if (!c) return;
    const segs = segmentos(c).map((s, k) => ({ s, k })).filter(({ s: [i, j] }) => this.selecionados.has(i) && this.selecionados.has(j));
    if (!segs.length) { mostrarAviso('Selecione dois nós vizinhos (Shift+clique).'); return; }
    registrar('Inserir nós');
    // do último para o primeiro, para os índices não mudarem
    for (const { k } of segs.reverse()) dividirSegmento(c, k, 0.5);
    this.selecionados.clear();
    avisar('caminhos'); this.aoMudar?.();
  }

  novoCaminho(): void {
    this.terminar();
    this.modo = 'desenhar';
    estado.caminhoId = null;
    this.selecionados.clear();
    avisar('caminhos'); this.aoMudar?.();
    mostrarAviso('Clique para criar nós retos; clique e arraste para nós curvos. Clique no primeiro nó para fechar.');
  }

  /** Transforma o caminho em seleção de pixels. */
  paraSelecao(modo: ModoSelecao): void {
    const c = this.exigirCaminho();
    if (!c) return;
    if (c.nos.length < 3) { mostrarAviso('O caminho precisa de pelo menos 3 nós.'); return; }
    const p = poseAtiva();
    estado.selecao.combinar(caminhoParaMascara(c, p.largura, p.altura), modo);
    avisar('selecao');
  }

  // ---------- desenho na tela ----------
  desenharSobreposicao(ctx: CanvasRenderingContext2D, v: Visao): void {
    const pose = poseAtiva();
    const ativo = this.caminhoAtivo();
    const map = (x: number, y: number) => v.docParaTela(x, y);
    ctx.save();
    for (const c of pose.caminhos) {
      if (c === ativo) continue;
      ctx.beginPath(); tracarCaminho(ctx, c, map);
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = '#2f6fb3'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    if (ativo) this.desenharAtivo(ctx, v, ativo);
    const a = this.arraste;
    if (a?.tipo === 'area') {
      const p = v.docParaTela(a.ini.x, a.ini.y), q = v.docParaTela(a.fim.x, a.fim.y);
      ctx.setLineDash([4, 3]); ctx.strokeStyle = '#000'; ctx.lineWidth = 1;
      ctx.strokeRect(p.x, p.y, q.x - p.x, q.y - p.y);
      ctx.setLineDash([]);
    }
    ctx.restore();
  }

  private desenharAtivo(ctx: CanvasRenderingContext2D, v: Visao, c: Caminho): void {
    const map = (x: number, y: number) => v.docParaTela(x, y);
    ctx.beginPath(); tracarCaminho(ctx, c, map);
    if (c.fechado) { ctx.fillStyle = 'rgba(214, 48, 49, 0.08)'; ctx.fill(); }
    const k = estado.escalaUI;
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 4 * k; ctx.stroke();
    ctx.strokeStyle = '#d63031'; ctx.lineWidth = 2 * k; ctx.stroke();
    // linha de prévia até o mouse
    if (this.criando && this.mouse && c.nos.length && !this.arraste) {
      const u = c.nos[c.nos.length - 1];
      const p0 = map(u.x, u.y), c1 = map(u.sx, u.sy), m = map(this.mouse.x, this.mouse.y);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.bezierCurveTo(c1.x, c1.y, m.x, m.y, m.x, m.y);
      ctx.setLineDash([5, 4]); ctx.strokeStyle = '#d63031'; ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
    }
    // alças
    for (const i of this.nosComAlcas(c)) {
      const n = c.nos[i];
      const p = map(n.x, n.y);
      for (const [hx, hy] of [[n.ex, n.ey], [n.sx, n.sy]]) {
        if (Math.hypot(hx - n.x, hy - n.y) < 0.5) continue;
        const h = map(hx, hy);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(h.x, h.y);
        ctx.strokeStyle = '#2f6fb3'; ctx.lineWidth = 1.3 * k; ctx.stroke();
        ctx.beginPath(); ctx.arc(h.x, h.y, 5 * k, 0, Math.PI * 2);
        ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#2f6fb3'; ctx.stroke();
      }
    }
    // nós: quadrado = canto, círculo = suave, losango = simétrico
    c.nos.forEach((n, i) => {
      const p = map(n.x, n.y);
      const sel = this.selecionados.has(i);
      const r = (i === 0 && this.criando ? 8.5 : 6.5) * k;
      ctx.beginPath();
      if (n.tipo === 'canto') ctx.rect(p.x - r, p.y - r, r * 2, r * 2);
      else if (n.tipo === 'suave') ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      else { ctx.moveTo(p.x, p.y - r - 1); ctx.lineTo(p.x + r + 1, p.y); ctx.lineTo(p.x, p.y + r + 1); ctx.lineTo(p.x - r - 1, p.y); ctx.closePath(); }
      ctx.fillStyle = sel ? '#1e6ff2' : '#fff';
      ctx.fill();
      ctx.strokeStyle = '#000'; ctx.lineWidth = 1.3 * k; ctx.stroke();
    });
    if (c.fechado && c.nos.length) {
      const meio = pontoNoSegmento(c.nos[0], c.nos[1 % c.nos.length], 0.5);
      const p = map(meio.x, meio.y);
      ctx.font = `bold ${Math.round(13 * k)}px sans-serif`;
      ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.strokeText(c.nome, p.x + 6, p.y - 6);
      ctx.fillStyle = '#d63031'; ctx.fillText(c.nome, p.x + 6, p.y - 6);
    }
  }
}
