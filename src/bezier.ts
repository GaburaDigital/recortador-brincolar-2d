// Geometria dos caminhos Bézier (caneta estilo Inkscape): desenhar, dividir segmentos,
// arredondar nós, mover alças respeitando o tipo de nó e transformar o caminho em máscara.

import type { Caminho, NoBezier, TipoNo } from './tipos';
import { criarCanvas, ctx2d } from './util';

export function novoNo(x: number, y: number, tipo: TipoNo = 'canto'): NoBezier {
  return { x, y, ex: x, ey: y, sx: x, sy: y, tipo };
}

/** Lista de segmentos como pares de índices [i, j]. */
export function segmentos(c: Caminho): [number, number][] {
  const s: [number, number][] = [];
  for (let i = 0; i < c.nos.length - 1; i++) s.push([i, i + 1]);
  if (c.fechado && c.nos.length > 2) s.push([c.nos.length - 1, 0]);
  return s;
}

export function tracarCaminho(ctx: CanvasRenderingContext2D | Path2D, c: Caminho, map?: (x: number, y: number) => { x: number; y: number }): void {
  if (!c.nos.length) return;
  const m = map ?? ((x: number, y: number) => ({ x, y }));
  const p0 = m(c.nos[0].x, c.nos[0].y);
  ctx.moveTo(p0.x, p0.y);
  for (const [i, j] of segmentos(c)) {
    const a = c.nos[i], b = c.nos[j];
    const c1 = m(a.sx, a.sy), c2 = m(b.ex, b.ey), p = m(b.x, b.y);
    ctx.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, p.x, p.y);
  }
  if (c.fechado) ctx.closePath();
}

export function pontoNoSegmento(a: NoBezier, b: NoBezier, t: number): { x: number; y: number } {
  const u = 1 - t;
  const x = u * u * u * a.x + 3 * u * u * t * a.sx + 3 * u * t * t * b.ex + t * t * t * b.x;
  const y = u * u * u * a.y + 3 * u * u * t * a.sy + 3 * u * t * t * b.ey + t * t * t * b.y;
  return { x, y };
}

/** Segmento mais próximo de (x,y): índice do segmento, t e distância. */
export function segmentoMaisProximo(c: Caminho, x: number, y: number): { seg: number; t: number; dist: number } | null {
  let melhor: { seg: number; t: number; dist: number } | null = null;
  segmentos(c).forEach(([i, j], s) => {
    const a = c.nos[i], b = c.nos[j];
    for (let k = 0; k <= 48; k++) {
      const t = k / 48;
      const p = pontoNoSegmento(a, b, t);
      const d = Math.hypot(p.x - x, p.y - y);
      if (!melhor || d < melhor.dist) melhor = { seg: s, t, dist: d };
    }
  });
  return melhor;
}

/** Insere um nó dividindo o segmento em t (algoritmo de De Casteljau: a curva não muda de forma). */
export function dividirSegmento(c: Caminho, seg: number, t: number): number {
  const [i, j] = segmentos(c)[seg];
  const a = c.nos[i], b = c.nos[j];
  const lerp = (p: number, q: number) => p + (q - p) * t;
  const p01x = lerp(a.x, a.sx), p01y = lerp(a.y, a.sy);
  const p12x = lerp(a.sx, b.ex), p12y = lerp(a.sy, b.ey);
  const p23x = lerp(b.ex, b.x), p23y = lerp(b.ey, b.y);
  const p012x = lerp(p01x, p12x), p012y = lerp(p01y, p12y);
  const p123x = lerp(p12x, p23x), p123y = lerp(p12y, p23y);
  const mx = lerp(p012x, p123x), my = lerp(p012y, p123y);
  const reto = ehSegmentoReto(a, b);
  a.sx = p01x; a.sy = p01y;
  b.ex = p23x; b.ey = p23y;
  const n: NoBezier = { x: mx, y: my, ex: p012x, ey: p012y, sx: p123x, sy: p123y, tipo: reto ? 'canto' : 'suave' };
  if (reto) { n.ex = n.sx = mx; n.ey = n.sy = my; a.sx = a.x; a.sy = a.y; b.ex = b.x; b.ey = b.y; }
  const pos = j === 0 ? c.nos.length : j;
  c.nos.splice(pos, 0, n);
  return pos;
}

export function ehSegmentoReto(a: NoBezier, b: NoBezier): boolean {
  return Math.hypot(a.sx - a.x, a.sy - a.y) < 0.01 && Math.hypot(b.ex - b.x, b.ey - b.y) < 0.01;
}

export function vizinhos(c: Caminho, i: number): { ant: number | null; prox: number | null } {
  const n = c.nos.length;
  const ant = i > 0 ? i - 1 : c.fechado && n > 2 ? n - 1 : null;
  const prox = i < n - 1 ? i + 1 : c.fechado && n > 2 ? 0 : null;
  return { ant, prox };
}

/** Arredonda o nó: cria alças na direção dos vizinhos (como "nó suave automático" do Inkscape). */
export function arredondarNo(c: Caminho, i: number): void {
  const no = c.nos[i];
  const { ant, prox } = vizinhos(c, i);
  const A = ant !== null ? c.nos[ant] : null, P = prox !== null ? c.nos[prox] : null;
  let dx: number, dy: number;
  if (A && P) { dx = P.x - A.x; dy = P.y - A.y; }
  else if (P) { dx = P.x - no.x; dy = P.y - no.y; }
  else if (A) { dx = no.x - A.x; dy = no.y - A.y; }
  else return;
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const dA = A ? Math.hypot(no.x - A.x, no.y - A.y) / 3 : 0;
  const dP = P ? Math.hypot(P.x - no.x, P.y - no.y) / 3 : 0;
  no.ex = no.x - dx * dA; no.ey = no.y - dy * dA;
  no.sx = no.x + dx * dP; no.sy = no.y + dy * dP;
  no.tipo = 'suave';
}

/** Deixa o nó reto: recolhe as alças (os segmentos ao lado viram retas). */
export function retoNo(no: NoBezier): void {
  no.ex = no.sx = no.x;
  no.ey = no.sy = no.y;
  no.tipo = 'canto';
}

export function moverNo(no: NoBezier, dx: number, dy: number): void {
  no.x += dx; no.y += dy; no.ex += dx; no.ey += dy; no.sx += dx; no.sy += dy;
}

/** Move uma alça; nós suaves mantêm a outra alça alinhada, simétricos espelham a outra. */
export function moverAlca(no: NoBezier, qual: 'e' | 's', x: number, y: number, quebrar = false): void {
  if (qual === 'e') { no.ex = x; no.ey = y; } else { no.sx = x; no.sy = y; }
  if (quebrar) { no.tipo = 'canto'; return; }
  if (no.tipo === 'canto') return;
  const vx = x - no.x, vy = y - no.y;
  const l = Math.hypot(vx, vy);
  if (l < 0.001) return;
  const outraL = no.tipo === 'simetrico' ? l : qual === 'e' ? Math.hypot(no.sx - no.x, no.sy - no.y) : Math.hypot(no.ex - no.x, no.ey - no.y);
  const ox = no.x - (vx / l) * outraL, oy = no.y - (vy / l) * outraL;
  if (qual === 'e') { no.sx = ox; no.sy = oy; } else { no.ex = ox; no.ey = oy; }
}

/** Ajusta as alças ao mudar o tipo do nó. */
export function definirTipoNo(c: Caminho, i: number, tipo: TipoNo): void {
  const no = c.nos[i];
  const semAlcas = Math.hypot(no.ex - no.x, no.ey - no.y) < 0.01 && Math.hypot(no.sx - no.x, no.sy - no.y) < 0.01;
  no.tipo = tipo;
  if (tipo === 'canto') return;
  if (semAlcas) { arredondarNo(c, i); no.tipo = tipo; }
  if (tipo === 'simetrico' || tipo === 'suave') {
    // alinhar as alças pela média das direções
    const ex = no.x - no.ex, ey = no.y - no.ey, sx = no.sx - no.x, sy = no.sy - no.y;
    let dx = ex + sx, dy = ey + sy;
    const l = Math.hypot(dx, dy);
    if (l < 0.001) return;
    dx /= l; dy /= l;
    let le = Math.hypot(ex, ey), ls = Math.hypot(sx, sy);
    if (tipo === 'simetrico') le = ls = (le + ls) / 2;
    no.ex = no.x - dx * le; no.ey = no.y - dy * le;
    no.sx = no.x + dx * ls; no.sy = no.y + dy * ls;
  }
}

/** Entorta um segmento arrastando o meio dele (igual a puxar a linha no Inkscape). */
export function entortarSegmento(c: Caminho, seg: number, t: number, dx: number, dy: number, base: { a: NoBezier; b: NoBezier }): void {
  const [i, j] = segmentos(c)[seg];
  const a = c.nos[i], b = c.nos[j];
  const tt = Math.min(0.95, Math.max(0.05, t));
  // a curva passa a andar exatamente (dx,dy) no ponto t: B'(t) = B(t) + 3t(1-t)·k·((1-t)² + t²)·δ = B(t) + δ
  const k = 1 / (3 * tt * (1 - tt) * ((1 - tt) * (1 - tt) + tt * tt));
  a.sx = base.a.sx + dx * k * (1 - tt);
  a.sy = base.a.sy + dy * k * (1 - tt);
  b.ex = base.b.ex + dx * k * tt;
  b.ey = base.b.ey + dy * k * tt;
  // manter o tipo dos nós (suave/simétrico) depois de mexer
  if (a.tipo !== 'canto') moverAlca(a, 's', a.sx, a.sy);
  if (b.tipo !== 'canto') moverAlca(b, 'e', b.ex, b.ey);
}

export function caminhoParaMascara(c: Caminho, L: number, A: number): HTMLCanvasElement {
  const m = criarCanvas(L, A);
  const x = ctx2d(m);
  x.fillStyle = '#000';
  x.beginPath();
  tracarCaminho(x, { ...c, fechado: true });
  x.fill();
  return m;
}

/** Espelha o caminho na horizontal (largura do documento). */
export function espelharCaminho(c: Caminho, largura: number): void {
  for (const n of c.nos) {
    n.x = largura - n.x; n.ex = largura - n.ex; n.sx = largura - n.sx;
  }
}
