// A "tela" de trabalho: desenha as camadas da pose com zoom e deslocamento,
// e repassa os eventos da caneta/mouse para a ferramenta ativa.

import { estado, poseAtiva, avisar } from './estado';
import { matrizesMundo, pivoMundo } from './rig';
import { limitar } from './util';
import type { Camada } from './tipos';
import { tracarCaminho } from './bezier';
import { pixelsEfetivos } from './efetivo';

export interface EventoPonteiro {
  x: number; y: number;      // coordenadas no documento (podem ter fração)
  tx: number; ty: number;    // coordenadas na tela
  pressao: number;           // 0..1 (mouse = 1)
  caneta: boolean;
  shift: boolean; ctrl: boolean; alt: boolean;
  botao: number;
  original: PointerEvent;
}

export interface Ferramenta {
  nome: string;
  cursor?: string;
  ativar?(): void;
  desativar?(): void;
  aoPressionar?(e: EventoPonteiro): void;
  aoMover?(e: EventoPonteiro): void;
  aoSoltar?(e: EventoPonteiro): void;
  aoPairar?(e: EventoPonteiro): void;
  aoDuploClique?(e: EventoPonteiro): void;
  /** retorna true se tratou a tecla */
  aoTecla?(ev: KeyboardEvent): boolean;
  desenharSobreposicao?(ctx: CanvasRenderingContext2D, v: Visao): void;
  /** se definido, a ferramenta desenha esta camada no lugar da visão (ex.: prévia da transformação) */
  desenharCamada?(c: Camada, ctx: CanvasRenderingContext2D): boolean;
}

export class Visao {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  zoom = 0.6;
  panX = 40;
  panY = 40;
  ferramenta: Ferramenta | null = null;
  private pedido = false;
  private arrastandoPan: { x: number; y: number; px: number; py: number } | null = null;
  private espacoApertado = false;
  private pressionado = false;
  private padraoXadrez: CanvasPattern | null = null;
  mouseDoc: { x: number; y: number } | null = null;
  private fase = 0;
  aoMudarZoom: (() => void) | null = null;
  aoMoverMouse: ((x: number, y: number) => void) | null = null;

  constructor(private recipiente: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'tela-trabalho';
    this.canvas.style.touchAction = 'none';
    recipiente.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    new ResizeObserver(() => this.redimensionar()).observe(recipiente);
    this.redimensionar();
    this.ligarEventos();
    // formigas da seleção andando
    setInterval(() => { if (!estado.selecao.vazia()) { this.fase ^= 1; this.pedirDesenho(); } }, 350);
  }

  private topoAnterior: number | null = null;

  redimensionar(): void {
    const r = this.recipiente.getBoundingClientRect();
    // se a área desceu (ex.: apareceu a faixa do assistente), compensa para o desenho não "pular"
    if (this.topoAnterior !== null) this.panY -= r.top - this.topoAnterior;
    this.topoAnterior = r.top;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(1, Math.floor(r.width * dpr));
    this.canvas.height = Math.max(1, Math.floor(r.height * dpr));
    this.canvas.style.width = r.width + 'px';
    this.canvas.style.height = r.height + 'px';
    this.pedirDesenho();
  }

  get larguraCss(): number { return this.canvas.width / (window.devicePixelRatio || 1); }
  get alturaCss(): number { return this.canvas.height / (window.devicePixelRatio || 1); }

  ajustarNaTela(): void {
    const p = poseAtiva();
    const m = 30;
    this.zoom = Math.min((this.larguraCss - m * 2) / p.largura, (this.alturaCss - m * 2) / p.altura);
    this.zoom = limitar(this.zoom, 0.05, 32);
    this.panX = (this.larguraCss - p.largura * this.zoom) / 2;
    this.panY = (this.alturaCss - p.altura * this.zoom) / 2;
    this.aoMudarZoom?.();
    this.pedirDesenho();
  }

  definirZoom(z: number, cx = this.larguraCss / 2, cy = this.alturaCss / 2): void {
    const novo = limitar(z, 0.05, 32);
    const dx = (cx - this.panX) / this.zoom, dy = (cy - this.panY) / this.zoom;
    this.zoom = novo;
    this.panX = cx - dx * novo;
    this.panY = cy - dy * novo;
    this.aoMudarZoom?.();
    this.pedirDesenho();
  }

  telaParaDoc(tx: number, ty: number): { x: number; y: number } {
    return { x: (tx - this.panX) / this.zoom, y: (ty - this.panY) / this.zoom };
  }
  docParaTela(x: number, y: number): { x: number; y: number } {
    return { x: x * this.zoom + this.panX, y: y * this.zoom + this.panY };
  }

  pedirDesenho(): void {
    if (this.pedido) return;
    this.pedido = true;
    requestAnimationFrame(() => { this.pedido = false; this.desenhar(); });
  }

  private xadrez(): CanvasPattern {
    if (this.padraoXadrez) return this.padraoXadrez;
    const t = document.createElement('canvas');
    t.width = t.height = 16;
    const c = t.getContext('2d')!;
    c.fillStyle = '#9c9c9c'; c.fillRect(0, 0, 16, 16);
    c.fillStyle = '#666'; c.fillRect(0, 0, 8, 8); c.fillRect(8, 8, 8, 8);
    this.padraoXadrez = this.ctx.createPattern(t, 'repeat')!;
    return this.padraoXadrez;
  }

  desenhar(): void {
    const ctx = this.ctx;
    const dpr = window.devicePixelRatio || 1;
    const pose = poseAtiva();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#7a7a7a';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    // fundo xadrez (transparência)
    ctx.save();
    ctx.fillStyle = estado.verLimpo && estado.fundoLimpo !== 'xadrez' ? estado.fundoLimpo : this.xadrez();
    ctx.fillRect(this.panX, this.panY, pose.largura * this.zoom, pose.altura * this.zoom);
    ctx.restore();

    // camadas
    ctx.save();
    ctx.translate(this.panX, this.panY);
    ctx.scale(this.zoom, this.zoom);
    ctx.imageSmoothingEnabled = this.zoom < 2;
    const mundo = estado.modoRig ? matrizesMundo(pose) : null;
    for (const c of pose.camadas) {
      if (!c.visivel) continue;
      ctx.save();
      ctx.globalAlpha = c.opacidade;
      if (mundo) {
        const m = mundo.get(c.id)!;
        ctx.transform(m.a, m.b, m.c, m.d, m.e, m.f);
      }
      // prévia de piscada/fala: achatar em volta de uma linha ou esconder de cima para baixo (pálpebra)
      const pv = estado.previa.get(c.id);
      if (pv) {
        if (pv.sy !== undefined && pv.cy !== undefined) { ctx.translate(0, pv.cy); ctx.scale(1, Math.max(0.02, pv.sy)); ctx.translate(0, -pv.cy); }
        if (pv.recorte !== undefined && pv.y0 !== undefined && pv.y1 !== undefined) {
          const y = pv.y0 + (pv.y1 - pv.y0) * pv.recorte;
          ctx.beginPath(); ctx.rect(-1e5, y, 2e5, 2e5); ctx.clip();
        }
      }
      if (!this.ferramenta?.desenharCamada?.(c, ctx)) ctx.drawImage(pixelsEfetivos(c, pose), 0, 0);
      ctx.restore();
    }

    // formigas da seleção
    const sel = estado.selecao;
    if (!estado.verLimpo && !sel.vazia() && sel.formigasA && sel.formigasB) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.fase ? sel.formigasA : sel.formigasB, 0, 0);
    }
    ctx.restore();

    // borda do documento
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.strokeRect(this.panX - 0.5, this.panY - 0.5, pose.largura * this.zoom + 1, pose.altura * this.zoom + 1);

    // caminhos (regiões) em linha fina quando a caneta não está ativa
    if (estado.verLimpo) { this.desenharSeloLimpo(); return; }
    if (estado.mostrarCaminhos && this.ferramenta?.nome !== 'bezier' && !estado.modoRig) {
      ctx.save();
      for (const cam of pose.caminhos) {
        ctx.beginPath();
        tracarCaminho(ctx, cam, (x, y) => this.docParaTela(x, y));
        ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.strokeStyle = cam.id === estado.caminhoId ? '#d63031' : '#2f6fb3'; ctx.lineWidth = 1; ctx.stroke();
      }
      ctx.restore();
    }

    // pivôs
    if (estado.mostrarPivos || estado.modoRig || estado.ferramenta === 'pivo') this.desenharPivos(mundo);

    if (estado.mostrarAlfinetes || estado.ferramenta === 'alfinete') this.desenharAlfinetes();

    this.ferramenta?.desenharSobreposicao?.(ctx, this);
  }

  /** Aviso discreto no canto enquanto o Ver limpo está ligado. */
  private desenharSeloLimpo(): void {
    const ctx = this.ctx;
    const k = estado.escalaUI;
    const txt = 'Ver limpo · V sai · B troca o fundo';
    ctx.save();
    ctx.font = `${Math.round(12 * k)}px sans-serif`;
    const l = ctx.measureText(txt).width + 16 * k;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(10, 10, l, 24 * k);
    ctx.fillStyle = '#fff';
    ctx.fillText(txt, 10 + 8 * k, 10 + 16 * k);
    ctx.restore();
  }

  /** Alfinetes numerados (comentários presos num ponto do desenho). */
  private desenharAlfinetes(): void {
    const ctx = this.ctx;
    const k = estado.escalaUI;
    const mostrarTexto = estado.ferramenta === 'alfinete';
    for (const a of poseAtiva().alfinetes) {
      const t = this.docParaTela(a.x, a.y);
      ctx.save();
      ctx.translate(t.x, t.y); ctx.scale(k, k);
      // gota apontando para o ponto
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(-4, -8, -11, -12, -11, -21);
      ctx.arc(0, -21, 11, Math.PI, 0);
      ctx.bezierCurveTo(11, -12, 4, -8, 0, 0);
      ctx.fillStyle = '#c0392b'; ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(String(a.n), 0, -21);
      if (mostrarTexto && a.texto) {
        ctx.textAlign = 'left'; ctx.font = '12px sans-serif';
        const linha = a.texto.length > 60 ? a.texto.slice(0, 57) + '…' : a.texto;
        const l = ctx.measureText(linha).width + 10;
        ctx.fillStyle = 'rgba(255,255,240,0.95)'; ctx.fillRect(14, -32, l, 20);
        ctx.strokeStyle = '#c0392b'; ctx.lineWidth = 1; ctx.strokeRect(14, -32, l, 20);
        ctx.fillStyle = '#222'; ctx.fillText(linha, 19, -22);
      }
      ctx.restore();
    }
  }

  private desenharPivos(mundo: Map<string, DOMMatrix> | null): void {
    const ctx = this.ctx;
    const pose = poseAtiva();
    for (const c of pose.camadas) {
      if (!c.pivo || !c.visivel) continue;
      // olhos e boca têm pivô automático: só mostramos quando a camada está ativa (para não poluir o rosto)
      if (c.expressao && c.id !== estado.camadaId && !estado.modoRig) continue;
      const p = mundo ? pivoMundo(c, mundo)! : c.pivo;
      const t = this.docParaTela(p.x, p.y);
      const ativa = c.id === estado.camadaId;
      const k = estado.escalaUI;
      ctx.save();
      ctx.translate(t.x, t.y); ctx.scale(k, k); ctx.translate(-t.x, -t.y);
      ctx.lineWidth = ativa ? 2.5 : 1.5;
      ctx.strokeStyle = '#000';
      ctx.beginPath(); ctx.arc(t.x, t.y, ativa ? 8 : 6, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = ativa ? '#ff3b30' : '#ffcc00';
      ctx.lineWidth = ativa ? 1.5 : 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, ativa ? 8 : 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(t.x - 12, t.y); ctx.lineTo(t.x + 12, t.y);
      ctx.moveTo(t.x, t.y - 12); ctx.lineTo(t.x, t.y + 12);
      ctx.stroke();
      if (ativa || estado.modoRig) {
        ctx.font = 'bold 12px sans-serif';
        ctx.fillStyle = '#000';
        ctx.fillText(c.nome, t.x + 11, t.y - 9);
        ctx.fillStyle = ativa ? '#ff3b30' : '#fff';
        ctx.fillText(c.nome, t.x + 10, t.y - 10);
      }
      ctx.restore();
    }
  }

  // ---------- entrada ----------
  private criarEvento(e: PointerEvent): EventoPonteiro {
    const r = this.canvas.getBoundingClientRect();
    const tx = e.clientX - r.left, ty = e.clientY - r.top;
    const d = this.telaParaDoc(tx, ty);
    const caneta = e.pointerType === 'pen';
    // mouse informa 0.5 quando apertado: tratamos como pressão cheia
    const pressao = caneta ? (e.pressure > 0 ? e.pressure : 0.01) : 1;
    return { x: d.x, y: d.y, tx, ty, pressao, caneta, shift: e.shiftKey, ctrl: e.ctrlKey || e.metaKey, alt: e.altKey, botao: e.button, original: e };
  }

  private ligarEventos(): void {
    const cv = this.canvas;
    cv.addEventListener('contextmenu', e => e.preventDefault());
    cv.addEventListener('pointerdown', e => {
      cv.setPointerCapture(e.pointerId);
      if (e.button === 1 || this.espacoApertado) {
        this.arrastandoPan = { x: e.clientX, y: e.clientY, px: this.panX, py: this.panY };
        cv.style.cursor = 'grabbing';
        return;
      }
      if (e.button !== 0 && e.button !== 2) return;
      this.pressionado = true;
      this.ferramenta?.aoPressionar?.(this.criarEvento(e));
      this.pedirDesenho();
    });
    cv.addEventListener('pointermove', e => {
      if (this.arrastandoPan) {
        this.panX = this.arrastandoPan.px + (e.clientX - this.arrastandoPan.x);
        this.panY = this.arrastandoPan.py + (e.clientY - this.arrastandoPan.y);
        this.pedirDesenho();
        return;
      }
      const ev = this.criarEvento(e);
      this.mouseDoc = { x: ev.x, y: ev.y };
      this.aoMoverMouse?.(ev.x, ev.y);
      if (this.pressionado) {
        // eventos agrupados: a mesa manda muitos pontos por quadro; usar todos deixa o traço liso
        const lista = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
        if (lista.length > 1) for (const sub of lista) this.ferramenta?.aoMover?.(this.criarEvento(sub));
        else this.ferramenta?.aoMover?.(ev);
      } else {
        this.ferramenta?.aoPairar?.(ev);
      }
      this.pedirDesenho();
    });
    const soltar = (e: PointerEvent) => {
      if (this.arrastandoPan) {
        this.arrastandoPan = null;
        this.atualizarCursor();
        return;
      }
      if (!this.pressionado) return;
      this.pressionado = false;
      this.ferramenta?.aoSoltar?.(this.criarEvento(e));
      this.pedirDesenho();
    };
    cv.addEventListener('pointerup', soltar);
    cv.addEventListener('pointercancel', soltar);
    cv.addEventListener('pointerleave', () => { this.mouseDoc = null; this.pedirDesenho(); });
    cv.addEventListener('dblclick', e => {
      const r = cv.getBoundingClientRect();
      const d = this.telaParaDoc(e.clientX - r.left, e.clientY - r.top);
      this.ferramenta?.aoDuploClique?.({ x: d.x, y: d.y, tx: e.clientX - r.left, ty: e.clientY - r.top, pressao: 1, caneta: false,
        shift: e.shiftKey, ctrl: e.ctrlKey, alt: e.altKey, botao: 0, original: e as unknown as PointerEvent });
      this.pedirDesenho();
    });
    cv.addEventListener('wheel', e => {
      e.preventDefault();
      const r = cv.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        const f = Math.exp(-e.deltaY * 0.0025);
        this.definirZoom(this.zoom * f, e.clientX - r.left, e.clientY - r.top);
      } else if (e.shiftKey) {
        this.panX -= e.deltaY + e.deltaX;
      } else {
        this.panX -= e.deltaX;
        this.panY -= e.deltaY;
      }
      this.pedirDesenho();
    }, { passive: false });
    window.addEventListener('keydown', e => {
      if (e.code === 'Space' && !this.alvoDeTexto(e)) {
        if (!this.espacoApertado) { this.espacoApertado = true; cv.style.cursor = 'grab'; }
        e.preventDefault();
      }
    });
    window.addEventListener('keyup', e => {
      if (e.code === 'Space') { this.espacoApertado = false; this.atualizarCursor(); }
    });
  }

  private alvoDeTexto(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  }

  atualizarCursor(): void {
    this.canvas.style.cursor = this.ferramenta?.cursor ?? 'crosshair';
  }

  definirFerramenta(f: Ferramenta): void {
    if (this.ferramenta === f) return;
    this.ferramenta?.desativar?.();
    this.ferramenta = f;
    f.ativar?.();
    this.atualizarCursor();
    this.pedirDesenho();
    avisar('ferramenta');
  }
}
