// Ferramentas mais diretas: seleção retangular, elíptica, laço, varinha mágica, seleção por cor,
// balde de tinta, conta-gotas e lupa.

import type { Ferramenta, EventoPonteiro, Visao } from '../visao';
import { estado, poseAtiva, camadaAtiva, avisar } from '../estado';
import { registrar } from '../historico';
import { criarCanvas, ctx2d, rgbParaHex, expandirMascara } from '../util';
import { amostraParaImagem, compostoVisivel, dentroDoDoc, mascaraParaCanvas, mascaraPorCor, modoPeloEvento } from './comum';
import { mostrarAviso } from '../interface/avisos';
import type { ModoSelecao } from '../selecao';

// ---------- retângulo e elipse ----------
export class FerramentaSelecaoForma implements Ferramenta {
  cursor = 'crosshair';
  private ini: { x: number; y: number } | null = null;
  private fim: { x: number; y: number } | null = null;
  private modo: ModoSelecao = 'substituir';
  constructor(public nome: 'retangulo' | 'elipse') {}

  aoPressionar(e: EventoPonteiro): void {
    this.ini = { x: e.x, y: e.y };
    this.fim = { x: e.x, y: e.y };
    this.modo = modoPeloEvento(e);
  }
  aoMover(e: EventoPonteiro): void {
    if (!this.ini) return;
    let x = e.x, y = e.y;
    if (e.shift && this.modo === 'substituir') {
      // Shift durante o arraste: quadrado / círculo
      const l = Math.max(Math.abs(x - this.ini.x), Math.abs(y - this.ini.y));
      x = this.ini.x + Math.sign(x - this.ini.x || 1) * l;
      y = this.ini.y + Math.sign(y - this.ini.y || 1) * l;
    }
    this.fim = { x, y };
  }
  aoSoltar(): void {
    if (!this.ini || !this.fim) return;
    const pose = poseAtiva();
    const x0 = Math.round(Math.min(this.ini.x, this.fim.x)), y0 = Math.round(Math.min(this.ini.y, this.fim.y));
    const x1 = Math.round(Math.max(this.ini.x, this.fim.x)), y1 = Math.round(Math.max(this.ini.y, this.fim.y));
    this.ini = this.fim = null;
    if (x1 - x0 < 1 || y1 - y0 < 1) {
      if (this.modo === 'substituir') { estado.selecao.limpar(); avisar('selecao'); }
      return;
    }
    const f = criarCanvas(pose.largura, pose.altura);
    const c = ctx2d(f);
    c.fillStyle = '#000';
    if (this.nome === 'retangulo') c.fillRect(x0, y0, x1 - x0, y1 - y0);
    else { c.beginPath(); c.ellipse((x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0, Math.PI * 2); c.fill(); }
    estado.selecao.combinar(f, this.modo);
    avisar('selecao');
  }
  desenharSobreposicao(ctx: CanvasRenderingContext2D, v: Visao): void {
    if (!this.ini || !this.fim) return;
    const a = v.docParaTela(this.ini.x, this.ini.y), b = v.docParaTela(this.fim.x, this.fim.y);
    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#000';
    ctx.beginPath();
    if (this.nome === 'retangulo') ctx.rect(a.x, a.y, b.x - a.x, b.y - a.y);
    else ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#fff';
    ctx.lineDashOffset = 4;
    ctx.stroke();
    ctx.restore();
  }
}

// ---------- laço (mão livre) ----------
export class FerramentaLaco implements Ferramenta {
  nome = 'laco';
  cursor = 'crosshair';
  private pontos: { x: number; y: number }[] = [];
  private modo: ModoSelecao = 'substituir';
  aoPressionar(e: EventoPonteiro): void { this.pontos = [{ x: e.x, y: e.y }]; this.modo = modoPeloEvento(e); }
  aoMover(e: EventoPonteiro): void { if (this.pontos.length) this.pontos.push({ x: e.x, y: e.y }); }
  aoSoltar(): void {
    if (this.pontos.length < 3) {
      this.pontos = [];
      if (this.modo === 'substituir') { estado.selecao.limpar(); avisar('selecao'); }
      return;
    }
    const pose = poseAtiva();
    const f = criarCanvas(pose.largura, pose.altura);
    const c = ctx2d(f);
    c.fillStyle = '#000';
    c.beginPath();
    this.pontos.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
    c.closePath();
    c.fill();
    this.pontos = [];
    estado.selecao.combinar(f, this.modo);
    avisar('selecao');
  }
  desenharSobreposicao(ctx: CanvasRenderingContext2D, v: Visao): void {
    if (this.pontos.length < 2) return;
    ctx.save();
    ctx.beginPath();
    this.pontos.forEach((p, i) => { const t = v.docParaTela(p.x, p.y); i ? ctx.lineTo(t.x, t.y) : ctx.moveTo(t.x, t.y); });
    ctx.strokeStyle = '#000'; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }
}

// ---------- varinha mágica e seleção por cor ----------
export class FerramentaVarinha implements Ferramenta {
  cursor = 'crosshair';
  constructor(public nome: 'varinha' | 'porcor') {}
  aoPressionar(e: EventoPonteiro): void {
    if (!dentroDoDoc(e)) return;
    const img = amostraParaImagem(estado.varinha.amostrarTudo);
    if (!img) { mostrarAviso('Nenhuma camada ativa.'); return; }
    const m = mascaraPorCor(img, e.x, e.y, estado.varinha.tolerancia, this.nome === 'varinha');
    estado.selecao.combinar(mascaraParaCanvas(m, img.width, img.height), modoPeloEvento(e));
    avisar('selecao');
  }
}

// ---------- balde de tinta ----------
export class FerramentaBalde implements Ferramenta {
  nome = 'balde';
  cursor = 'crosshair';
  aoPressionar(e: EventoPonteiro): void {
    const cam = camadaAtiva();
    if (!cam) { mostrarAviso('Escolha uma camada para pintar.'); return; }
    if (!dentroDoDoc(e) && !estado.balde.preencherSelecao) return;
    const pose = poseAtiva();
    let forma: HTMLCanvasElement;
    if (estado.balde.preencherSelecao || (e.shift && !estado.selecao.vazia())) {
      if (estado.selecao.vazia()) { mostrarAviso('Não há seleção para preencher.'); return; }
      forma = estado.selecao.mascara!;
    } else {
      const img = amostraParaImagem(estado.balde.amostrarTudo);
      if (!img) return;
      const m = mascaraPorCor(img, e.x, e.y, estado.balde.tolerancia, true);
      // cresce 1 px para entrar por baixo do antisserrilhado do contorno
      forma = expandirMascara(mascaraParaCanvas(m, img.width, img.height), 1);
      estado.selecao.recortar(forma);
    }
    registrar('Balde de tinta', [cam.id]);
    const tinta = criarCanvas(pose.largura, pose.altura);
    const tc = ctx2d(tinta);
    tc.drawImage(forma, 0, 0);
    tc.globalCompositeOperation = 'source-in';
    tc.fillStyle = e.botao === 2 ? estado.corFundo : estado.corFrente;
    tc.fillRect(0, 0, tinta.width, tinta.height);
    const lc = ctx2d(cam.canvas);
    lc.save();
    lc.globalCompositeOperation = cam.travarAlfa ? 'source-atop' : 'source-over';
    lc.drawImage(tinta, 0, 0);
    lc.restore();
    avisar('documento');
  }
}

// ---------- conta-gotas ----------
export class FerramentaContaGotas implements Ferramenta {
  nome = 'contagotas';
  cursor = 'crosshair';
  private amostra(e: EventoPonteiro): void {
    if (!dentroDoDoc(e)) return;
    const pose = poseAtiva();
    const fonte = estado.contagotas.amostrarTudo ? compostoVisivel(pose) : camadaAtiva()?.canvas;
    if (!fonte) return;
    const d = ctx2d(fonte).getImageData(Math.floor(e.x), Math.floor(e.y), 1, 1).data;
    if (d[3] === 0) return;
    const hex = rgbParaHex(d[0], d[1], d[2]);
    // Ctrl ou botão direito: cor de fundo
    if (e.ctrl || e.botao === 2) estado.corFundo = hex; else estado.corFrente = hex;
    avisar('cores');
  }
  aoPressionar(e: EventoPonteiro): void { this.amostra(e); }
  aoMover(e: EventoPonteiro): void { this.amostra(e); }
}

// ---------- lupa ----------
export class FerramentaZoom implements Ferramenta {
  nome = 'zoom';
  cursor = 'zoom-in';
  constructor(private v: () => Visao) {}
  aoPressionar(e: EventoPonteiro): void {
    const v = this.v();
    v.definirZoom(v.zoom * (e.ctrl || e.alt || e.botao === 2 ? 1 / 1.5 : 1.5), e.tx, e.ty);
  }
}

