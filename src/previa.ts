// Testes ao vivo do rosto: piscada (achatando ou "pálpebra" recortando) e fala (boca trocando com o volume).
// Nada aqui é salvo no desenho: só muda o que aparece na tela enquanto o teste roda.

import { estado, poseAtiva } from './estado';
import { camadaDoSlot, mostrarVersaoTemporaria, restaurarVersaoAtiva } from './expressoes';
import { pixelsEfetivos } from './efetivo';
import { limitesAlfa } from './util';
import { ctx } from './contexto';
import type { Camada } from './tipos';

function caixa(c: Camada) {
  return limitesAlfa(pixelsEfetivos(c, poseAtiva()));
}

// ---------- piscada ----------
let piscando = false;
let autoPiscar = 0;

/** Uma piscada. `quais`: os dois olhos ou só um (piscadela). */
export function piscar(quais: 'ambos' | 'olho_esq' | 'olho_dir' = 'ambos'): void {
  if (piscando) return;
  const olhos = (['olho_esq', 'olho_dir'] as const)
    .filter(s => quais === 'ambos' || s === quais)
    .map(s => camadaDoSlot(s)).filter((c): c is Camada => !!c);
  if (!olhos.length) return;
  const cfg = estado.projeto.configPiscada;
  const caixas = new Map(olhos.map(o => [o.id, caixa(o)]));
  const t0 = performance.now();
  piscando = true;
  const passo = () => {
    const t = (performance.now() - t0) / cfg.duracaoMs;
    // fecha rápido (35%), segura (15%), abre mais devagar (50%)
    const f = t < 0.35 ? t / 0.35 : t < 0.5 ? 1 : t < 1 ? 1 - (t - 0.5) / 0.5 : 0;
    const fechado = 1 - Math.pow(1 - f, 2);
    for (const o of olhos) {
      const b = caixas.get(o.id);
      if (!b) continue;
      if (cfg.modo === 'achatar') estado.previa.set(o.id, { sy: 1 - 0.92 * fechado, cy: b.y + b.a * 0.6 });
      else estado.previa.set(o.id, { recorte: fechado, y0: b.y, y1: b.y + b.a });
    }
    ctx.visao.pedirDesenho();
    if (t < 1) requestAnimationFrame(passo);
    else { for (const o of olhos) estado.previa.delete(o.id); piscando = false; ctx.visao.pedirDesenho(); }
  };
  requestAnimationFrame(passo);
}

export function piscadaAutomaticaLigada(): boolean { return autoPiscar !== 0; }

export function alternarPiscadaAutomatica(): void {
  if (autoPiscar) { clearTimeout(autoPiscar); autoPiscar = 0; return; }
  const agendar = () => {
    const cfg = estado.projeto.configPiscada;
    const espera = (cfg.intervaloMin + Math.random() * Math.max(0, cfg.intervaloMax - cfg.intervaloMin)) * 1000;
    autoPiscar = window.setTimeout(() => { piscar(); if (autoPiscar) agendar(); }, espera);
  };
  piscar();
  agendar();
}

// ---------- fala ----------
export interface FonteFala { audio?: AudioBuffer; curva?: { fps: number; valores: number[] } }

let falando: { parar: () => void } | null = null;
export let aoVolume: ((v: number, versao: string) => void) | null = null;
export function definirMedidor(fn: ((v: number, versao: string) => void) | null): void { aoVolume = fn; }
export function falaRodando(): boolean { return !!falando; }

/** Envelope de fala de mentira: sílabas de 150–230 ms com pausas, para testar sem áudio. */
function volumeSimulado(t: number): number {
  const frase = t % 3.2;
  if (frase > 2.4) return 0; // pausa entre frases
  const silaba = Math.floor(frase / 0.19);
  const fase = (frase % 0.19) / 0.19;
  const amp = 0.22 + 0.3 * Math.abs(Math.sin(silaba * 12.9898) * 43758.5453 % 1) + (silaba % 7 === 6 ? 0.25 : 0);
  return amp * Math.sin(Math.PI * fase);
}

export async function iniciarFala(fonte: FonteFala): Promise<void> {
  pararFala();
  const boca = camadaDoSlot('boca');
  if (!boca?.expressao) return;
  const b = limitesAlfa(boca.expressao.versoes.normal);
  if (!b) return;
  let ac: AudioContext | null = null;
  let analisador: AnalyserNode | null = null;
  let origem: AudioBufferSourceNode | null = null;
  const dados = new Float32Array(1024);
  if (fonte.audio) {
    ac = new AudioContext();
    origem = ac.createBufferSource();
    origem.buffer = fonte.audio;
    analisador = ac.createAnalyser();
    analisador.fftSize = 1024;
    origem.connect(analisador);
    analisador.connect(ac.destination);
    origem.start();
  }
  const t0 = performance.now();
  let ultimaTroca = 0;
  let alterna = false;
  let suave = 0;
  let quadro = 0;
  let ativo = true;
  const passo = () => {
    if (!ativo) return;
    const cfg = estado.projeto.configFala;
    const t = (performance.now() - t0) / 1000;
    let bruto: number;
    if (fonte.curva) {
      const i = Math.floor(t * fonte.curva.fps);
      if (i >= fonte.curva.valores.length) { pararFala(); return; }
      bruto = fonte.curva.valores[i];
    } else if (analisador) {
      analisador.getFloatTimeDomainData(dados);
      let soma = 0;
      for (let k = 0; k < dados.length; k++) soma += dados[k] * dados[k];
      bruto = Math.sqrt(soma / dados.length) * 5;
      if (fonte.audio && t > fonte.audio.duration + 0.1) { pararFala(); return; }
    } else bruto = volumeSimulado(t);
    const v = Math.min(1, bruto * cfg.sensibilidade);
    suave += (v - suave) * 0.5;
    let versao: string;
    if (suave < cfg.silencio) versao = 'fechada';
    else if (cfg.usarGrito && suave > cfg.limiarGrito) versao = 'grito';
    else {
      // troca falando1/falando2 no ritmo das sílabas
      if (performance.now() - ultimaTroca > cfg.trocaMs) { alterna = !alterna; ultimaTroca = performance.now(); }
      versao = alterna ? 'falando2' : 'falando1';
    }
    mostrarVersaoTemporaria(boca, versao);
    // achatamento leve: volume baixo = boca um pouco mais achatada (a partir do lábio de cima)
    const sy = versao === 'fechada' ? 1 : 1 - cfg.achatamento * (1 - suave);
    estado.previa.set(boca.id, { sy, cy: b.y });
    if (++quadro % 2 === 0) aoVolume?.(suave, versao);
    ctx.visao.pedirDesenho();
    requestAnimationFrame(passo);
  };
  falando = {
    parar: () => {
      ativo = false;
      try { origem?.stop(); } catch { /* já parou */ }
      void ac?.close();
      estado.previa.delete(boca.id);
      restaurarVersaoAtiva(boca);
      aoVolume?.(0, '');
      ctx.visao.pedirDesenho();
    },
  };
  requestAnimationFrame(passo);
}

export function pararFala(): void {
  const f = falando;
  falando = null;
  f?.parar();
}

/** Lê o .curva.json do Estúdio de Dublagem: { quadros_por_segundo, valores[0..1] } (aceita também uma lista simples). */
export function lerCurva(texto: string): { fps: number; valores: number[] } {
  const j = JSON.parse(texto);
  if (Array.isArray(j)) return { fps: 30, valores: j.map(Number) };
  const valores = j.valores ?? j.values;
  if (!Array.isArray(valores)) throw new Error('Curva sem "valores"');
  return { fps: Number(j.quadros_por_segundo ?? j.fps ?? 30), valores: valores.map(Number) };
}
