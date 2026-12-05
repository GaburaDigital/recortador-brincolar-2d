// Remoção do fundo branco e padronização do tamanho das poses.
// Só apagamos o branco LIGADO À BORDA da imagem (como um balde de tinta vindo de fora),
// assim o jaleco branco e o brilho dos olhos ficam intactos.

import { criarCanvas, ctx2d, limitesAlfa } from './util';

export interface OpcoesFundo {
  tolerancia: number;   // 0..100
  suavizacao: number;   // 0..4 px de borda tratada
  soBorda: boolean;     // só o fundo ligado à borda
  limparSujeira: number; // remove ilhas soltas menores que N px (0 = não)
}

export const OPCOES_FUNDO_PADRAO: OpcoesFundo = { tolerancia: 28, suavizacao: 2, soBorda: true, limparSujeira: 40 };

/** Cor mais comum nas bordas (mediana por canal). Retorna null se a borda já for transparente. */
export function corDoFundo(img: ImageData): [number, number, number] | null {
  const { width: L, height: A, data: d } = img;
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  let transparentes = 0, total = 0;
  const amostra = (x: number, y: number) => {
    const i = (y * L + x) * 4;
    total++;
    if (d[i + 3] < 128) { transparentes++; return; }
    rs.push(d[i]); gs.push(d[i + 1]); bs.push(d[i + 2]);
  };
  for (let x = 0; x < L; x += 2) { amostra(x, 0); amostra(x, A - 1); }
  for (let y = 0; y < A; y += 2) { amostra(0, y); amostra(L - 1, y); }
  if (transparentes / total > 0.6 || !rs.length) return null;
  const med = (v: number[]) => v.sort((a, b) => a - b)[Math.floor(v.length / 2)];
  return [med(rs), med(gs), med(bs)];
}

/** Remove o fundo e devolve um novo canvas. */
export function removerFundo(origem: HTMLCanvasElement, o: OpcoesFundo): { canvas: HTMLCanvasElement; jaTransparente: boolean } {
  const L = origem.width, A = origem.height;
  const img = ctx2d(origem).getImageData(0, 0, L, A);
  const d = img.data;
  const fundo = corDoFundo(img);
  const saida = criarCanvas(L, A);
  if (!fundo) {
    ctx2d(saida).putImageData(img, 0, 0);
    return { canvas: saida, jaTransparente: true };
  }
  const [br, bg, bb] = fundo;
  const tol = (o.tolerancia / 100) * 255;
  const N = L * A;
  const dist = new Float32Array(N);
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    dist[p] = d[i + 3] < 10 ? 0 : Math.max(Math.abs(d[i] - br), Math.abs(d[i + 1] - bg), Math.abs(d[i + 2] - bb));
  }
  const ehFundo = new Uint8Array(N);
  if (o.soBorda) {
    const pilha = new Int32Array(N);
    let topo = 0;
    const semear = (p: number) => { if (!ehFundo[p] && dist[p] <= tol) { ehFundo[p] = 1; pilha[topo++] = p; } };
    for (let x = 0; x < L; x++) { semear(x); semear((A - 1) * L + x); }
    for (let y = 0; y < A; y++) { semear(y * L); semear(y * L + L - 1); }
    while (topo > 0) {
      const p = pilha[--topo];
      const x = p % L;
      if (x > 0) semear(p - 1);
      if (x < L - 1) semear(p + 1);
      if (p >= L) semear(p - L);
      if (p < N - L) semear(p + L);
    }
  } else {
    for (let p = 0; p < N; p++) if (dist[p] <= tol) ehFundo[p] = 1;
  }

  // limpar sujeira: ilhas pequenas que sobraram soltas no fundo
  if (o.limparSujeira > 0) {
    const visto = new Uint8Array(N);
    const fila = new Int32Array(N);
    for (let p0 = 0; p0 < N; p0++) {
      if (ehFundo[p0] || visto[p0]) continue;
      let ini = 0, fim = 0;
      fila[fim++] = p0; visto[p0] = 1;
      while (ini < fim) {
        const p = fila[ini++];
        const x = p % L;
        const viz = [x > 0 ? p - 1 : -1, x < L - 1 ? p + 1 : -1, p >= L ? p - L : -1, p < N - L ? p + L : -1];
        for (const q of viz) if (q >= 0 && !visto[q] && !ehFundo[q]) { visto[q] = 1; fila[fim++] = q; }
      }
      if (fim < o.limparSujeira) for (let k = 0; k < fim; k++) ehFundo[fila[k]] = 1;
    }
  }

  // distância (em px) até o fundo, para tratar a borda
  const faixa = Math.round(o.suavizacao);
  const perto = new Uint8Array(N); // 0 = longe; k = a k px do fundo
  if (faixa > 0) {
    let atual: number[] = [];
    for (let p = 0; p < N; p++) {
      if (ehFundo[p]) continue;
      const x = p % L;
      if ((x > 0 && ehFundo[p - 1]) || (x < L - 1 && ehFundo[p + 1]) || (p >= L && ehFundo[p - L]) || (p < N - L && ehFundo[p + L])) {
        perto[p] = 1; atual.push(p);
      }
    }
    for (let k = 2; k <= faixa; k++) {
      const prox: number[] = [];
      for (const p of atual) {
        const x = p % L;
        for (const q of [x > 0 ? p - 1 : -1, x < L - 1 ? p + 1 : -1, p - L, p + L]) {
          if (q >= 0 && q < N && !ehFundo[q] && !perto[q]) { perto[q] = k; prox.push(q); }
        }
      }
      atual = prox;
    }
  }

  const out = new ImageData(L, A);
  const od = out.data;
  for (let p = 0; p < N; p++) {
    const i = p * 4;
    if (ehFundo[p]) continue; // fica transparente
    let r = d[i], g = d[i + 1], b = d[i + 2], a = d[i + 3] / 255;
    if (perto[p]) {
      // "cor para alfa" (como no GIMP): tira a parte branca da cor da borda e vira transparência
      const canal = (c: number, f: number) => (c > f ? (c - f) / Math.max(1, 255 - f) : (f - c) / Math.max(1, f));
      const alfaCor = Math.max(canal(r, br), canal(g, bg), canal(b, bb));
      const peso = (faixa - perto[p] + 1) / faixa; // mais forte bem na borda
      const novoA = Math.min(1, alfaCor * peso + (1 - peso));
      if (novoA > 0.003) {
        const k = 1 / novoA;
        r = Math.min(255, Math.max(0, (r - br * (1 - novoA)) * k));
        g = Math.min(255, Math.max(0, (g - bg * (1 - novoA)) * k));
        b = Math.min(255, Math.max(0, (b - bb * (1 - novoA)) * k));
      }
      a *= novoA;
    }
    od[i] = r; od[i + 1] = g; od[i + 2] = b; od[i + 3] = Math.round(a * 255);
  }
  ctx2d(saida).putImageData(out, 0, 0);
  return { canvas: saida, jaTransparente: false };
}

export interface OpcoesPadronizar {
  ativo: boolean;
  tamanhoDoc: number;    // documento quadrado (ex.: 1024)
  alturaPersonagem: number; // altura do desenho dentro do documento
  margemChao: number;    // distância do pé até a borda de baixo
}

export const PADRONIZAR_PADRAO: OpcoesPadronizar = { ativo: true, tamanhoDoc: 1024, alturaPersonagem: 900, margemChao: 50 };

/**
 * Recorta o desenho, escala para a altura escolhida e põe no centro, com o "chão" na mesma linha em todas as poses.
 * Se o desenho ficaria largo demais, reduz para caber.
 */
export function padronizar(c: HTMLCanvasElement, o: OpcoesPadronizar): HTMLCanvasElement {
  const T = o.tamanhoDoc;
  const saida = criarCanvas(T, T);
  const lim = limitesAlfa(c, 8);
  if (!lim) return saida;
  let escala = o.alturaPersonagem / lim.a;
  if (lim.l * escala > T - 20) escala = (T - 20) / lim.l;
  const l = lim.l * escala, a = lim.a * escala;
  const x = (T - l) / 2, y = T - o.margemChao - a;
  const s = ctx2d(saida);
  s.imageSmoothingEnabled = true;
  s.imageSmoothingQuality = 'high';
  s.drawImage(c, lim.x, lim.y, lim.l, lim.a, x, y, l, a);
  return saida;
}

/** Só encaixa no documento (sem mudar escala, a não ser que não caiba). */
export function encaixarSemEscala(c: HTMLCanvasElement, T: number): HTMLCanvasElement {
  const saida = criarCanvas(T, T);
  const escala = Math.min(1, T / c.width, T / c.height);
  const l = c.width * escala, a = c.height * escala;
  const s = ctx2d(saida);
  s.imageSmoothingQuality = 'high';
  s.drawImage(c, (T - l) / 2, (T - a) / 2, l, a);
  return saida;
}
