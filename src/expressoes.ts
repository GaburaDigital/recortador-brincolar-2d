// Olhos e boca (Fase 3): uma camada vira "slot" de expressão com 5 versões desenhadas.
// O `canvas` da camada aponta para a versão ativa, então todas as ferramentas de desenho editam a versão escolhida.

import type { Camada, Pose, SlotExpressao } from './tipos';
import { VERSOES_OLHO, VERSOES_BOCA } from './tipos';
import { estado, poseAtiva, avisar } from './estado';
import { registrar } from './historico';
import { clonarCanvas, ctx2d, criarCanvas, limitesAlfa } from './util';
import { pixelsEfetivos } from './efetivo';

export const NOME_SLOT: Record<SlotExpressao, string> = { olho_esq: 'olho esq', olho_dir: 'olho dir', boca: 'boca' };
export const TITULO_SLOT: Record<SlotExpressao, string> = { olho_esq: 'Olho esquerdo', olho_dir: 'Olho direito', boca: 'Boca' };

export function versoesDoSlot(slot: SlotExpressao): readonly string[] {
  return slot === 'boca' ? VERSOES_BOCA : VERSOES_OLHO;
}

/** Poses de costas não têm olhos nem boca. */
export function poseAceitaExpressao(pose: Pose = poseAtiva()): boolean {
  return !pose.id.startsWith('costa');
}

export function camadaDoSlot(slot: SlotExpressao, pose: Pose = poseAtiva()): Camada | null {
  return pose.camadas.find(c => c.expressao?.slot === slot) ?? null;
}

/** Transforma uma camada existente em olho/boca. Todas as versões começam como cópia da atual (você redesenha por cima). */
export function marcarComoExpressao(c: Camada, slot: SlotExpressao): void {
  const pose = poseAtiva();
  const antiga = camadaDoSlot(slot, pose);
  registrar(`Marcar ${NOME_SLOT[slot]}`);
  if (antiga && antiga !== c) desmarcarSemHistorico(antiga);
  // a versão "normal" guarda os pixels já com os cortes aplicados (é o que aparece na tela)
  const normal = clonarCanvas(pixelsEfetivos(c, pose));
  const versoes: Record<string, HTMLCanvasElement> = {};
  for (const v of versoesDoSlot(slot)) versoes[v] = v === 'normal' ? normal : clonarCanvas(normal);
  c.expressao = { slot, versoes, ativa: 'normal' };
  c.canvas = versoes.normal;
  c.cortes = [];
  if (!c.pivo) {
    const lim = limitesAlfa(normal);
    if (lim) c.pivo = { x: Math.round(lim.x + lim.l / 2), y: Math.round(lim.y + lim.a / 2) };
  }
  avisar('estrutura', 'documento');
}

function desmarcarSemHistorico(c: Camada): void {
  if (!c.expressao) return;
  c.canvas = c.expressao.versoes.normal ?? c.canvas;
  c.expressao = null;
}

export function desmarcarExpressao(c: Camada): void {
  if (!c.expressao) return;
  registrar('Desmarcar expressão');
  desmarcarSemHistorico(c);
  avisar('estrutura', 'documento');
}

/** Mostra (e deixa editável) uma versão. Com olhos sincronizados, o outro olho acompanha. */
export function ativarVersao(c: Camada, versao: string, sincronizar = estado.sincronizarOlhos): void {
  if (!c.expressao || !c.expressao.versoes[versao]) return;
  c.expressao.ativa = versao;
  c.canvas = c.expressao.versoes[versao];
  if (sincronizar && c.expressao.slot !== 'boca') {
    const outro = camadaDoSlot(c.expressao.slot === 'olho_esq' ? 'olho_dir' : 'olho_esq');
    if (outro?.expressao?.versoes[versao]) { outro.expressao.ativa = versao; outro.canvas = outro.expressao.versoes[versao]; }
  }
  avisar('estrutura', 'documento');
}

/** Só troca o desenho mostrado (usado nos testes de fala/piscada; não marca nada como alterado). */
export function mostrarVersaoTemporaria(c: Camada, versao: string): void {
  if (!c.expressao?.versoes[versao]) return;
  c.canvas = c.expressao.versoes[versao];
}

export function restaurarVersaoAtiva(c: Camada): void {
  if (c.expressao) c.canvas = c.expressao.versoes[c.expressao.ativa];
}

export function copiarDaNormal(c: Camada, versao: string): void {
  if (!c.expressao || versao === 'normal') return;
  ativarVersao(c, versao, false);
  registrar(`Copiar normal → ${versao}`, [c.id]);
  const x = ctx2d(c.expressao.versoes[versao]);
  x.clearRect(0, 0, c.canvas.width, c.canvas.height);
  x.drawImage(c.expressao.versoes.normal, 0, 0);
  avisar('documento');
}

export function limparVersao(c: Camada, versao: string): void {
  if (!c.expressao) return;
  ativarVersao(c, versao, false);
  registrar(`Limpar ${versao}`, [c.id]);
  ctx2d(c.expressao.versoes[versao]).clearRect(0, 0, c.canvas.width, c.canvas.height);
  avisar('documento');
}

/** Coloca um desenho pronto (PNG transparente) na versão, do tamanho e no lugar do desenho normal. */
export function importarNaVersao(c: Camada, versao: string, img: HTMLCanvasElement): void {
  if (!c.expressao) return;
  ativarVersao(c, versao, false);
  registrar(`Importar desenho em ${versao}`, [c.id]);
  const alvo = limitesAlfa(c.expressao.versoes.normal) ?? { x: c.canvas.width / 2 - 50, y: c.canvas.height / 2 - 50, l: 100, a: 100 };
  const k = Math.min(alvo.l / img.width, alvo.a / img.height) * 1.1;
  const l = img.width * k, a = img.height * k;
  const x = ctx2d(c.canvas);
  x.clearRect(0, 0, c.canvas.width, c.canvas.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, alvo.x + alvo.l / 2 - l / 2, alvo.y + alvo.a / 2 - a / 2, l, a);
  avisar('documento');
}

/** Uma versão "foi desenhada" se é diferente da normal (só para mostrar um aviso no painel). */
export function versaoDiferenteDaNormal(c: Camada, versao: string): boolean {
  if (!c.expressao || versao === 'normal') return true;
  const a = c.expressao.versoes.normal, b = c.expressao.versoes[versao];
  const lim = limitesAlfa(a) ?? limitesAlfa(b);
  if (!lim) return false;
  const da = ctx2d(a).getImageData(lim.x, lim.y, lim.l, lim.a).data;
  const db = ctx2d(b).getImageData(lim.x, lim.y, lim.l, lim.a).data;
  for (let i = 0; i < da.length; i += 16) if (Math.abs(da[i + 3] - db[i + 3]) > 8 || Math.abs(da[i] - db[i]) > 8) return true;
  // fora da caixa da normal também pode ter desenho
  const lb = limitesAlfa(b);
  return !!lb && (lb.x < lim.x || lb.y < lim.y || lb.x + lb.l > lim.x + lim.l || lb.y + lb.a > lim.y + lim.a);
}

/** Miniatura de uma versão (recortada no desenho). */
export function miniaturaVersao(c: Camada, versao: string, tamanho = 56): HTMLCanvasElement {
  const m = criarCanvas(tamanho, tamanho);
  const fonte = c.expressao?.versoes[versao];
  if (!fonte) return m;
  const lim = limitesAlfa(c.expressao!.versoes.normal) ?? limitesAlfa(fonte);
  if (!lim) return m;
  const pad = Math.max(lim.l, lim.a) * 0.15;
  const lado = Math.max(lim.l, lim.a) + pad * 2;
  const cx = lim.x + lim.l / 2, cy = lim.y + lim.a / 2;
  ctx2d(m).drawImage(fonte, cx - lado / 2, cy - lado / 2, lado, lado, 0, 0, tamanho, tamanho);
  return m;
}
