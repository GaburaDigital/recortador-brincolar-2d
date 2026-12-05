// Seleção de pixels: uma máscara do tamanho da pose (alfa 255 = selecionado).
// As ferramentas de pintura respeitam essa máscara, como no GIMP.

import { criarCanvas, ctx2d, clonarCanvas } from './util';

export type ModoSelecao = 'substituir' | 'adicionar' | 'subtrair' | 'intersecao';

export class Selecao {
  mascara: HTMLCanvasElement | null = null;
  /** contorno animado ("formigas"): duas versões que se alternam */
  formigasA: HTMLCanvasElement | null = null;
  formigasB: HTMLCanvasElement | null = null;

  constructor(public largura: number, public altura: number) {}

  vazia(): boolean { return this.mascara === null; }

  limpar(): void {
    this.mascara = null;
    this.formigasA = this.formigasB = null;
  }

  redimensionar(l: number, a: number): void {
    this.largura = l; this.altura = a; this.limpar();
  }

  /** Combina uma nova forma (desenhada em `forma`, alfa = selecionado) com a seleção atual. */
  combinar(forma: HTMLCanvasElement, modo: ModoSelecao): void {
    if (!this.mascara) {
      // sem seleção: subtrair ou intersectar não tem efeito
      if (modo === 'subtrair' || modo === 'intersecao') return;
      this.mascara = clonarCanvas(forma);
    } else if (modo === 'substituir') {
      this.mascara = clonarCanvas(forma);
    } else {
      const c = ctx2d(this.mascara);
      c.save();
      c.globalCompositeOperation =
        modo === 'adicionar' ? 'source-over' : modo === 'subtrair' ? 'destination-out' : 'destination-in';
      c.drawImage(forma, 0, 0);
      c.restore();
    }
    this.atualizarContorno();
  }

  selecionarTudo(): void {
    const f = criarCanvas(this.largura, this.altura);
    const c = ctx2d(f);
    c.fillStyle = '#000';
    c.fillRect(0, 0, f.width, f.height);
    this.combinar(f, 'substituir');
  }

  inverter(): void {
    const f = criarCanvas(this.largura, this.altura);
    const c = ctx2d(f);
    c.fillStyle = '#000';
    c.fillRect(0, 0, f.width, f.height);
    if (this.mascara) {
      c.globalCompositeOperation = 'destination-out';
      c.drawImage(this.mascara, 0, 0);
    }
    this.mascara = f;
    this.atualizarContorno();
  }

  /** Recalcula as "formigas" (pixels de borda da seleção). */
  atualizarContorno(): void {
    if (!this.mascara) { this.formigasA = this.formigasB = null; return; }
    const L = this.largura, A = this.altura;
    const d = ctx2d(this.mascara).getImageData(0, 0, L, A).data;
    const a = criarCanvas(L, A), b = criarCanvas(L, A);
    const ia = ctx2d(a).createImageData(L, A), ib = ctx2d(b).createImageData(L, A);
    let algum = false;
    const dentro = (x: number, y: number) => x >= 0 && y >= 0 && x < L && y < A && d[(y * L + x) * 4 + 3] > 127;
    for (let y = 0; y < A; y++) {
      for (let x = 0; x < L; x++) {
        if (!dentro(x, y)) continue;
        if (dentro(x - 1, y) && dentro(x + 1, y) && dentro(x, y - 1) && dentro(x, y + 1)) continue;
        algum = true;
        const i = (y * L + x) * 4;
        const listra = ((x + y) >> 2) & 1;
        const v1 = listra ? 0 : 255, v2 = listra ? 255 : 0;
        ia.data[i] = ia.data[i + 1] = ia.data[i + 2] = v1; ia.data[i + 3] = 255;
        ib.data[i] = ib.data[i + 1] = ib.data[i + 2] = v2; ib.data[i + 3] = 255;
      }
    }
    if (!algum) { this.limpar(); return; }
    ctx2d(a).putImageData(ia, 0, 0);
    ctx2d(b).putImageData(ib, 0, 0);
    this.formigasA = a; this.formigasB = b;
  }

  /** Aplica a seleção como recorte sobre um canvas (mantém só o que está selecionado). */
  recortar(alvo: HTMLCanvasElement): void {
    if (!this.mascara) return;
    const c = ctx2d(alvo);
    c.save();
    c.globalCompositeOperation = 'destination-in';
    c.drawImage(this.mascara, 0, 0);
    c.restore();
  }
}
