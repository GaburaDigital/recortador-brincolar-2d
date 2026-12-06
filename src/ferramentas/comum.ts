// Peças compartilhadas pelas ferramentas: modo de seleção pelas teclas, imagem "tudo visível",
// preenchimento por semelhança de cor (usado no balde e na varinha).

import { estado, poseAtiva } from '../estado';
import type { ModoSelecao } from '../selecao';
import type { EventoPonteiro } from '../visao';
import { criarCanvas, ctx2d } from '../util';
import type { Pose } from '../tipos';
import { pixelsEfetivos } from '../efetivo';

/** Shift = adicionar, Ctrl = subtrair, Shift+Ctrl = intersecção (igual ao GIMP). */
export function modoPeloEvento(e: { shift: boolean; ctrl: boolean }): ModoSelecao {
  if (e.shift && e.ctrl) return 'intersecao';
  if (e.shift) return 'adicionar';
  if (e.ctrl) return 'subtrair';
  return estado.modoSelecao;
}

/** Junta todas as camadas visíveis numa imagem só (sem a prévia do rig). */
export function compostoVisivel(pose: Pose = poseAtiva()): HTMLCanvasElement {
  const c = criarCanvas(pose.largura, pose.altura);
  const x = ctx2d(c);
  for (const cam of pose.camadas) {
    if (!cam.visivel) continue;
    x.globalAlpha = cam.opacidade;
    x.drawImage(pixelsEfetivos(cam, pose), 0, 0);
  }
  return c;
}

/**
 * Máscara (1 = pertence) dos pixels parecidos com o pixel inicial.
 * contiguo=true: só os ligados ao ponto (balde/varinha); false: a imagem toda (seleção por cor).
 */
export function mascaraPorCor(img: ImageData, x0: number, y0: number, tolerancia: number, contiguo: boolean): Uint8Array {
  const { width: L, height: A, data: d } = img;
  const res = new Uint8Array(L * A);
  x0 = Math.floor(x0); y0 = Math.floor(y0);
  if (x0 < 0 || y0 < 0 || x0 >= L || y0 >= A) return res;
  const i0 = (y0 * L + x0) * 4;
  const r0 = d[i0], g0 = d[i0 + 1], b0 = d[i0 + 2], a0 = d[i0 + 3];
  const parecido = (p: number): boolean => {
    const i = p * 4;
    const a = d[i + 3];
    // pixels transparentes: comparar só o alfa (a cor deles não importa)
    if (a0 < 8 && a < 8) return true;
    const da = Math.abs(a - a0);
    if (a0 < 8 || a < 8) return da <= tolerancia;
    return Math.max(Math.abs(d[i] - r0), Math.abs(d[i + 1] - g0), Math.abs(d[i + 2] - b0), da) <= tolerancia;
  };
  if (!contiguo) {
    for (let p = 0; p < L * A; p++) if (parecido(p)) res[p] = 1;
    return res;
  }
  const pilha = new Int32Array(L * A);
  let topo = 0;
  pilha[topo++] = y0 * L + x0;
  res[y0 * L + x0] = 1;
  while (topo > 0) {
    const p = pilha[--topo];
    const x = p % L, y = (p - x) / L;
    if (x > 0 && !res[p - 1] && parecido(p - 1)) { res[p - 1] = 1; pilha[topo++] = p - 1; }
    if (x < L - 1 && !res[p + 1] && parecido(p + 1)) { res[p + 1] = 1; pilha[topo++] = p + 1; }
    if (y > 0 && !res[p - L] && parecido(p - L)) { res[p - L] = 1; pilha[topo++] = p - L; }
    if (y < A - 1 && !res[p + L] && parecido(p + L)) { res[p + L] = 1; pilha[topo++] = p + L; }
  }
  return res;
}

/** Converte a máscara de bytes num canvas (alfa 255 onde =1). */
export function mascaraParaCanvas(m: Uint8Array, L: number, A: number): HTMLCanvasElement {
  const c = criarCanvas(L, A);
  const x = ctx2d(c);
  const img = x.createImageData(L, A);
  for (let p = 0; p < m.length; p++) if (m[p]) img.data[p * 4 + 3] = 255;
  x.putImageData(img, 0, 0);
  return c;
}

export function amostraParaImagem(amostrarTudo: boolean): ImageData | null {
  const pose = poseAtiva();
  if (amostrarTudo) {
    const c = compostoVisivel(pose);
    return ctx2d(c).getImageData(0, 0, c.width, c.height);
  }
  const cam = pose.camadas.find(c => c.id === estado.camadaId);
  if (!cam) return null;
  return ctx2d(cam.canvas).getImageData(0, 0, cam.canvas.width, cam.canvas.height);
}

export function dentroDoDoc(e: EventoPonteiro): boolean {
  const p = poseAtiva();
  return e.x >= 0 && e.y >= 0 && e.x < p.largura && e.y < p.altura;
}
