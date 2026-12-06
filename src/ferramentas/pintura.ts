// Pincel, lápis e borracha. O traço é desenhado num "buffer" separado e depois combinado com a camada,
// assim a opacidade do traço não acumula consigo mesma (igual ao GIMP), e a seleção/trava de alfa são respeitadas.

import type { Ferramenta, EventoPonteiro, Visao } from '../visao';
import { estado, camadaAtiva, avisar, poseAtiva, type OpcoesPincel } from '../estado';
import { registrar } from '../historico';
import { clonarCanvas, criarCanvas, ctx2d } from '../util';
import type { Camada } from '../tipos';
import { mostrarAviso } from '../interface/avisos';

type Modo = 'pincel' | 'lapis' | 'borracha' | 'restaurar';

export class FerramentaPintura implements Ferramenta {
  cursor = 'none';
  private camada: Camada | null = null;
  private antes: HTMLCanvasElement | null = null;
  private buffer: HTMLCanvasElement | null = null;
  private temp: HTMLCanvasElement | null = null;
  private sprite: HTMLCanvasElement | null = null;
  private sujo = false;
  private ultimo: { x: number; y: number; p: number } | null = null;
  private suave: { x: number; y: number } | null = null;
  private resto = 0;
  private fimUltimoTraco: { x: number; y: number } | null = null;
  private origem: HTMLCanvasElement | null = null;

  /** Restaurar: pega os pixels do original sem fundo (ou da referência com fundo). */
  private imagemOrigem(): HTMLCanvasElement | null {
    const pose = poseAtiva();
    if (estado.restaurarDe === 'referencia') {
      const ref = pose.camadas.find(c => c.nome.startsWith('original (refer'));
      if (ref) return ref.canvas;
    }
    return pose.fonte;
  }

  constructor(public nome: Modo) {}

  private opcoes(): OpcoesPincel {
    if (this.nome === 'borracha') return estado.borracha;
    if (this.nome === 'restaurar') return estado.restaurar;
    if (this.nome === 'lapis') {
      return { ...estado.pincel, tamanho: estado.lapisTamanho, dureza: 1, espacamento: 0.25, suavizacao: 0, pressaoTamanho: false };
    }
    return estado.pincel;
  }

  /** "carimbo" redondo com borda suave, já na cor do traço */
  private gerarSprite(diam: number): HTMLCanvasElement {
    const o = this.opcoes();
    const t = Math.max(8, Math.ceil(diam) + 2);
    const s = criarCanvas(t, t);
    const c = ctx2d(s);
    const cor = this.nome === 'borracha' || this.nome === 'restaurar' ? '#000000' : estado.corFrente;
    if (this.nome === 'lapis') {
      // lápis: círculo sem antisserrilhado, pixel a pixel
      const r = diam / 2;
      c.fillStyle = cor;
      const cx = t / 2;
      for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cx;
        if (dx * dx + dy * dy <= r * r + 0.25) c.fillRect(x, y, 1, 1);
      }
      return s;
    }
    const r = t / 2 - 1;
    const g = c.createRadialGradient(t / 2, t / 2, 0, t / 2, t / 2, r);
    const dur = Math.min(0.99, Math.max(0, o.dureza));
    g.addColorStop(0, cor);
    g.addColorStop(dur, cor);
    g.addColorStop(1, cor + '00');
    c.fillStyle = g;
    c.beginPath(); c.arc(t / 2, t / 2, r, 0, Math.PI * 2); c.fill();
    return s;
  }

  aoPressionar(e: EventoPonteiro): void {
    const c = camadaAtiva();
    if (!c) { mostrarAviso('Crie ou escolha uma camada antes de pintar.'); return; }
    if (!c.visivel) { mostrarAviso('A camada está oculta.'); return; }
    if (estado.modoRig) { mostrarAviso('Saia da prévia do rig para pintar.'); return; }
    if (this.nome === 'restaurar') {
      this.origem = this.imagemOrigem();
      if (!this.origem) { mostrarAviso('Esta pose não tem imagem original guardada. Importe a pose de novo.', 'erro'); return; }
    }
    registrar({ borracha: 'Borracha', lapis: 'Lápis', pincel: 'Pincel', restaurar: 'Restaurar do original' }[this.nome], [c.id]);
    this.camada = c;
    this.antes = clonarCanvas(c.canvas);
    this.buffer = criarCanvas(c.canvas.width, c.canvas.height);
    this.temp = criarCanvas(c.canvas.width, c.canvas.height);
    const o = this.opcoes();
    this.sprite = this.gerarSprite(this.nome === 'lapis' ? o.tamanho : Math.max(o.tamanho, 4));
    this.resto = 0;
    const p = this.curva(e.pressao);
    if (e.shift && this.fimUltimoTraco) {
      // Shift+clique: linha reta desde o fim do último traço (como no GIMP)
      this.ultimo = { x: this.fimUltimoTraco.x, y: this.fimUltimoTraco.y, p };
      this.carimbar(this.ultimo.x, this.ultimo.y, p);
      this.linhaAte(e.x, e.y, p);
    } else {
      this.ultimo = { x: e.x, y: e.y, p };
      this.carimbar(e.x, e.y, p);
    }
    this.suave = { x: e.x, y: e.y };
    this.sujo = true;
  }

  aoMover(e: EventoPonteiro): void {
    if (!this.camada || !this.ultimo || !this.suave) return;
    const o = this.opcoes();
    // estabilizador: o ponto segue a caneta com um "atraso" suave
    const k = 1 - Math.min(0.95, o.suavizacao);
    this.suave.x += (e.x - this.suave.x) * k;
    this.suave.y += (e.y - this.suave.y) * k;
    this.linhaAte(this.suave.x, this.suave.y, this.curva(e.pressao));
    this.sujo = true;
  }

  aoSoltar(e: EventoPonteiro): void {
    if (!this.camada) return;
    if (this.suave && this.ultimo) this.linhaAte(e.x * 0.5 + this.suave.x * 0.5, e.y * 0.5 + this.suave.y * 0.5, this.ultimo.p);
    this.compor();
    this.fimUltimoTraco = this.ultimo ? { x: this.ultimo.x, y: this.ultimo.y } : null;
    this.camada = null;
    this.antes = this.buffer = this.temp = null;
    avisar('documento');
  }

  private curva(p: number): number {
    return Math.pow(Math.max(0.001, Math.min(1, p)), this.opcoes().curvaPressao);
  }

  private linhaAte(x: number, y: number, p: number): void {
    const u = this.ultimo!;
    const o = this.opcoes();
    const dx = x - u.x, dy = y - u.y;
    const dist = Math.hypot(dx, dy);
    const passo = Math.max(0.5, o.tamanho * this.fatorTam((u.p + p) / 2) * o.espacamento);
    let t = passo - this.resto;
    while (t <= dist) {
      const f = t / dist;
      this.carimbar(u.x + dx * f, u.y + dy * f, u.p + (p - u.p) * f);
      t += passo;
    }
    this.resto = dist - (t - passo);
    this.ultimo = { x, y, p };
  }

  private fatorTam(p: number): number {
    const o = this.opcoes();
    return o.pressaoTamanho ? o.tamanhoMinimo + (1 - o.tamanhoMinimo) * p : 1;
  }

  private carimbar(x: number, y: number, p: number): void {
    if (!this.buffer || !this.sprite) return;
    const o = this.opcoes();
    const d = Math.max(1, o.tamanho * this.fatorTam(p));
    const c = ctx2d(this.buffer);
    // alfa de cada carimbo calculado para que os carimbos sobrepostos cheguem à opacidade desejada
    const alvo = o.pressaoOpacidade ? p : 1;
    c.globalAlpha = this.nome === 'lapis' ? 1 : Math.min(1, 1 - Math.pow(1 - Math.min(alvo, 0.999), Math.min(1, o.espacamento * 1.5)));
    if (this.nome === 'lapis') {
      const t = this.sprite.width;
      c.drawImage(this.sprite, Math.round(x - t / 2), Math.round(y - t / 2));
    } else {
      const escala = d / (this.sprite.width - 2);
      const t = this.sprite.width * escala;
      c.drawImage(this.sprite, x - t / 2, y - t / 2, t, t);
    }
  }

  /** Junta: camada original + traço (recortado pela seleção) */
  private compor(): void {
    if (!this.camada || !this.antes || !this.buffer || !this.temp) return;
    const o = this.opcoes();
    const tc = ctx2d(this.temp);
    tc.globalCompositeOperation = 'copy';
    tc.drawImage(this.buffer, 0, 0);
    tc.globalCompositeOperation = 'source-over';
    estado.selecao.recortar(this.temp);
    if (this.nome === 'restaurar' && this.origem) {
      // o traço vira máscara: onde passou o pincel, entram os pixels do original
      tc.globalCompositeOperation = 'source-in';
      tc.drawImage(this.origem, 0, 0);
      tc.globalCompositeOperation = 'source-over';
    }
    const lc = ctx2d(this.camada.canvas);
    lc.save();
    lc.globalCompositeOperation = 'copy';
    lc.drawImage(this.antes, 0, 0);
    lc.globalCompositeOperation = this.nome === 'borracha' ? 'destination-out' : this.camada.travarAlfa ? 'source-atop' : 'source-over';
    lc.globalAlpha = o.opacidade;
    lc.drawImage(this.temp, 0, 0);
    lc.restore();
    this.sujo = false;
  }

  desenharCamada(c: Camada): boolean {
    if (this.camada && c === this.camada && this.sujo) this.compor();
    return false;
  }

  desenharSobreposicao(ctx: CanvasRenderingContext2D, v: Visao): void {
    if (!v.mouseDoc) return;
    const o = this.opcoes();
    const t = v.docParaTela(v.mouseDoc.x, v.mouseDoc.y);
    const r = Math.max(1.5, (o.tamanho * v.zoom) / 2);
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#000';
    ctx.beginPath(); ctx.arc(t.x, t.y, r + 0.5, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.arc(t.x, t.y, Math.max(0.5, r - 0.5), 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#000';
    ctx.fillRect(t.x - 0.5, t.y - 0.5, 1.5, 1.5);
    ctx.restore();
  }
}
