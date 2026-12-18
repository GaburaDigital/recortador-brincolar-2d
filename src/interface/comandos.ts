// Comandos da ferramenta (usados pelos menus, botões e atalhos). Cada um registra o desfazer quando muda algo.

import { estado, poseAtiva, camadaAtiva, criarCamada, inserirCamada, avisar, trocarPose, nomeUnico, novoProjeto, acharCamada, ehAncestral } from '../estado';
import { registrar, limparHistorico } from '../historico';
import { ctx, escolherFerramenta } from '../contexto';
import { abrirDialogo, el, escolherArquivos, perguntarTexto, confirmar, controleDeslizante, caixaMarcar } from './dialogos';
import { dialogoImportar, adivinharPose } from './importar';
import { mostrarAviso } from './avisos';
import { abrirBrincolar, gerarBrincolar, gerarZipExportacao, lerAutoSalvo, apagarAutoSalvo } from '../arquivo';
import { pixelsEfetivos, copiaEfetiva, colideComCortes } from '../efetivo';
import type { Camada } from '../tipos';
import { baixarBlob, blobParaCanvas, clonarCanvas, criarCanvas, ctx2d, expandirMascara, limitesAlfa, paraIdAscii } from '../util';
import { duplicarMembro, membroCompleto, type OpcoesDuplicarTras, espelharPose, importarDesenho, taparBuraco, duplicarCamada, espelharCamada, trazerDoOriginal, camadaDoOriginal } from '../pecas';
import { pecaDaRegiaoAtual } from './assistentePeca';
import { gerarPacoteAnimacao, type OpcoesExportacao } from '../exportarAnimacao';
import { abrirAnimacoes, garantirAnimacoesPadrao } from './animacoes';
import { zerarRig } from '../rig';

export const NOMES_SUGERIDOS = [
  'cabeça', 'pescoço', 'tronco', 'quadril', 'cabelo frente', 'cabelo trás', 'franja', 'orelha esq', 'orelha dir',
  'braço esq', 'braço dir', 'antebraço esq', 'antebraço dir', 'mão esq', 'mão dir',
  'coxa esq', 'coxa dir', 'perna esq', 'perna dir', 'canela esq', 'canela dir', 'pé esq', 'pé dir',
  'asa esq', 'asa dir', 'cauda', 'antena esq', 'antena dir', 'capa', 'chifre esq', 'chifre dir', 'folhas', 'balões', 'barbante',
  'olho esq', 'olho dir', 'sobrancelha esq', 'sobrancelha dir', 'boca', 'nariz', 'bochechas', 'óculos', 'acessório',
];

export function listaDeNomes(): HTMLDataListElement {
  let dl = document.getElementById('nomes-sugeridos') as HTMLDataListElement | null;
  if (!dl) {
    dl = el('datalist', { id: 'nomes-sugeridos' }, ...NOMES_SUGERIDOS.map(n => el('option', { value: n })));
    document.body.append(dl);
  }
  return dl;
}

function exigirCamada(): ReturnType<typeof camadaAtiva> {
  const c = camadaAtiva();
  if (!c) mostrarAviso('Escolha uma camada primeiro.', 'erro');
  return c;
}

// ---------- arquivo ----------
export async function novoPersonagem(): Promise<void> {
  if (estado.sujo && !(await confirmar('Novo personagem', 'Há alterações não salvas. Começar um personagem novo mesmo assim?', 'Começar novo'))) return;
  const nome = await perguntarTexto('Novo personagem', 'Nome do personagem', 'Personagem');
  if (nome === null) return;
  estado.projeto = novoProjeto(nome || 'Personagem');
  limparHistorico();
  trocarPose('frente');
  estado.sujo = false;
  avisar('projeto');
  ctx.visao.ajustarNaTela();
}

async function arquivoParaCanvas(f: File): Promise<HTMLCanvasElement> {
  return blobParaCanvas(f);
}

/** Importa uma ou várias imagens (ex.: as 3 poses do personagem), com a comparação de fundo para cada uma. */
export async function importarPoses(poseFixa?: string): Promise<void> {
  const arquivos = await escolherArquivos('image/png,image/jpeg,image/webp', !poseFixa);
  for (const f of arquivos) {
    let fonte: HTMLCanvasElement;
    try { fonte = await arquivoParaCanvas(f); } catch { mostrarAviso(`Não consegui abrir ${f.name}`, 'erro'); continue; }
    const r = await dialogoImportar(fonte, `Importar: ${f.name}`, 'pose', poseFixa ?? adivinharPose(f.name));
    if (!r) continue;
    trocarPose(r.poseId);
    const pose = poseAtiva();
    registrar('Importar imagem na pose');
    if (r.substituir) { pose.camadas = []; pose.caminhos = []; }
    // o original da pose fica guardado para sempre (peças e o pincel Restaurar pegam daqui)
    if (r.substituir || !pose.fonte) pose.fonte = clonarCanvas(r.canvas);
    if (r.manterOriginal) {
      const ref = criarCamada('original (referência)', 'base', pose, r.original);
      ref.visivel = false;
      ref.comentario = 'Imagem original, só para consulta.';
      inserirCamada(ref, pose, 0);
    }
    const base = criarCamada(nomeUnico('base', pose), 'base', pose, r.canvas);
    inserirCamada(base, pose, pose.camadas.length);
    if (estado.projeto.nome === 'Personagem') {
      const nome = f.name.replace(/\.[a-z]+$/i, '').split('_')[0].trim();
      if (nome) estado.projeto.nome = nome.charAt(0).toUpperCase() + nome.slice(1).toLowerCase();
    }
    avisar('estrutura', 'documento', 'pose', 'projeto');
    ctx.visao.ajustarNaTela();
    mostrarAviso(`${f.name} importada em "${pose.nome}".`, 'ok');
  }
}

export async function removerFundoDaCamada(): Promise<void> {
  const c = exigirCamada();
  if (!c) return;
  const r = await dialogoImportar(clonarCanvas(c.canvas), `Remover fundo: ${c.nome}`, 'camada');
  if (!r) return;
  registrar('Remover fundo', [c.id]);
  const x = ctx2d(c.canvas);
  x.clearRect(0, 0, c.canvas.width, c.canvas.height);
  x.drawImage(r.canvas, 0, 0);
  avisar('documento');
}

export async function importarDesenhoPronto(): Promise<void> {
  const [f] = await escolherArquivos('image/png,image/webp,image/jpeg');
  if (!f) return;
  const img = await arquivoParaCanvas(f);
  importarDesenho(img, f.name.replace(/\.[a-z]+$/i, ''));
  escolherFerramenta('transformar');
  ctx.ferramentas.transformar.preparar();
  mostrarAviso('Ajuste tamanho e posição; Enter aplica, Esc cancela.');
}

export async function abrirProjeto(): Promise<void> {
  const [f] = await escolherArquivos('.brincolar,.zip');
  if (!f) return;
  try {
    estado.projeto = await abrirBrincolar(f);
    limparHistorico();
    trocarPose(estado.projeto.poses[0].id);
    estado.sujo = false;
    avisar('projeto');
    ctx.visao.ajustarNaTela();
    mostrarAviso(`Projeto "${estado.projeto.nome}" aberto.`, 'ok');
  } catch (e) {
    mostrarAviso('Não consegui abrir: ' + (e as Error).message, 'erro');
  }
}

export async function salvarProjeto(): Promise<void> {
  mostrarAviso('Salvando…');
  const b = await gerarBrincolar();
  baixarBlob(b, `${paraIdAscii(estado.projeto.nome)}.brincolar`);
  estado.sujo = false;
  mostrarAviso('Arquivo .brincolar gerado.', 'ok');
}

export async function exportarZip(): Promise<void> {
  mostrarAviso('Gerando ZIP…');
  const b = await gerarZipExportacao();
  baixarBlob(b, `${paraIdAscii(estado.projeto.nome)}_recortes.zip`);
  mostrarAviso('ZIP exportado.', 'ok');
}

export async function recuperarAutoSalvo(perguntar = true): Promise<void> {
  const a = await lerAutoSalvo();
  if (!a) { if (perguntar) mostrarAviso('Não há salvamento automático.'); return; }
  const data = new Date(a.data).toLocaleString('pt-BR');
  const r = await abrirDialogo('Salvamento automático', el('p', {}, `Encontrei um trabalho de "${a.nome}" salvo automaticamente em ${data}. Quer recuperar?`), [
    { rotulo: 'Descartar', valor: 'descartar' }, { rotulo: 'Agora não', valor: 'n' }, { rotulo: 'Recuperar', valor: 's', principal: true },
  ]);
  if (r === 'descartar') { await apagarAutoSalvo(); return; }
  if (r !== 's') return;
  estado.projeto = await abrirBrincolar(a.blob);
  limparHistorico();
  trocarPose(estado.projeto.poses[0].id);
  estado.sujo = false;
  avisar('projeto');
  ctx.visao.ajustarNaTela();
  mostrarAviso('Trabalho recuperado.', 'ok');
}

// ---------- exportar para animação ----------
export async function dialogoExportarAnimacao(): Promise<void> {
  if (!estado.projeto.poses.some(p => p.camadas.length)) { mostrarAviso('Nada para exportar ainda.', 'erro'); return; }
  garantirAnimacoesPadrao();
  const o: OpcoesExportacao = { web: true, desktop: true, escala: 1, qualidadeWeb: 0.9, incluirProjeto: true };
  const selEscala = el('select', {}, el('option', { value: '1' }, '100% (padrão)'), el('option', { value: '0.75' }, '75%'), el('option', { value: '0.5' }, '50% (bem leve)')) as HTMLSelectElement;
  selEscala.addEventListener('change', () => (o.escala = Number(selEscala.value)));
  const avisos: string[] = [];
  for (const p of estado.projeto.poses) {
    if (!p.camadas.length) continue;
    const semPivo = p.camadas.filter(c => c.visivel && c.paiId && !c.pivo).map(c => c.nome);
    if (semPivo.length) avisos.push(`${p.nome}: sem pivô — ${semPivo.join(', ')}`);
  }
  const corpo = el('div', {},
    el('p', {}, 'Gera o ZIP que você me envia para eu montar a página de prévia das animações (Three.js).'),
    caixaMarcar('Web: atlas WebP (leve, para navegador)', o.web, v => (o.web = v)),
    caixaMarcar('Desktop: atlas PNG (sem perda)', o.desktop, v => (o.desktop = v)),
    controleDeslizante('Qualidade WebP', 50, 100, 1, o.qualidadeWeb * 100, v => (o.qualidadeWeb = v / 100), '%'),
    el('label', { class: 'campo' }, 'Escala das imagens', selEscala),
    caixaMarcar('Incluir o projeto .brincolar (para eu poder ajustar peças)', o.incluirProjeto, v => (o.incluirProjeto = v)),
    el('div', { class: 'dica' }, `Animações descritas: ${estado.projeto.animacoes.map(a => a.nome).join(', ')}. Edite em Notas → 🎬 Animações.`),
    avisos.length ? el('div', { class: 'dica', style: 'color:#a33' }, 'Atenção — ' + avisos.join(' | ')) : null,
  );
  const r = await abrirDialogo('🎬 Exportar para animação', corpo, [
    { rotulo: 'Cancelar', valor: 'n' }, { rotulo: 'Editar animações…', valor: 'anim' }, { rotulo: 'Exportar ZIP', valor: 's', principal: true },
  ], 520);
  if (r === 'anim') { await abrirAnimacoes(); return dialogoExportarAnimacao(); }
  if (r !== 's') return;
  if (!o.web && !o.desktop) { mostrarAviso('Escolha Web, Desktop ou os dois.', 'erro'); return; }
  try {
    const b = await gerarPacoteAnimacao(o, t => mostrarAviso(t));
    baixarBlob(b, `${paraIdAscii(estado.projeto.nome)}_animacao.zip`);
    mostrarAviso('Pacote de animação exportado.', 'ok');
  } catch (e) {
    mostrarAviso('Falhou: ' + (e as Error).message, 'erro');
  }
}

// ---------- camadas ----------
export function novaCamada(): void {
  registrar('Nova camada');
  inserirCamada(criarCamada(nomeUnico('desenho'), 'desenho'));
  avisar('estrutura', 'documento');
}

export async function apagarCamada(): Promise<void> {
  const c = exigirCamada();
  if (!c) return;
  const pose = poseAtiva();
  registrar('Apagar camada');
  const i = pose.camadas.indexOf(c);
  pose.camadas.splice(i, 1);
  for (const f of pose.camadas) if (f.paiId === c.id) f.paiId = c.paiId; // filhos sobem para o avô
  estado.camadaId = pose.camadas[Math.min(i, pose.camadas.length - 1)]?.id ?? null;
  avisar('estrutura', 'documento');
}

export function moverCamada(direcao: 'subir' | 'descer' | 'topo' | 'fundo'): void {
  const c = exigirCamada();
  if (!c) return;
  const pose = poseAtiva();
  const i = pose.camadas.indexOf(c);
  const destino = direcao === 'subir' ? i + 1 : direcao === 'descer' ? i - 1 : direcao === 'topo' ? pose.camadas.length - 1 : 0;
  if (destino < 0 || destino >= pose.camadas.length || destino === i) return;
  registrar('Ordem da camada');
  pose.camadas.splice(i, 1);
  pose.camadas.splice(destino, 0, c);
  avisar('estrutura', 'documento');
}

export function reordenarCamada(id: string, novoIndice: number): void {
  const pose = poseAtiva();
  const c = acharCamada(id);
  if (!c) return;
  const i = pose.camadas.indexOf(c);
  if (i === novoIndice) return;
  registrar('Ordem da camada');
  pose.camadas.splice(i, 1);
  pose.camadas.splice(Math.max(0, Math.min(novoIndice, pose.camadas.length)), 0, c);
  avisar('estrutura', 'documento');
}

/**
 * Cola os pixels de `c` (como aparecem, já com os cortes) em `alvo` e tira `c` da pose.
 * Olhos e boca ficam de fora: têm uma imagem por versão, e colar só na versão atual
 * faria o desenho sumir ou aparecer no lugar errado quando a expressão troca.
 */
function juntarCamadas(c: Camada, alvo: Camada, descricao: string): void {
  const pose = poseAtiva();
  registrar(descricao, [alvo.id]);
  const pix = pixelsEfetivos(c, pose);
  // se o alvo tem um corte onde o desenho vai ser colado, o corte apagaria a colagem:
  // "assa" os cortes do alvo antes (o original da pose continua guardado para o pincel Restaurar)
  if (colideComCortes(alvo, pose, pix)) {
    const ef = copiaEfetiva(alvo, pose);
    const xa = ctx2d(alvo.canvas);
    xa.save(); xa.globalCompositeOperation = 'copy'; xa.drawImage(ef, 0, 0); xa.restore();
    alvo.cortes = [];
  }
  const x = ctx2d(alvo.canvas);
  x.globalAlpha = c.opacidade;
  x.drawImage(pix, 0, 0);
  x.globalAlpha = 1;
  pose.camadas.splice(pose.camadas.indexOf(c), 1);
  // filhos da camada mesclada passam para o alvo; o alvo herda o pai da mesclada se era filho dela
  for (const f of pose.camadas) if (f.paiId === c.id) f.paiId = f === alvo ? c.paiId : alvo.id;
  estado.camadaId = alvo.id;
  avisar('estrutura', 'documento');
  mostrarAviso(`"${c.nome}" colada em "${alvo.nome}".`, 'ok');
}

const NOME_SLOT: Record<string, string> = { olho_esq: 'olho', olho_dir: 'olho', boca: 'boca' };

export async function mesclarParaBaixo(): Promise<void> {
  const c = exigirCamada();
  if (!c) return;
  const pose = poseAtiva();
  const i = pose.camadas.indexOf(c);
  if (c.expressao) { mostrarAviso(`"${c.nome}" é um ${NOME_SLOT[c.expressao.slot] ?? 'rosto'} com 5 versões e não pode ser mesclada.`); return; }
  if (i === 0) { mostrarAviso('Não há camada abaixo.'); return; }
  const baixo = pose.camadas[i - 1];
  if (baixo.expressao) {
    // caso comum: um pedaço desenhado no rosto, logo acima da boca/olho na lista, mas que é da cabeça
    const pai = c.paiId ? pose.camadas.find(x => x.id === c.paiId) : null;
    if (pai && !pai.expressao && await confirmar('Mesclar',
      `A camada abaixo é "${baixo.nome}", que tem 5 versões: colar nela poria "${c.nome}" só na versão atual. ` +
      `Quer colar em "${pai.nome}" (o pai) no lugar?`, `Colar em "${pai.nome}"`)) {
      juntarCamadas(c, pai, 'Mesclar no pai');
    } else if (!pai || pai.expressao) {
      mostrarAviso(`A camada abaixo é "${baixo.nome}" (5 versões). Mova "${c.nome}" para cima da camada onde quer colar e mescle de novo.`);
    }
    return;
  }
  juntarCamadas(c, baixo, 'Mesclar para baixo');
}

/** Cola a camada na peça-pai (ex.: um pedaço da bochecha na cabeça), esteja onde estiver na lista. */
export function mesclarNoPai(): void {
  const c = exigirCamada();
  if (!c) return;
  const pose = poseAtiva();
  if (c.expressao) { mostrarAviso(`"${c.nome}" tem 5 versões e não pode ser mesclada.`); return; }
  const pai = c.paiId ? pose.camadas.find(x => x.id === c.paiId) : null;
  if (!pai) { mostrarAviso(`"${c.nome}" não tem pai. Escolha o pai dela no painel da peça, ou use Mesclar para baixo.`); return; }
  if (pai.expressao) { mostrarAviso(`O pai de "${c.nome}" é "${pai.nome}", que tem 5 versões: não dá para colar nele.`); return; }
  juntarCamadas(c, pai, 'Mesclar no pai');
}

export function alfaParaSelecao(): void {
  const c = exigirCamada();
  if (!c) return;
  estado.selecao.combinar(clonarCanvas(c.canvas), 'substituir');
  avisar('selecao');
}

export function limparNaSelecao(): void {
  const c = exigirCamada();
  if (!c) return;
  if (estado.selecao.vazia()) { mostrarAviso('Não há seleção. (Para apagar a camada use o botão Apagar.)'); return; }
  registrar('Limpar', [c.id]);
  const x = ctx2d(c.canvas);
  x.save(); x.globalCompositeOperation = 'destination-out'; x.drawImage(estado.selecao.mascara!, 0, 0); x.restore();
  avisar('documento');
}

export function preencherSelecao(corDeFrente: boolean): void {
  const c = exigirCamada();
  if (!c) return;
  const pose = poseAtiva();
  registrar('Preencher', [c.id]);
  const t = criarCanvas(pose.largura, pose.altura);
  const tc = ctx2d(t);
  tc.fillStyle = corDeFrente ? estado.corFrente : estado.corFundo;
  tc.fillRect(0, 0, t.width, t.height);
  estado.selecao.recortar(t);
  const x = ctx2d(c.canvas);
  x.save(); x.globalCompositeOperation = c.travarAlfa ? 'source-atop' : 'source-over'; x.drawImage(t, 0, 0); x.restore();
  avisar('documento');
}

// área de transferência interna (funciona entre poses)
let transferencia: HTMLCanvasElement | null = null;

export function copiar(recortar = false): void {
  const c = exigirCamada();
  if (!c) return;
  const copia = clonarCanvas(c.canvas);
  estado.selecao.recortar(copia);
  if (!limitesAlfa(copia)) { mostrarAviso('Nada para copiar aqui.'); return; }
  transferencia = copia;
  if (recortar) {
    registrar('Recortar', [c.id]);
    const x = ctx2d(c.canvas);
    if (estado.selecao.vazia()) x.clearRect(0, 0, c.canvas.width, c.canvas.height);
    else { x.save(); x.globalCompositeOperation = 'destination-out'; x.drawImage(estado.selecao.mascara!, 0, 0); x.restore(); }
    avisar('documento');
  }
  mostrarAviso(recortar ? 'Recortado.' : 'Copiado. Ctrl+V cola como camada nova (também em outra pose).', 'ok');
}

export function colar(): void {
  if (!transferencia) { mostrarAviso('Nada copiado ainda.'); return; }
  const pose = poseAtiva();
  registrar('Colar como camada');
  const pix = criarCanvas(pose.largura, pose.altura);
  ctx2d(pix).drawImage(transferencia, 0, 0);
  inserirCamada(criarCamada(nomeUnico('colado'), 'desenho', pose, pix));
  avisar('estrutura', 'documento');
  escolherFerramenta('transformar');
  ctx.ferramentas.transformar.preparar();
}

export async function crescerSelecao(crescer: boolean): Promise<void> {
  if (estado.selecao.vazia()) { mostrarAviso('Não há seleção.'); return; }
  const v = await perguntarTexto(crescer ? 'Crescer seleção' : 'Encolher seleção', 'Quantos pixels?', '4');
  const n = Number(v);
  if (!v || !n) return;
  estado.selecao.combinar(expandirMascara(estado.selecao.mascara!, crescer ? n : -n), 'substituir');
  avisar('selecao');
}

export function taparBuracoNaSelecao(): void {
  const c = exigirCamada();
  if (!c) return;
  if (estado.selecao.vazia()) { mostrarAviso('Selecione a área do buraco primeiro (ex.: Caminho → seleção).'); return; }
  registrar('Tapar buraco (rascunho)', [c.id]);
  // aqui "antes" = a própria camada com a área considerada como conteúdo
  const antes = criarCanvas(c.canvas.width, c.canvas.height);
  const ax = ctx2d(antes);
  ax.fillStyle = '#000'; ax.fillRect(0, 0, antes.width, antes.height);
  taparBuraco(c.canvas, antes, estado.selecao.mascara!);
  avisar('documento');
}

export function pivoNoCentro(): void {
  const c = exigirCamada();
  if (!c) return;
  const lim = limitesAlfa(c.canvas);
  if (!lim) return;
  registrar('Pivô no centro');
  c.pivo = { x: Math.round(lim.x + lim.l / 2), y: Math.round(lim.y + lim.a / 2) };
  avisar('rig', 'estrutura', 'documento');
}

// ---------- peças ----------
/** Abre o assistente de peça usando a região ativa (ou a seleção). */
export async function dialogoRegiaoParaPeca(): Promise<void> {
  pecaDaRegiaoAtual();
}

export function trazerDoOriginalNaSelecao(): void {
  const c = exigirCamada();
  if (!c) return;
  if (!poseAtiva().fonte) { mostrarAviso('Esta pose não tem original guardado. Importe a pose de novo.', 'erro'); return; }
  if (estado.selecao.vazia()) { mostrarAviso('Selecione a área (ou use o pincel Restaurar, tecla Y).'); return; }
  trazerDoOriginal(c, estado.selecao.mascara);
  mostrarAviso(`Pixels do original trazidos para "${c.nome}".`, 'ok');
}

export function novaCamadaDoOriginal(): void {
  if (!camadaDoOriginal()) mostrarAviso('Esta pose não tem original guardado.', 'erro');
  else mostrarAviso('Camada "original" criada com a imagem inteira da pose.', 'ok');
}

/**
 * "Duplicar membro": escolha as peças (marcar uma marca os filhos dela: braço → antebraço → mão)
 * e cria as cópias para o lado de trás, mantendo a hierarquia.
 */
export async function dialogoDuplicarParaTras(): Promise<void> {
  const pose = poseAtiva();
  const candidatas = pose.camadas.filter(c => c.visivel && c.tipo !== 'base' && c.tipo !== 'remendo');
  if (!candidatas.length) { mostrarAviso('Crie as peças primeiro (✂ Nova peça).', 'erro'); return; }
  const marcadas = new Set<string>();
  const ativa = acharCamada(estado.camadaId);
  if (ativa && candidatas.includes(ativa)) membroCompleto(ativa.id).forEach(c => marcadas.add(c.id));

  const o = { escurecer: 0.2, dx: 14, dy: 0, posicao: 'atras_do_corpo' as OpcoesDuplicarTras['posicao'], espelhar: false, sufixo: ' trás' };
  const arvore = el('div', { class: 'arvore-membro' });
  const caixas = new Map<string, HTMLInputElement>();
  const desenharArvore = () => {
    arvore.innerHTML = '';
    const ids = new Set(candidatas.map(c => c.id));
    const nivel = (paiId: string | null, prof: number) => {
      for (const c of [...candidatas].reverse()) {
        const paiReal = c.paiId && ids.has(c.paiId) ? c.paiId : null;
        if (paiReal !== paiId) continue;
        const cb = el('input', { type: 'checkbox' }) as HTMLInputElement;
        cb.checked = marcadas.has(c.id);
        cb.addEventListener('change', () => {
          // marcar/desmarcar leva junto os filhos
          for (const m of membroCompleto(c.id)) { if (cb.checked) marcadas.add(m.id); else marcadas.delete(m.id); }
          desenharArvore();
        });
        caixas.set(c.id, cb);
        arvore.append(el('label', { class: 'marcar', style: `padding-left:${prof * 18}px` }, cb, ` ${prof ? '└ ' : ''}${c.nome}`));
        nivel(c.id, prof + 1);
      }
    };
    nivel(null, 0);
  };
  desenharArvore();
  const selPos = el('select', {},
    el('option', { value: 'atras_do_corpo' }, 'Atrás do corpo (abaixo da base)'),
    el('option', { value: 'atras_da_original' }, 'Logo atrás de cada peça original'),
    el('option', { value: 'fundo' }, 'No fundo de tudo')) as HTMLSelectElement;
  selPos.addEventListener('change', () => (o.posicao = selPos.value as typeof o.posicao));
  const inpSufixo = el('input', { type: 'text', value: o.sufixo }) as HTMLInputElement;
  inpSufixo.addEventListener('input', () => (o.sufixo = inpSufixo.value));
  const corpo = el('div', { class: 'duplicar-membro' },
    el('div', {},
      el('b', {}, 'Peças do membro'),
      el('div', { class: 'dica' }, 'Marcar uma peça marca os filhos dela (ex.: braço → antebraço → mão).'),
      arvore),
    el('div', {},
      controleDeslizante('Escurecer', 0, 70, 1, o.escurecer * 100, v => (o.escurecer = v / 100), '%'),
      controleDeslizante('Deslocar X', -300, 300, 1, o.dx, v => (o.dx = v), 'px'),
      controleDeslizante('Deslocar Y', -300, 300, 1, o.dy, v => (o.dy = v), 'px'),
      caixaMarcar('Espelhar o membro (no próprio lugar)', o.espelhar, v => (o.espelhar = v)),
      el('label', { class: 'campo' }, 'Ordem de desenho', selPos),
      el('label', { class: 'campo' }, 'Final do nome das cópias', inpSufixo),
      el('div', { class: 'dica' }, 'Depois a ferramenta Mover já vem escolhida e leva o membro inteiro junto.')),
  );
  const r = await abrirDialogo('Duplicar membro para trás', corpo, [{ rotulo: 'Cancelar', valor: 'n' }, { rotulo: 'Duplicar', valor: 's', principal: true }], 640);
  if (r !== 's') return;
  if (!marcadas.size) { mostrarAviso('Nenhuma peça marcada.', 'erro'); return; }
  const copias = duplicarMembro([...marcadas], o);
  if (copias.length) {
    ctx.ferramentas.mover.moverFilhos = true;
    escolherFerramenta('mover');
    mostrarAviso(`${copias.length} peça(s) duplicada(s). Arraste para posicionar o membro.`, 'ok');
  }
}

export function duplicar(): void { duplicarCamada(); }
export function espelhar(h: boolean): void { espelharCamada(h); }

// ---------- poses ----------
export function espelharPoseAtiva(): void {
  const nova = espelharPose(poseAtiva());
  trocarPose(nova.id);
  avisar('projeto');
  mostrarAviso(`Pose "${nova.nome}" criada. Corrija à mão os detalhes assimétricos.`, 'ok');
}

export async function renomearPose(): Promise<void> {
  const p = poseAtiva();
  const n = await perguntarTexto('Renomear pose', 'Nome da pose', p.nome);
  if (!n) return;
  registrar('Renomear pose');
  p.nome = n;
  avisar('projeto', 'pose');
}

export async function apagarPose(): Promise<void> {
  const p = poseAtiva();
  if (estado.projeto.poses.length <= 1) return;
  if (['frente', 'lado', 'costa'].includes(p.id)) { mostrarAviso('As poses Frente, Lado e Costas não podem ser apagadas (só as extras).'); return; }
  if (!(await confirmar('Apagar pose', `Apagar a pose "${p.nome}" e todas as camadas dela?`, 'Apagar'))) return;
  registrar('Apagar pose');
  estado.projeto.poses = estado.projeto.poses.filter(x => x !== p);
  trocarPose(estado.projeto.poses[0].id);
  avisar('projeto');
}

// ---------- rig ----------
export function alternarRig(): void {
  estado.modoRig = !estado.modoRig;
  if (!estado.modoRig) zerarRig(poseAtiva());
  avisar('rig');
  if (estado.modoRig) {
    escolherFerramenta('pivo');
    mostrarAviso('Prévia do rig: arraste uma peça para girar no pivô, ou use os sliders na aba Rig.');
  }
}

export function definirPai(id: string, paiId: string | null): boolean {
  if (paiId && (paiId === id || ehAncestral(id, paiId))) { mostrarAviso('Isso criaria um ciclo (a peça seria avó dela mesma).', 'erro'); return false; }
  const c = acharCamada(id);
  if (!c) return false;
  registrar('Definir pai');
  c.paiId = paiId;
  avisar('estrutura', 'rig');
  return true;
}

// ---------- ver limpo ----------
const FUNDOS_LIMPO = ['xadrez', '#ffffff', '#7a7a7a', '#000000', '#ff00ff'];
const NOME_FUNDO: Record<string, string> = { xadrez: 'xadrez', '#ffffff': 'branco', '#7a7a7a': 'cinza', '#000000': 'preto', '#ff00ff': 'magenta' };

/** Mostra só o desenho (sem regiões, pivôs, alfinetes, seleção). Zoom continua funcionando. */
export function alternarVerLimpo(): void {
  estado.verLimpo = !estado.verLimpo;
  avisar('ferramenta');
  ctx.visao.pedirDesenho();
  mostrarAviso(estado.verLimpo ? 'Ver limpo: só o desenho. V volta; B troca o fundo; Ctrl+roda dá zoom.' : 'Marcações de volta.');
}

export function trocarFundoLimpo(): void {
  if (!estado.verLimpo) { estado.verLimpo = true; avisar('ferramenta'); }
  const i = FUNDOS_LIMPO.indexOf(estado.fundoLimpo);
  estado.fundoLimpo = FUNDOS_LIMPO[(i + 1) % FUNDOS_LIMPO.length];
  ctx.visao.pedirDesenho();
  mostrarAviso(`Fundo: ${NOME_FUNDO[estado.fundoLimpo]}`);
}

// ---------- ajuda ----------
export function mostrarAtalhos(): void {
  const linhas: [string, string][] = [
    ['M', 'Mover'], ['Shift+T', 'Transformar'], ['R / E / F', 'Seleção retângulo / elipse / laço'], ['U', 'Varinha mágica'],
    ['Shift+O', 'Selecionar por cor'], ['B', 'Caneta Bézier'], ['P / N', 'Pincel / Lápis'], ['Shift+E', 'Borracha'],
    ['Shift+B', 'Balde'], ['Y', 'Pincel Restaurar do original'], ['K', 'Alfinete (comentário)'], ['Shift+Ctrl+E', 'Exportar para animação'], ['O', 'Conta-gotas'], ['A', 'Pivô'], ['Z', 'Lupa'], ['[ e ]', 'Diminuir / aumentar pincel'],
    ['V', 'Ver limpo (sem marcações)'], ['B (no Ver limpo)', 'Trocar o fundo'], ['X', 'Trocar cores'], ['D', 'Cores padrão'], ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer'], ['Ctrl+A', 'Selecionar tudo'],
    ['Shift+Ctrl+A', 'Nenhuma seleção'], ['Ctrl+I', 'Inverter seleção'], ['Ctrl+C / X / V', 'Copiar / recortar / colar como camada'],
    ['Delete', 'Limpar seleção na camada'], ['Ctrl+, / Ctrl+.', 'Preencher com cor de frente / fundo'],
    ['Shift+Ctrl+N', 'Nova camada'], ['Shift+Ctrl+D', 'Duplicar camada'], ['Ctrl+R', '✂ Nova peça (assistente)'],
    ['Ctrl+S', 'Salvar .brincolar'], ['Ctrl+E', 'Exportar ZIP'], ['Ctrl+O', 'Abrir'], ['Ctrl+I (no menu Arquivo)', 'Importar poses'],
    ['Espaço + arrastar', 'Andar pela tela'], ['Ctrl+roda', 'Zoom'], ['1', 'Zoom 100%'], ['Shift+Ctrl+J', 'Caber na tela'],
    ['Caneta: clique', 'Nó reto'], ['Caneta: clique e arraste', 'Nó curvo'], ['Caneta: Alt ao arrastar', 'Quebra a alça (canto)'],
    ['Caneta: duplo clique na linha', 'Inserir nó'], ['Caneta: arrastar a linha', 'Entortar segmento'], ['Caneta: Enter', 'Terminar'],
    ['Caneta: Shift+arrastar no vazio', 'Selecionar nós por área'], ['Pintar: Shift+clique', 'Linha reta'],
  ];
  const corpo = el('div', { class: 'atalhos' }, ...linhas.map(([k, d]) => el('div', {}, el('kbd', {}, k), ' ', d)));
  void abrirDialogo('Atalhos de teclado', corpo, [{ rotulo: 'Fechar', valor: 'ok', principal: true }], 680);
}
