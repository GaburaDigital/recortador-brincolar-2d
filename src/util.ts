// Funções pequenas usadas em todo lugar: criar canvas, gerar ids sem acento, achar contorno dos pixels.

export function criarCanvas(l: number, a: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(l));
  c.height = Math.max(1, Math.round(a));
  return c;
}

/** contexto 2D com willReadFrequently: deixa getImageData mais rápido (usamos muito no balde, na varinha etc.) */
export function ctx2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  return c.getContext('2d', { willReadFrequently: true })!;
}

export function clonarCanvas(c: HTMLCanvasElement): HTMLCanvasElement {
  const n = criarCanvas(c.width, c.height);
  ctx2d(n).drawImage(c, 0, 0);
  return n;
}

let contadorId = 0;
export function novoId(prefixo = 'c'): string {
  contadorId++;
  return `${prefixo}_${Date.now().toString(36)}${contadorId.toString(36)}`;
}

/** "Braço Esquerdo" -> "braco_esquerdo" (regra Gabura: arquivos sem acento e sem ç) */
export function paraIdAscii(texto: string): string {
  const s = texto
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ç/g, 'c').replace(/Ç/g, 'c')
    .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
  return s || 'sem_nome';
}

/** Retângulo que contém todos os pixels com alfa > limite. null se a camada estiver vazia. */
export function limitesAlfa(c: HTMLCanvasElement, limite = 0): { x: number; y: number; l: number; a: number } | null {
  const { width: L, height: A } = c;
  const d = ctx2d(c).getImageData(0, 0, L, A).data;
  let x0 = L, y0 = A, x1 = -1, y1 = -1;
  for (let y = 0; y < A; y++) {
    const linha = y * L * 4;
    for (let x = 0; x < L; x++) {
      if (d[linha + x * 4 + 3] > limite) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x: x0, y: y0, l: x1 - x0 + 1, a: y1 - y0 + 1 };
}

export function limitar(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function hexParaRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbParaHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
}

export function canvasParaBlob(c: HTMLCanvasElement, tipo = 'image/png', qualidade?: number): Promise<Blob> {
  return new Promise((ok, erro) => c.toBlob(b => (b ? ok(b) : erro(new Error('falha ao gerar imagem'))), tipo, qualidade));
}

export function carregarImagem(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => erro(new Error('não consegui abrir a imagem'));
    img.src = src;
  });
}

export async function blobParaCanvas(b: Blob): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(b);
  try {
    const img = await carregarImagem(url);
    const c = criarCanvas(img.naturalWidth, img.naturalHeight);
    ctx2d(c).drawImage(img, 0, 0);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function baixarBlob(b: Blob, nome: string): void {
  const url = URL.createObjectURL(b);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Dilata (ou erode, com raio negativo) uma máscara alfa usando desenho repetido — rápido e bom o bastante para margens pequenas. */
export function expandirMascara(mascara: HTMLCanvasElement, raio: number): HTMLCanvasElement {
  const r = Math.round(raio);
  if (r === 0) return clonarCanvas(mascara);
  if (r > 0) {
    // passos de 1 px alternando quadrado e cruz: o resultado fica quase redondo (octógono) e é rápido
    let atual = mascara;
    for (let i = 0; i < r; i++) {
      const prox = criarCanvas(mascara.width, mascara.height);
      const cx = ctx2d(prox);
      const desloc = i % 2 === 0
        ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]
        : [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dx, dy] of desloc) cx.drawImage(atual, dx, dy);
      atual = prox;
    }
    return atual;
  }
  // erosão = inverter, dilatar, inverter
  const inv = inverterMascara(mascara);
  const dil = expandirMascara(inv, -r);
  return inverterMascara(dil);
}

export function inverterMascara(m: HTMLCanvasElement): HTMLCanvasElement {
  const s = criarCanvas(m.width, m.height);
  const c = ctx2d(s);
  c.fillStyle = '#000';
  c.fillRect(0, 0, s.width, s.height);
  c.globalCompositeOperation = 'destination-out';
  c.drawImage(m, 0, 0);
  return s;
}
