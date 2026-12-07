// Mover, Transformar (escala/rotação/espelho) e Pivô.
// O Transformar serve para encaixar desenhos importados e peças duplicadas (ex.: a perna de trás).

import type { Ferramenta, EventoPonteiro, Visao } from '../visao';
import { estado, poseAtiva, camadaAtiva, avisar } from '../estado';
import { registrar } from '../historico';
import { clonarCanvas, criarCanvas, ctx2d, limitesAlfa } from '../util';
import type { Camada } from '../tipos';
import { mostrarAviso } from '../interface/avisos';
import { matrizesMundo } from '../rig';
import { pixelsEfetivos } from '../efetivo';

/** Camada mais à frente que tem pixel neste ponto (respeitando a prévia do rig). */
export function camadaNoPonto(x: number, y: number): Camada | null {
  const pose = poseAtiva();
  const mundo = estado.modoRig ? matrizesMundo(pose) : null;
  for (let i = pose.camadas.length - 1; i >= 0; i--) {
    const c = pose.camadas[i];
    if (!c.visivel) continue;
    let px = x, py = y;
    if (mundo) {
      const p = mundo.get(c.id)!.inverse().transformPoint(new DOMPoint(x, y));
      px = p.x; py = p.y;
    }
    if (px < 0 || py < 0 || px >= c.canvas.width || py >= c.canvas.height) continue;
    if (ctx2d(pixelsEfetivos(c, pose)).getImageData(Math.floor(px), Math.floor(py), 1, 1).data[3] > 20) return c;
  }
  return null;
}

// ---------- mover ----------
export class FerramentaMover implements Ferramenta {
  nome = 'mover';
  cursor = 'move';
  escolherPeloClique = false;
  /** leva junto os filhos (ex.: mover o braço leva antebraço e mão) */
  moverFilhos = true;
  private ini: { x: number; y: number } | null = null;
  private dx = 0;
  private dy = 0;
  private camada: Camada | null = null;
  private grupo: Camada[] = [];
  private flutuante: HTMLCanvasElement | null = null; // pixels selecionados sendo movidos
  private base: HTMLCanvasElement | null = null;

  private montarGrupo(cam: Camada): Camada[] {
    if (!this.moverFilhos || !estado.selecao.vazia()) return [cam];
    const pose = poseAtiva();
    const res: Camada[] = [];
    const visitar = (c: Camada) => {
      if (res.includes(c)) return;
      res.push(c);
      for (const f of pose.camadas) if (f.paiId === c.id) visitar(f);
    };
    visitar(cam);
    return res;
  }

  aoPressionar(e: EventoPonteiro): void {
    let cam = camadaAtiva();
    if (this.escolherPeloClique || e.alt) {
      const achada = camadaNoPonto(e.x, e.y);
      if (achada) { cam = achada; estado.camadaId = achada.id; avisar('estrutura'); }
    }
    if (!cam) { mostrarAviso('Nenhuma camada ativa.'); return; }
    if (estado.modoRig) { mostrarAviso('Na prévia do rig use a ferramenta Pivô para girar as peças.'); return; }
    this.camada = cam;
    this.grupo = this.montarGrupo(cam);
    this.ini = { x: e.x, y: e.y };
    this.dx = this.dy = 0;
    if (!estado.selecao.vazia()) {
      // move só o que está selecionado
      this.flutuante = clonarCanvas(cam.canvas);
      estado.selecao.recortar(this.flutuante);
      this.base = clonarCanvas(cam.canvas);
      const bc = ctx2d(this.base);
      bc.globalCompositeOperation = 'destination-out';
      bc.drawImage(estado.selecao.mascara!, 0, 0);
    }
  }
  aoMover(e: EventoPonteiro): void {
    if (!this.ini) return;
    this.dx = Math.round(e.x - this.ini.x);
    this.dy = Math.round(e.y - this.ini.y);
    if (e.shift) { if (Math.abs(this.dx) > Math.abs(this.dy)) this.dy = 0; else this.dx = 0; }
  }
  aoSoltar(): void {
    if (!this.camada || !this.ini) return;
    if (this.dx || this.dy) this.aplicar(this.grupo, this.dx, this.dy);
    this.ini = null; this.camada = null; this.grupo = []; this.flutuante = this.base = null;
  }
  private aplicar(grupo: Camada[], dx: number, dy: number): void {
    registrar(grupo.length > 1 ? 'Mover membro' : 'Mover', grupo.map(c => c.id));
    if (this.flutuante && this.base) {
      const cam = grupo[0];
      const c = ctx2d(cam.canvas);
      c.clearRect(0, 0, cam.canvas.width, cam.canvas.height);
      c.drawImage(this.base, 0, 0);
      c.drawImage(this.flutuante, dx, dy);
      // a seleção acompanha os pixels
      const m = estado.selecao.mascara!;
      const nova = criarCanvas(m.width, m.height);
      ctx2d(nova).drawImage(m, dx, dy);
      estado.selecao.combinar(nova, 'substituir');
    } else {
      for (const cam of grupo) {
        // olho/boca: todas as versões andam juntas
        const lista = cam.expressao ? Object.values(cam.expressao.versoes) : [cam.canvas];
        for (const cv of lista) {
          const copia = clonarCanvas(cv);
          const c = ctx2d(cv);
          c.clearRect(0, 0, cv.width, cv.height);
          c.drawImage(copia, dx, dy);
        }
        // o pivô acompanha a peça
        if (cam.pivo) cam.pivo = { x: cam.pivo.x + dx, y: cam.pivo.y + dy };
      }
    }
    avisar('documento', 'selecao', 'rig');
  }
  aoTecla(ev: KeyboardEvent): boolean {
    const passos: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const p = passos[ev.key];
    const cam = camadaAtiva();
    if (!p || !cam) return false;
    const k = ev.shiftKey ? 10 : 1;
    this.flutuante = this.base = null;
    this.aplicar(this.montarGrupo(cam), p[0] * k, p[1] * k);
    return true;
  }
  desenharCamada(c: Camada, ctx: CanvasRenderingContext2D): boolean {
    if (!this.ini || !this.grupo.includes(c)) return false;
    if (this.flutuante && this.base) {
      ctx.drawImage(this.base, 0, 0);
      ctx.drawImage(this.flutuante, this.dx, this.dy);
    } else ctx.drawImage(pixelsEfetivos(c, poseAtiva()), this.dx, this.dy);
    return true;
  }
}

// ---------- transformar ----------
interface EstadoTransf { cx: number; cy: number; sx: number; sy: number; ang: number }

export class FerramentaTransformar implements Ferramenta {
  nome = 'transformar';
  cursor = 'default';
  private camada: Camada | null = null;
  private caixa: { x: number; y: number; l: number; a: number } | null = null;
  private t: EstadoTransf | null = null;
  private arraste: { tipo: 'mover' | 'escala' | 'girar'; hx: number; hy: number; ini: { x: number; y: number };
    t0: EstadoTransf; ancora: { x: number; y: number } } | null = null;
  aoMudar: (() => void) | null = null;

  constructor(private visao: () => Visao) {}

  ativo(): boolean { return !!this.t; }

  ativar(): void { this.preparar(); }
  desativar(): void { if (this.t && this.alterado()) this.aplicar(); this.limpar(); }

  /** Lê a camada ativa e monta a caixa de transformação em volta dos pixels. */
  preparar(): void {
    this.limpar();
    const cam = camadaAtiva();
    if (!cam) return;
    const lim = limitesAlfa(cam.canvas);
    if (!lim) { mostrarAviso('A camada está vazia.'); return; }
    this.camada = cam;
    this.caixa = lim;
    this.t = { cx: lim.x + lim.l / 2, cy: lim.y + lim.a / 2, sx: 1, sy: 1, ang: 0 };
    this.aoMudar?.();
  }

  private limpar(): void { this.camada = null; this.caixa = null; this.t = null; this.arraste = null; this.aoMudar?.(); }

  private alterado(): boolean {
    if (!this.t || !this.caixa) return false;
    const t = this.t, c = this.caixa;
    return Math.abs(t.cx - (c.x + c.l / 2)) > 0.01 || Math.abs(t.cy - (c.y + c.a / 2)) > 0.01 || t.sx !== 1 || t.sy !== 1 || t.ang !== 0;
  }

  matriz(): DOMMatrix {
    const t = this.t!, c = this.caixa!;
    return new DOMMatrix().translate(t.cx, t.cy).rotate(t.ang).scale(t.sx, t.sy).translate(-(c.x + c.l / 2), -(c.y + c.a / 2));
  }

  /** Ponto local (u,v ∈ -1..1 da caixa) -> documento */
  private ponto(u: number, v: number): { x: number; y: number } {
    const t = this.t!, c = this.caixa!;
    const lx = u * (c.l / 2) * t.sx, ly = v * (c.a / 2) * t.sy;
    const r = (t.ang * Math.PI) / 180;
    return { x: t.cx + lx * Math.cos(r) - ly * Math.sin(r), y: t.cy + lx * Math.sin(r) + ly * Math.cos(r) };
  }

  private alcas(): { hx: number; hy: number; x: number; y: number }[] {
    const lista = [];
    for (const hy of [-1, 0, 1]) for (const hx of [-1, 0, 1]) {
      if (hx === 0 && hy === 0) continue;
      const p = this.ponto(hx, hy);
      lista.push({ hx, hy, ...p });
    }
    return lista;
  }

  espelhar(horizontal: boolean): void {
    if (!this.t) this.preparar();
    if (!this.t) return;
    if (horizontal) this.t.sx = -this.t.sx; else this.t.sy = -this.t.sy;
    this.aoMudar?.();
  }

  definirEscala(pct: number): void {
    if (!this.t) return;
    const s = pct / 100;
    this.t.sx = Math.sign(this.t.sx) * s;
    this.t.sy = Math.sign(this.t.sy) * s;
    this.aoMudar?.();
  }

  definirAngulo(g: number): void { if (this.t) { this.t.ang = g; this.aoMudar?.(); } }
  lerEstado(): EstadoTransf | null { return this.t; }

  aplicar(): void {
    if (!this.camada || !this.t || !this.caixa) return;
    const cam = this.camada;
    if (this.alterado()) {
      registrar('Transformar', [cam.id]);
      const copia = clonarCanvas(cam.canvas);
      const c = ctx2d(cam.canvas);
      c.save();
      c.clearRect(0, 0, cam.canvas.width, cam.canvas.height);
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'high';
      const m = this.matriz();
      c.setTransform(m);
      c.drawImage(copia, 0, 0);
      c.restore();
      if (cam.pivo) {
        const p = m.transformPoint(new DOMPoint(cam.pivo.x, cam.pivo.y));
        cam.pivo = { x: p.x, y: p.y };
      }
      avisar('documento');
    }
    this.preparar();
  }

  cancelar(): void { this.preparar(); }

  aoPressionar(e: EventoPonteiro): void {
    if (estado.modoRig) { mostrarAviso('Saia da prévia do rig para transformar.'); return; }
    if (!this.t || this.camada !== camadaAtiva()) this.preparar();
    if (!this.t) return;
    const tol = (11 * estado.escalaUI) / this.visao().zoom;
    for (const h of this.alcas()) {
      if (Math.hypot(h.x - e.x, h.y - e.y) <= tol) {
        const anc = this.ponto(-h.hx, -h.hy);
        this.arraste = { tipo: 'escala', hx: h.hx, hy: h.hy, ini: { x: e.x, y: e.y }, t0: { ...this.t }, ancora: anc };
        return;
      }
    }
    const dentro = this.dentro(e.x, e.y);
    this.arraste = { tipo: dentro ? 'mover' : 'girar', hx: 0, hy: 0, ini: { x: e.x, y: e.y }, t0: { ...this.t }, ancora: { x: 0, y: 0 } };
  }

  private dentro(x: number, y: number): boolean {
    const inv = this.matriz().inverse();
    const p = inv.transformPoint(new DOMPoint(x, y));
    const c = this.caixa!;
    return p.x >= c.x && p.x <= c.x + c.l && p.y >= c.y && p.y <= c.y + c.a;
  }

  aoMover(e: EventoPonteiro): void {
    const a = this.arraste, t = this.t, c = this.caixa;
    if (!a || !t || !c) return;
    if (a.tipo === 'mover') {
      t.cx = a.t0.cx + (e.x - a.ini.x);
      t.cy = a.t0.cy + (e.y - a.ini.y);
    } else if (a.tipo === 'girar') {
      const ang0 = Math.atan2(a.ini.y - a.t0.cy, a.ini.x - a.t0.cx);
      const ang1 = Math.atan2(e.y - a.t0.cy, e.x - a.t0.cx);
      let g = a.t0.ang + ((ang1 - ang0) * 180) / Math.PI;
      if (e.shift) g = Math.round(g / 15) * 15;
      t.ang = g;
    } else {
      const r = (-a.t0.ang * Math.PI) / 180;
      const mx = e.x - a.ancora.x, my = e.y - a.ancora.y;
      const dx = mx * Math.cos(r) - my * Math.sin(r);
      const dy = mx * Math.sin(r) + my * Math.cos(r);
      let sx = a.t0.sx, sy = a.t0.sy;
      if (a.hx !== 0) sx = dx / (c.l * a.hx) || 0.001;
      if (a.hy !== 0) sy = dy / (c.a * a.hy) || 0.001;
      // cantos mantêm a proporção (Shift libera)
      if (a.hx !== 0 && a.hy !== 0 && !e.shift) {
        const k = Math.max(Math.abs(sx / a.t0.sx), Math.abs(sy / a.t0.sy));
        sx = a.t0.sx * k * (Math.sign(sx) === Math.sign(a.t0.sx) ? 1 : -1);
        sy = a.t0.sy * k * (Math.sign(sy) === Math.sign(a.t0.sy) ? 1 : -1);
      }
      t.sx = sx; t.sy = sy;
      const rr = (a.t0.ang * Math.PI) / 180;
      const ox = a.hx * (c.l / 2) * sx, oy = a.hy * (c.a / 2) * sy;
      t.cx = a.ancora.x + ox * Math.cos(rr) - oy * Math.sin(rr);
      t.cy = a.ancora.y + ox * Math.sin(rr) + oy * Math.cos(rr);
    }
    this.aoMudar?.();
  }

  aoSoltar(): void { this.arraste = null; }

  aoTecla(ev: KeyboardEvent): boolean {
    if (ev.key === 'Enter') { this.aplicar(); mostrarAviso('Transformação aplicada.', 'ok'); return true; }
    if (ev.key === 'Escape') { this.cancelar(); return true; }
    return false;
  }

  desenharCamada(c: Camada, ctx: CanvasRenderingContext2D): boolean {
    if (!this.t || c !== this.camada) return false;
    ctx.save();
    const m = this.matriz();
    ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(c.canvas, 0, 0);
    ctx.restore();
    return true;
  }

  desenharSobreposicao(ctx: CanvasRenderingContext2D, v: Visao): void {
    if (!this.t) return;
    const cantos = [this.ponto(-1, -1), this.ponto(1, -1), this.ponto(1, 1), this.ponto(-1, 1)].map(p => v.docParaTela(p.x, p.y));
    ctx.save();
    ctx.beginPath();
    cantos.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
    ctx.closePath();
    ctx.strokeStyle = '#000'; ctx.lineWidth = 3; ctx.stroke();
    ctx.strokeStyle = '#ffd400'; ctx.lineWidth = 1; ctx.stroke();
    for (const h of this.alcas()) {
      const p = v.docParaTela(h.x, h.y);
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000';
      const m = 6 * estado.escalaUI;
      ctx.fillRect(p.x - m, p.y - m, m * 2, m * 2);
      ctx.strokeRect(p.x - m, p.y - m, m * 2, m * 2);
    }
    const c = v.docParaTela(this.t.cx, this.t.cy);
    ctx.beginPath(); ctx.arc(c.x, c.y, 4, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

// ---------- pivô ----------
export class FerramentaPivo implements Ferramenta {
  nome = 'pivo';
  cursor = 'crosshair';
  private arrastando: Camada | null = null;
  private girando: { cam: Camada; ang0: number; rot0: number; centro: { x: number; y: number } } | null = null;

  constructor(private visao: () => Visao) {}

  aoPressionar(e: EventoPonteiro): void {
    const pose = poseAtiva();
    const v = this.visao();
    const tol = (12 * estado.escalaUI) / v.zoom;
    if (estado.modoRig) {
      // na prévia: arrastar sobre uma peça gira essa peça em volta do pivô dela
      const cam = camadaNoPonto(e.x, e.y) ?? camadaAtiva();
      if (!cam) return;
      estado.camadaId = cam.id;
      if (!cam.pivo) { mostrarAviso(`"${cam.nome}" ainda não tem pivô.`); avisar('estrutura'); return; }
      const mundo = matrizesMundo(pose);
      const pai = cam.paiId ? mundo.get(cam.paiId) : null;
      const centro = pai ? pai.transformPoint(new DOMPoint(cam.pivo.x, cam.pivo.y)) : cam.pivo;
      this.girando = { cam, ang0: Math.atan2(e.y - centro.y, e.x - centro.x), rot0: cam.rotacaoTeste, centro: { x: centro.x, y: centro.y } };
      avisar('estrutura');
      return;
    }
    // pegar um pivô existente (qualquer camada)
    for (let i = pose.camadas.length - 1; i >= 0; i--) {
      const c = pose.camadas[i];
      if (c.pivo && c.visivel && Math.hypot(c.pivo.x - e.x, c.pivo.y - e.y) <= tol) {
        registrar('Mover pivô');
        estado.camadaId = c.id;
        this.arrastando = c;
        avisar('estrutura');
        return;
      }
    }
    const cam = camadaAtiva();
    if (!cam) { mostrarAviso('Escolha a camada (peça) que vai receber o pivô.'); return; }
    registrar('Definir pivô');
    cam.pivo = { x: Math.round(e.x), y: Math.round(e.y) };
    this.arrastando = cam;
    avisar('documento', 'rig', 'estrutura');
  }
  aoMover(e: EventoPonteiro): void {
    if (this.girando) {
      const g = this.girando;
      let rot = g.rot0 + ((Math.atan2(e.y - g.centro.y, e.x - g.centro.x) - g.ang0) * 180) / Math.PI;
      rot = ((rot + 540) % 360) - 180;
      if (e.shift) rot = Math.round(rot / 15) * 15;
      g.cam.rotacaoTeste = Math.round(rot);
      avisar('rig');
      return;
    }
    if (!this.arrastando) return;
    this.arrastando.pivo = { x: Math.round(e.x), y: Math.round(e.y) };
    avisar('rig');
  }
  aoSoltar(): void {
    if (this.arrastando || this.girando) avisar('estrutura');
    this.arrastando = null; this.girando = null;
  }
  aoTecla(ev: KeyboardEvent): boolean {
    const cam = camadaAtiva();
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && cam?.pivo && !estado.modoRig) {
      registrar('Remover pivô');
      cam.pivo = null;
      avisar('documento', 'rig', 'estrutura');
      return true;
    }
    return false;
  }
}

