// Assistente "✂ Nova peça": guia em passos, numa faixa em cima da tela (sem janela por cima do desenho).
//  1. contornar a parte com a caneta Bézier  2. nome/pai/corte  3. pivô (opcional)
// O corte é NÃO destrutivo: pode ser ligado/desligado depois no painel da peça.

import { estado, poseAtiva, ouvir, avisar, acharCamada } from '../estado';
import { registrar } from '../historico';
import { ctx, escolherFerramenta } from '../contexto';
import { el, controleDeslizante } from './dialogos';
import { criarPeca, baseSugerida, type OpcoesNovaPeca } from '../pecas';
import { listaDeNomes } from './comandos';
import { mostrarAviso } from './avisos';
import type { SlotExpressao } from '../tipos';
import { marcarComoExpressao, NOME_SLOT } from '../expressoes';

type Passo = 'inativo' | 'contorno' | 'detalhes' | 'pivo' | 'pronto';

let passo: Passo = 'inativo';
let faixa: HTMLElement;
let caminhoDoAssistente: string | null = null; // caminho criado pelo assistente (apagado se cancelar)
let usarSelecao = false;
let ultimaPeca: string | null = null;
/** quando o assistente foi aberto para olho/boca */
let especial: SlotExpressao | null = null;
const lembrar = { margem: 4, remendo: 'nenhum' as OpcoesNovaPeca['remendo'], origem: 'fonte' as OpcoesNovaPeca['origem'] };

export function montarAssistente(area: HTMLElement): void {
  faixa = el('div', { class: 'assistente' });
  faixa.style.display = 'none';
  area.append(faixa);
  ouvir('caminhos', () => {
    if (passo !== 'contorno') return;
    const c = poseAtiva().caminhos.find(k => k.id === estado.caminhoId);
    if (c && c.fechado && c.nos.length >= 3) { caminhoDoAssistente = caminhoDoAssistente ?? c.id; irPara('detalhes'); }
  });
  ouvir('pose', () => { if (passo !== 'inativo') cancelar(false); });
  ouvir('rig', () => {
    if (passo !== 'pivo') return;
    const p = acharCamada(ultimaPeca);
    if (p?.pivo) irPara('pronto');
  });
}

/** Começa uma peça nova do zero (contornar). */
export function iniciarNovaPeca(slot?: SlotExpressao): void {
  if (!poseAtiva().camadas.length) { mostrarAviso('Importe a pose primeiro.', 'erro'); return; }
  especial = slot ?? null;
  if (estado.modoRig) { estado.modoRig = false; avisar('rig'); }
  usarSelecao = false;
  caminhoDoAssistente = null;
  escolherFerramenta('bezier');
  ctx.ferramentas.bezier.novoCaminho();
  irPara('contorno');
}

/** Usa o caminho ativo (ou a seleção) e vai direto para os detalhes. */
export function pecaDaRegiaoAtual(): void {
  const pose = poseAtiva();
  const c = pose.caminhos.find(k => k.id === estado.caminhoId);
  if (c && c.nos.length >= 3) {
    if (!c.fechado) { registrar('Fechar caminho'); c.fechado = true; avisar('caminhos'); }
    usarSelecao = false;
    caminhoDoAssistente = null;
    especial = null;
    irPara('detalhes');
  } else if (!estado.selecao.vazia()) {
    usarSelecao = true;
    irPara('detalhes');
  } else {
    iniciarNovaPeca();
  }
}

function cancelar(avisarUsuario = true): void {
  if (caminhoDoAssistente && (passo === 'contorno' || passo === 'detalhes')) {
    const pose = poseAtiva();
    const usado = pose.camadas.some(c => c.regiao?.caminhoId === caminhoDoAssistente || c.cortes.includes(caminhoDoAssistente!));
    if (!usado) {
      registrar('Cancelar contorno');
      pose.caminhos = pose.caminhos.filter(k => k.id !== caminhoDoAssistente);
      if (estado.caminhoId === caminhoDoAssistente) estado.caminhoId = null;
      avisar('caminhos');
    }
  } else if (passo === 'contorno') {
    // contorno ainda aberto: termina e descarta se ficou pequeno
    ctx.ferramentas.bezier.terminar();
  }
  caminhoDoAssistente = null;
  irPara('inativo');
  if (avisarUsuario) mostrarAviso('Nova peça cancelada.');
}

function irPara(p: Passo): void {
  passo = p;
  faixa.innerHTML = '';
  faixa.style.display = p === 'inativo' ? 'none' : '';
  if (p === 'contorno') faixa.append(...conteudoContorno());
  if (p === 'detalhes') faixa.append(...conteudoDetalhes());
  if (p === 'pivo') faixa.append(...conteudoPivo());
  if (p === 'pronto') faixa.append(...conteudoPronto());
  ctx.visao.pedirDesenho();
}

function titulo(n: string, texto: string): HTMLElement {
  return el('div', { class: 'assistente-titulo' }, el('span', { class: 'assistente-passo' }, n), texto);
}

function conteudoContorno(): HTMLElement[] {
  return [
    titulo('1/2', especial ? `Contorne o ${NOME_SLOT[especial].replace('esq', 'esquerdo').replace('dir', 'direito')}${especial === 'boca' ? '' : ' (de quem olha)'}` : 'Contorne a peça'),
    el('div', { class: 'assistente-texto' },
      'Clique em volta da parte do desenho. ', el('b', {}, 'Clique e arraste'), ' faz curva. ',
      el('b', {}, 'Clique no primeiro ponto'), ' para fechar. Pode ajustar os pontos depois.'),
    el('div', { class: 'assistente-botoes' },
      !estado.selecao.vazia() ? el('button', { onclick: () => { usarSelecao = true; ctx.ferramentas.bezier.terminar(); irPara('detalhes'); } }, 'Usar a seleção atual') : null,
      el('button', { onclick: () => cancelar() }, 'Cancelar')),
  ];
}

function conteudoDetalhes(): HTMLElement[] {
  const pose = poseAtiva();
  listaDeNomes();
  const caminho = usarSelecao ? null : pose.caminhos.find(k => k.id === estado.caminhoId) ?? null;
  const base = baseSugerida(pose);
  const nomeInicial = especial ? NOME_SLOT[especial] : caminho && !/^Região \d+$/.test(caminho.nome) ? caminho.nome : '';
  const inpNome = el('input', { type: 'text', list: 'nomes-sugeridos', value: nomeInicial, placeholder: 'ex.: braço dir, capa, antena esq…', class: 'assistente-nome' }) as HTMLInputElement;

  const selPai = el('select', {}, el('option', { value: '' }, '(nenhum)'), ...[...pose.camadas].reverse().map(c => el('option', { value: c.id }, c.nome))) as HTMLSelectElement;
  selPai.value = base?.id ?? '';
  const selCorte = el('select', {}, el('option', { value: '' }, 'Não cortar (só copiar)'),
    ...[...pose.camadas].reverse().filter(c => c.visivel).map(c => el('option', { value: c.id }, `Cortar de "${c.nome}"`))) as HTMLSelectElement;
  selCorte.value = base?.id ?? '';
  const selOrigem = el('select', {},
    el('option', { value: 'fonte' }, 'Original da pose (recomendado)'),
    el('option', { value: 'ativa' }, `Camada ativa (${acharCamada(estado.camadaId)?.nome ?? '—'})`),
    el('option', { value: 'visiveis' }, 'Tudo que está visível')) as HTMLSelectElement;
  selOrigem.value = pose.fonte ? lembrar.origem : 'visiveis';
  if (!pose.fonte) (selOrigem.options[0] as HTMLOptionElement).disabled = true;
  const selRemendo = el('select', {},
    el('option', { value: 'nenhum' }, 'Deixar o buraco (padrão)'),
    el('option', { value: 'vazio' }, 'Criar camada de remendo para eu pintar'),
    el('option', { value: 'rascunho' }, 'Remendo automático (rascunho)')) as HTMLSelectElement;
  // olho/boca: o remendo automático tapa o buraco com a pele (para piscar e trocar a boca sem aparecer o original)
  selRemendo.value = especial ? 'rascunho' : lembrar.remendo;
  let margem = lembrar.margem;

  const criar = () => {
    const nome = inpNome.value.trim();
    if (!nome) { inpNome.focus(); mostrarAviso('Dê um nome para a peça.', 'erro'); return; }
    const remendo = selRemendo.value as OpcoesNovaPeca['remendo'];
    lembrar.margem = margem; lembrar.origem = selOrigem.value as OpcoesNovaPeca['origem'];
    if (!especial) lembrar.remendo = remendo;
    const nova = criarPeca({
      nome, origem: lembrar.origem, cortarDe: selCorte.value ? [selCorte.value] : [], margem,
      remendo: selCorte.value ? remendo : 'nenhum', paiId: selPai.value || null, caminhoId: caminho?.id ?? null,
    });
    if (!nova) { mostrarAviso('Não consegui criar a peça: a região está vazia?', 'erro'); return; }
    if (caminho) { caminho.nome = nova.nome; avisar('caminhos'); }
    if (usarSelecao && selCorte.value) mostrarAviso('Atenção: peça feita pela seleção corta de verdade (não dá para religar). Prefira a caneta.', 'info');
    ultimaPeca = nova.id;
    caminhoDoAssistente = null;
    if (especial) {
      marcarComoExpressao(nova, especial);
      (window as unknown as { abrirAba?: (n: string) => void }).abrirAba?.('rosto');
      especial = null;
    }
    if (estado.camadaId !== nova.id && lembrar.remendo !== 'vazio') estado.camadaId = nova.id;
    avisar('estrutura');
    irPara('pronto');
  };
  inpNome.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); criar(); } e.stopPropagation(); });
  setTimeout(() => inpNome.focus(), 30);

  return [
    titulo('2/2', usarSelecao ? 'Peça a partir da seleção' : 'Dê um nome e confirme'),
    el('div', { class: 'assistente-grade' },
      el('label', {}, 'Nome', inpNome),
      el('label', {}, 'Pai (quem carrega)', selPai),
      el('label', {}, 'Corte no corpo', selCorte),
      el('label', {}, 'Buraco', selRemendo),
      el('label', {}, 'Pixels de', selOrigem),
      el('div', { class: 'assistente-margem' }, controleDeslizante('Sobreposição', 0, 30, 1, margem, v => (margem = v), 'px')),
    ),
    el('div', { class: 'assistente-texto' }, usarSelecao ? '' : 'Ainda dá para ajustar o contorno arrastando os pontos. O corte pode ser desligado depois no painel "Peça".'),
    el('div', { class: 'assistente-botoes' },
      el('button', { class: 'principal grande', onclick: criar }, '✔ Criar peça'),
      el('button', { onclick: () => cancelar() }, 'Cancelar')),
  ];
}

function conteudoPivo(): HTMLElement[] {
  const p = acharCamada(ultimaPeca);
  return [
    titulo('★', `Pivô de "${p?.nome ?? 'peça'}"`),
    el('div', { class: 'assistente-texto' }, 'Clique no ponto onde a peça gira (ex.: ombro, pescoço, quadril).'),
    el('div', { class: 'assistente-botoes' }, el('button', { onclick: () => irPara('pronto') }, 'Pular')),
  ];
}

function conteudoPronto(): HTMLElement[] {
  const p = acharCamada(ultimaPeca);
  return [
    titulo('✔', `Peça "${p?.nome ?? ''}" criada`),
    el('div', { class: 'assistente-botoes' },
      p && !p.pivo ? el('button', { onclick: () => { if (p) estado.camadaId = p.id; avisar('estrutura'); escolherFerramenta('pivo'); irPara('pivo'); } }, '⊕ Marcar pivô') : null,
      el('button', { class: 'principal grande', onclick: () => iniciarNovaPeca() }, '✂ Próxima peça'),
      el('button', { onclick: () => irPara('inativo') }, 'Concluir')),
  ];
}
