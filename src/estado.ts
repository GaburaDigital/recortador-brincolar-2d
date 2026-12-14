// Estado global da ferramenta (como um "autoload" da Godot): projeto aberto, pose e camada ativas,
// ferramenta escolhida, cores e um sistema simples de avisos (eventos) para a interface se atualizar.

import type { Camada, NomeFerramenta, Pose, Projeto, TipoCamada, ConfigFala, ConfigPiscada } from './tipos';
import { VERSAO_FORMATO } from './tipos';
import { Selecao } from './selecao';
import { criarCanvas, novoId } from './util';

export const TAMANHO_PADRAO = 1024;

export type Evento = 'documento' | 'estrutura' | 'ferramenta' | 'cores' | 'pose' | 'selecao' | 'caminhos' | 'rig' | 'projeto';

export function novaPose(id: string, nome: string, l = TAMANHO_PADRAO, a = TAMANHO_PADRAO): Pose {
  return { id, nome, largura: l, altura: a, camadas: [], caminhos: [], comentario: '', fonte: null, alfinetes: [] };
}

export function novoProjeto(nome = 'Personagem'): Projeto {
  return {
    versao_formato: VERSAO_FORMATO,
    id: 'personagem',
    nome,
    comentario: '',
    poses: [novaPose('frente', 'Frente'), novaPose('lado', 'Lado'), novaPose('costa', 'Costas')],
    criadoEm: new Date().toISOString(),
    animacoes: [],
    configFala: { ...FALA_PADRAO },
    configPiscada: { ...PISCADA_PADRAO },
  };
}

export const FALA_PADRAO: ConfigFala = { sensibilidade: 1.6, trocaMs: 110, achatamento: 0.25, silencio: 0.08, usarGrito: true, limiarGrito: 0.85 };
export const PISCADA_PADRAO: ConfigPiscada = { modo: 'achatar', duracaoMs: 220, intervaloMin: 2, intervaloMax: 5 };

export interface OpcoesPincel {
  tamanho: number;
  dureza: number;      // 0..1
  opacidade: number;   // 0..1
  espacamento: number; // fração do diâmetro
  suavizacao: number;  // 0..0.95 (estabilizador)
  pressaoTamanho: boolean;
  pressaoOpacidade: boolean;
  tamanhoMinimo: number; // fração do tamanho quando a pressão é quase zero
  curvaPressao: number;  // gama: <1 = mais macio, >1 = precisa apertar mais
}

export const estado = {
  projeto: novoProjeto(),
  poseId: 'frente',
  camadaId: null as string | null,
  caminhoId: null as string | null,
  ferramenta: 'pincel' as NomeFerramenta,
  corFrente: '#000000',
  corFundo: '#ffffff',
  selecao: new Selecao(TAMANHO_PADRAO, TAMANHO_PADRAO),
  modoSelecao: 'substituir' as 'substituir' | 'adicionar' | 'subtrair' | 'intersecao',
  modoRig: false,
  mostrarPivos: true,
  mostrarCaminhos: true,
  mostrarAlfinetes: true,
  /** "Ver limpo": esconde regiões, pivôs, alfinetes, seleção e marcas das ferramentas (só o desenho) */
  verLimpo: false,
  /** fundo usado no Ver limpo: xadrez ou uma cor (ajuda a achar franjas e manchas) */
  fundoLimpo: 'xadrez' as 'xadrez' | string,
  sincronizarOlhos: true,
  /** prévia de piscada/fala: transformação temporária por camada (não é salva) */
  previa: new Map<string, { sy?: number; cy?: number; recorte?: number; y0?: number; y1?: number }>(),
  sujo: false,
  pincel: {
    tamanho: 12, dureza: 0.8, opacidade: 1, espacamento: 0.1, suavizacao: 0.3,
    pressaoTamanho: true, pressaoOpacidade: false, tamanhoMinimo: 0.15, curvaPressao: 1,
  } as OpcoesPincel,
  restaurar: { tamanho: 30, dureza: 0.7, opacidade: 1, espacamento: 0.1, suavizacao: 0.2,
    pressaoTamanho: true, pressaoOpacidade: false, tamanhoMinimo: 0.3, curvaPressao: 1 } as OpcoesPincel,
  /** de onde o pincel Restaurar pega os pixels */
  restaurarDe: 'fonte' as 'fonte' | 'referencia',
  /** escala da interface (1 = normal); afeta letras, ícones e pontos da caneta */
  escalaUI: 1.15,
  borracha: { tamanho: 24, dureza: 0.9, opacidade: 1, espacamento: 0.1, suavizacao: 0.2,
    pressaoTamanho: true, pressaoOpacidade: false, tamanhoMinimo: 0.2, curvaPressao: 1 } as OpcoesPincel,
  lapisTamanho: 2,
  balde: { tolerancia: 24, amostrarTudo: false, preencherSelecao: false },
  varinha: { tolerancia: 24, amostrarTudo: false },
  contagotas: { amostrarTudo: true },
  margemPeca: 4,
};

// ---------- eventos ----------
const ouvintes = new Map<Evento, Set<() => void>>();
export function ouvir(ev: Evento, fn: () => void): void {
  if (!ouvintes.has(ev)) ouvintes.set(ev, new Set());
  ouvintes.get(ev)!.add(fn);
}
export function avisar(...evs: Evento[]): void {
  for (const ev of evs) ouvintes.get(ev)?.forEach(fn => fn());
  if (evs.some(e => e !== 'ferramenta' && e !== 'cores' && e !== 'selecao')) estado.sujo = true;
}

// ---------- atalhos de acesso ----------
export function poseAtiva(): Pose {
  return estado.projeto.poses.find(p => p.id === estado.poseId) ?? estado.projeto.poses[0];
}

export function camadaAtiva(): Camada | null {
  const p = poseAtiva();
  return p.camadas.find(c => c.id === estado.camadaId) ?? null;
}

export function acharCamada(id: string | null, pose = poseAtiva()): Camada | null {
  if (!id) return null;
  return pose.camadas.find(c => c.id === id) ?? null;
}

export function criarCamada(nome: string, tipo: TipoCamada, pose = poseAtiva(), canvas?: HTMLCanvasElement): Camada {
  return {
    id: novoId('cam'),
    nome,
    canvas: canvas ?? criarCanvas(pose.largura, pose.altura),
    visivel: true,
    opacidade: 1,
    travarAlfa: false,
    tipo,
    paiId: null,
    pivo: null,
    comentario: '',
    rotacaoTeste: 0,
    cortes: [],
    regiao: null,
    expressao: null,
  };
}

/** Insere a camada logo acima da ativa (ou no topo) e a torna ativa. */
export function inserirCamada(c: Camada, pose = poseAtiva(), indice?: number): void {
  let i = indice;
  if (i === undefined) {
    const atual = pose.camadas.findIndex(x => x.id === estado.camadaId);
    i = atual >= 0 ? atual + 1 : pose.camadas.length;
  }
  pose.camadas.splice(i, 0, c);
  estado.camadaId = c.id;
}

export function trocarPose(id: string): void {
  estado.poseId = id;
  const p = poseAtiva();
  estado.selecao.redimensionar(p.largura, p.altura);
  estado.camadaId = p.camadas.length ? p.camadas[p.camadas.length - 1].id : null;
  estado.caminhoId = null;
  avisar('pose', 'estrutura', 'documento', 'caminhos', 'selecao');
}

/** Gera um nome de camada que ainda não existe na pose ("perna", "perna 2"...). */
export function nomeUnico(base: string, pose = poseAtiva()): string {
  const usados = new Set(pose.camadas.map(c => c.nome));
  if (!usados.has(base)) return base;
  let n = 2;
  while (usados.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Filhos diretos de uma camada (hierarquia, não ordem de desenho). */
export function filhos(id: string, pose = poseAtiva()): Camada[] {
  return pose.camadas.filter(c => c.paiId === id);
}

/** true se `possivelAncestral` está acima de `id` na hierarquia (evita ciclos ao escolher pai). */
export function ehAncestral(possivelAncestral: string, id: string, pose = poseAtiva()): boolean {
  let atual = acharCamada(id, pose);
  const vistos = new Set<string>();
  while (atual && atual.paiId && !vistos.has(atual.id)) {
    vistos.add(atual.id);
    if (atual.paiId === possivelAncestral) return true;
    atual = acharCamada(atual.paiId, pose);
  }
  return false;
}
