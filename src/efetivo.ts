// "Pixels efetivos" de uma camada: os pixels guardados MENOS os cortes (regiões furadas).
// É assim que o corte fica não destrutivo: nada é apagado de verdade, só escondido na hora de desenhar/exportar.

import type { Camada, Pose } from './tipos';
import { criarCanvas, ctx2d } from './util';
import { tracarCaminho } from './bezier';

const temporarios = new Map<string, HTMLCanvasElement>();

/** Caminhos válidos (fechados, com 3+ nós) que cortam esta camada. */
export function cortesValidos(c: Camada, pose: Pose) {
  if (!c.cortes.length) return [];
  return c.cortes.map(id => pose.caminhos.find(k => k.id === id)).filter(k => k && k.nos.length >= 3) as Pose['caminhos'];
}

export function pixelsEfetivos(c: Camada, pose: Pose): HTMLCanvasElement {
  const cortes = cortesValidos(c, pose);
  if (!cortes.length) return c.canvas;
  let t = temporarios.get(c.id);
  if (!t || t.width !== c.canvas.width || t.height !== c.canvas.height) {
    t = criarCanvas(c.canvas.width, c.canvas.height);
    temporarios.set(c.id, t);
  }
  const x = ctx2d(t);
  x.save();
  x.globalCompositeOperation = 'copy';
  x.drawImage(c.canvas, 0, 0);
  x.globalCompositeOperation = 'destination-out';
  x.fillStyle = '#000';
  for (const k of cortes) {
    x.beginPath();
    tracarCaminho(x, { ...k, fechado: true });
    x.fill();
  }
  x.restore();
  return t;
}

/** Cópia independente dos pixels efetivos (para quem vai guardar ou mexer no resultado). */
export function copiaEfetiva(c: Camada, pose: Pose): HTMLCanvasElement {
  const e = pixelsEfetivos(c, pose);
  const n = criarCanvas(e.width, e.height);
  ctx2d(n).drawImage(e, 0, 0);
  return n;
}

/** Algum pixel de `pix` cairia dentro de um corte de `c`? (o corte apagaria o que for colado ali) */
export function colideComCortes(c: Camada, pose: Pose, pix: HTMLCanvasElement): boolean {
  const cortes = cortesValidos(c, pose);
  if (!cortes.length) return false;
  const m = criarCanvas(c.canvas.width, c.canvas.height);
  const x = ctx2d(m);
  x.fillStyle = '#000';
  for (const k of cortes) { x.beginPath(); tracarCaminho(x, { ...k, fechado: true }); x.fill(); }
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(pix, 0, 0);
  const d = x.getImageData(0, 0, m.width, m.height).data;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 10) return true;
  return false;
}

/** Camadas (da pose) que estão cortadas por este caminho. */
export function camadasCortadasPor(caminhoId: string, pose: Pose): Camada[] {
  return pose.camadas.filter(c => c.cortes.includes(caminhoId));
}
