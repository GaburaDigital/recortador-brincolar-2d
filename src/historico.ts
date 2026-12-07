// Desfazer/refazer (20 passos). Antes de cada alteração chamamos registrar():
// ele guarda a "estrutura" da pose (lista de camadas, caminhos) e os pixels das camadas que vão mudar.

import type { Camada, Pose } from './tipos';
import { estado, poseAtiva, avisar } from './estado';
import { ctx2d } from './util';

const LIMITE = 20;

interface Entrada {
  descricao: string;
  poseId: string;
  poses: Pose[];
  camadas: Camada[];
  caminhosJson: string;
  comentario: string;
  fonte: HTMLCanvasElement | null;
  alfinetesJson: string;
  camadaId: string | null;
  pixels: Map<string, ImageData>;
}

function copiarCamada(c: Camada): Camada {
  return { ...c, pivo: c.pivo ? { ...c.pivo } : null, cortes: [...c.cortes], regiao: c.regiao ? { ...c.regiao } : null,
    expressao: c.expressao ? { ...c.expressao, versoes: { ...c.expressao.versoes } } : null };
}

/** Todos os canvases de uma camada (olho/boca têm uma por versão). Chave usada nos pixels guardados. */
function canvasesDa(c: Camada): [string, HTMLCanvasElement][] {
  if (!c.expressao) return [[c.id, c.canvas]];
  return Object.entries(c.expressao.versoes).map(([v, cv]) => [`${c.id}::${v}`, cv]);
}

const pilhaDesfazer: Entrada[] = [];
const pilhaRefazer: Entrada[] = [];

function capturar(descricao: string, idsPixels: string[]): Entrada {
  const pose = poseAtiva();
  const pixels = new Map<string, ImageData>();
  for (const id of idsPixels) {
    const c = pose.camadas.find(x => x.id === id.split('::')[0]);
    if (!c) continue;
    for (const [k, cv] of canvasesDa(c)) pixels.set(k, ctx2d(cv).getImageData(0, 0, cv.width, cv.height));
  }
  return {
    descricao,
    poseId: pose.id,
    poses: [...estado.projeto.poses],
    camadas: pose.camadas.map(copiarCamada),
    caminhosJson: JSON.stringify(pose.caminhos),
    comentario: pose.comentario,
    fonte: pose.fonte,
    alfinetesJson: JSON.stringify(pose.alfinetes),
    camadaId: estado.camadaId,
    pixels,
  };
}

function restaurar(e: Entrada): void {
  estado.projeto.poses = [...e.poses];
  const pose = estado.projeto.poses.find(p => p.id === e.poseId);
  if (!pose) return;
  pose.camadas = e.camadas.map(copiarCamada);
  pose.caminhos = JSON.parse(e.caminhosJson);
  pose.comentario = e.comentario;
  pose.fonte = e.fonte;
  pose.alfinetes = JSON.parse(e.alfinetesJson);
  for (const [chave, dados] of e.pixels) {
    const [id, versao] = chave.split('::');
    const c = pose.camadas.find(x => x.id === id);
    if (!c) continue;
    const cv = versao && c.expressao ? c.expressao.versoes[versao] : c.canvas;
    if (cv && cv.width === dados.width && cv.height === dados.height) ctx2d(cv).putImageData(dados, 0, 0);
  }
  estado.poseId = pose.id;
  estado.camadaId = e.camadaId && pose.camadas.some(c => c.id === e.camadaId) ? e.camadaId : pose.camadas.at(-1)?.id ?? null;
  if (estado.caminhoId && !pose.caminhos.some(c => c.id === estado.caminhoId)) estado.caminhoId = null;
  avisar('pose', 'estrutura', 'documento', 'caminhos', 'rig');
}

/** Chame ANTES de mudar algo. `idsPixels`: camadas cujos pixels serão alterados. */
export function registrar(descricao: string, idsPixels: string[] = []): void {
  pilhaDesfazer.push(capturar(descricao, idsPixels));
  if (pilhaDesfazer.length > LIMITE) pilhaDesfazer.shift();
  pilhaRefazer.length = 0;
  avisarHistorico();
}

export function desfazer(): string | null {
  const e = pilhaDesfazer.pop();
  if (!e) return null;
  if (e.poseId !== estado.poseId) estado.poseId = e.poseId;
  pilhaRefazer.push(capturar(e.descricao, [...new Set([...e.pixels.keys()].map(k => k.split('::')[0]))]));
  restaurar(e);
  avisarHistorico();
  return e.descricao;
}

export function refazer(): string | null {
  const e = pilhaRefazer.pop();
  if (!e) return null;
  if (e.poseId !== estado.poseId) estado.poseId = e.poseId;
  pilhaDesfazer.push(capturar(e.descricao, [...new Set([...e.pixels.keys()].map(k => k.split('::')[0]))]));
  restaurar(e);
  avisarHistorico();
  return e.descricao;
}

export function limparHistorico(): void {
  pilhaDesfazer.length = 0;
  pilhaRefazer.length = 0;
  avisarHistorico();
}

export function listaHistorico(): { desfazer: string[]; refazer: string[] } {
  return { desfazer: pilhaDesfazer.map(e => e.descricao), refazer: pilhaRefazer.map(e => e.descricao) };
}

const ouvintesHist: (() => void)[] = [];
export function aoMudarHistorico(fn: () => void): void { ouvintesHist.push(fn); }
function avisarHistorico(): void { ouvintesHist.forEach(f => f()); }
