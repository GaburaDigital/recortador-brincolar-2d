// Comandos da ferramenta (usados pelos menus, botões e atalhos). Cada um registra o desfazer quando muda algo.

import { estado, poseAtiva, camadaAtiva, criarCamada, inserirCamada, avisar, trocarPose, nomeUnico, novoProjeto, acharCamada, ehAncestral } from '../estado';
import { registrar, limparHistorico } from '../historico';
import { ctx, escolherFerramenta } from '../contexto';
import { abrirDialogo, el, escolherArquivos, perguntarTexto, confirmar, controleDeslizante, caixaMarcar } from './dialogos';
import { dialogoImportar, adivinharPose } from './importar';
import { mostrarAviso } from './avisos';
import { abrirBrincolar, gerarBrincolar, gerarZipExportacao, lerAutoSalvo, apagarAutoSalvo } from '../arquivo';
import { baixarBlob, blobParaCanvas, clonarCanvas, criarCanvas, ctx2d, expandirMascara, limitesAlfa, paraIdAscii } from '../util';
import { regiaoParaCamada, duplicarParaTras, espelharPose, importarDesenho, taparBuraco, duplicarCamada, espelharCamada } from '../pecas';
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

export function mesclarParaBaixo(): void {
  const c = exigirCamada();
  if (!c) return;
  const pose = poseAtiva();
  const i = pose.camadas.indexOf(c);
  if (i === 0) { mostrarAviso('Não há camada abaixo.'); return; }
  const baixo = pose.camadas[i - 1];
  registrar('Mesclar para baixo', [baixo.id]);
  const x = ctx2d(baixo.canvas);
  x.globalAlpha = c.opacidade;
  x.drawImage(c.canvas, 0, 0);
  x.globalAlpha = 1;
  pose.camadas.splice(i, 1);
  for (const f of pose.camadas) if (f.paiId === c.id) f.paiId = baixo.id;
  estado.camadaId = baixo.id;
  avisar('estrutura', 'documento');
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

// ---------- diálogos de peças ----------
export async function dialogoRegiaoParaPeca(): Promise<void> {
  const pose = poseAtiva();
  const caminho = pose.caminhos.find(c => c.id === estado.caminhoId);
  const temCaminho = !!caminho && caminho.nos.length >= 3;
  const temSelecao = !estado.selecao.vazia();
  if (!temCaminho && !temSelecao) {
    mostrarAviso('Faça uma região com a caneta Bézier (ou uma seleção) primeiro.', 'erro');
    return;
  }
  listaDeNomes();
  const nomeInicial = caminho && !/^Região \d+$/.test(caminho.nome) ? caminho.nome : '';
  const inpNome = el('input', { type: 'text', list: 'nomes-sugeridos', value: nomeInicial, placeholder: 'ex.: braço esq, capa, antena dir…' }) as HTMLInputElement;
  const selFonte = el('select', {}, el('option', { value: 'caminho' }, 'Caminho Bézier ativo'), el('option', { value: 'selecao' }, 'Seleção atual')) as HTMLSelectElement;
  selFonte.value = temCaminho ? 'caminho' : 'selecao';
  if (!temCaminho) (selFonte.options[0] as HTMLOptionElement).disabled = true;
  if (!temSelecao) (selFonte.options[1] as HTMLOptionElement).disabled = true;
  const selOrigem = el('select', {}, el('option', { value: 'ativa' }, `Camada ativa (${camadaAtiva()?.nome ?? '—'})`), el('option', { value: 'visiveis' }, 'Tudo que está visível')) as HTMLSelectElement;
  const selAcao = el('select', {}, el('option', { value: 'recortar' }, 'Recortar (tira do corpo)'), el('option', { value: 'copiar' }, 'Copiar (o corpo fica igual)')) as HTMLSelectElement;
  const selBuraco = el('select', {},
    el('option', { value: 'rascunho' }, 'Rascunho automático (preenche com a cor vizinha)'),
    el('option', { value: 'manual' }, 'Deixar para eu pintar (a área fica selecionada)')) as HTMLSelectElement;
  const selPai = el('select', {}, el('option', { value: '' }, '(nenhum)'), ...[...pose.camadas].reverse().map(c => el('option', { value: c.id }, c.nome))) as HTMLSelectElement;
  let margem = estado.margemPeca;
  const linhaBuraco = el('label', { class: 'campo' }, 'Buraco que fica no corpo', selBuraco);
  selAcao.addEventListener('change', () => (linhaBuraco.style.display = selAcao.value === 'recortar' ? '' : 'none'));
  const corpo = el('div', {},
    el('label', { class: 'campo' }, 'Nome da peça (escolha da lista ou escreva o seu)', inpNome),
    el('label', { class: 'campo' }, 'Usar', selFonte),
    el('label', { class: 'campo' }, 'Pegar pixels de', selOrigem),
    el('label', { class: 'campo' }, 'Ação', selAcao),
    linhaBuraco,
    controleDeslizante('Sobreposição', 0, 30, 1, margem, v => (margem = v), 'px'),
    el('div', { class: 'dica' }, 'Sobreposição: a peça leva alguns pixels a mais nas bordas para não abrir fresta quando girar.'),
    el('label', { class: 'campo' }, 'Pai (quem carrega esta peça)', selPai),
    el('div', { class: 'dica' }, 'Esquerdo/direito: de quem olha para o desenho.'),
  );
  const r = await abrirDialogo('Transformar região em peça', corpo, [{ rotulo: 'Cancelar', valor: 'n' }, { rotulo: 'Criar peça', valor: 's', principal: true }], 460);
  if (r !== 's') return;
  estado.margemPeca = margem;
  const nome = inpNome.value.trim() || caminho?.nome || 'peça';
  const nova = regiaoParaCamada({
    nome, origem: selOrigem.value as 'ativa' | 'visiveis', acao: selAcao.value as 'copiar' | 'recortar', margem,
    buraco: selBuraco.value as 'manual' | 'rascunho', paiId: selPai.value || null, usarSelecao: selFonte.value === 'selecao',
  });
  if (!nova) { mostrarAviso('Não foi possível criar a peça (camada ativa vazia?).', 'erro'); return; }
  if (caminho && selFonte.value === 'caminho' && /^Região \d+$/.test(caminho.nome)) caminho.nome = nova.nome;
  avisar('caminhos');
  mostrarAviso(`Peça "${nova.nome}" criada.`, 'ok');
}

export async function dialogoDuplicarParaTras(): Promise<void> {
  const c = exigirCamada();
  if (!c) return;
  const o = { escurecer: 0.2, dx: 12, dy: 0, posicao: 'atras_da_original' as 'atras_da_original' | 'fundo', espelhar: false };
  const selPos = el('select', {}, el('option', { value: 'atras_da_original' }, 'Logo atrás da original'), el('option', { value: 'fundo' }, 'No fundo de tudo')) as HTMLSelectElement;
  selPos.addEventListener('change', () => (o.posicao = selPos.value as typeof o.posicao));
  const corpo = el('div', {},
    el('p', {}, `Cria uma cópia de "${c.nome}" para usar atrás (ex.: a perna ou o braço escondido na pose de lado).`),
    controleDeslizante('Escurecer', 0, 70, 1, o.escurecer * 100, v => (o.escurecer = v / 100), '%'),
    controleDeslizante('Deslocar X', -200, 200, 1, o.dx, v => (o.dx = v), 'px'),
    controleDeslizante('Deslocar Y', -200, 200, 1, o.dy, v => (o.dy = v), 'px'),
    caixaMarcar('Espelhar na horizontal', o.espelhar, v => (o.espelhar = v)),
    el('label', { class: 'campo' }, 'Posição na ordem de desenho', selPos),
    el('div', { class: 'dica' }, 'Depois você ajusta com a ferramenta Transformar, que já abre selecionada.'),
  );
  const r = await abrirDialogo('Duplicar peça para trás', corpo, [{ rotulo: 'Cancelar', valor: 'n' }, { rotulo: 'Duplicar', valor: 's', principal: true }]);
  if (r !== 's') return;
  if (duplicarParaTras(o)) {
    escolherFerramenta('transformar');
    ctx.ferramentas.transformar.preparar();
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

// ---------- ajuda ----------
export function mostrarAtalhos(): void {
  const linhas: [string, string][] = [
    ['M', 'Mover'], ['Shift+T', 'Transformar'], ['R / E / F', 'Seleção retângulo / elipse / laço'], ['U', 'Varinha mágica'],
    ['Shift+O', 'Selecionar por cor'], ['B', 'Caneta Bézier'], ['P / N', 'Pincel / Lápis'], ['Shift+E', 'Borracha'],
    ['Shift+B', 'Balde'], ['O', 'Conta-gotas'], ['A', 'Pivô'], ['Z', 'Lupa'], ['[ e ]', 'Diminuir / aumentar pincel'],
    ['X', 'Trocar cores'], ['D', 'Cores padrão'], ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer'], ['Ctrl+A', 'Selecionar tudo'],
    ['Shift+Ctrl+A', 'Nenhuma seleção'], ['Ctrl+I', 'Inverter seleção'], ['Ctrl+C / X / V', 'Copiar / recortar / colar como camada'],
    ['Delete', 'Limpar seleção na camada'], ['Ctrl+, / Ctrl+.', 'Preencher com cor de frente / fundo'],
    ['Shift+Ctrl+N', 'Nova camada'], ['Shift+Ctrl+D', 'Duplicar camada'], ['Ctrl+R', 'Região → peça'],
    ['Ctrl+S', 'Salvar .brincolar'], ['Ctrl+E', 'Exportar ZIP'], ['Ctrl+O', 'Abrir'], ['Ctrl+I (no menu Arquivo)', 'Importar poses'],
    ['Espaço + arrastar', 'Andar pela tela'], ['Ctrl+roda', 'Zoom'], ['1', 'Zoom 100%'], ['Shift+Ctrl+J', 'Caber na tela'],
    ['Caneta: clique', 'Nó reto'], ['Caneta: clique e arraste', 'Nó curvo'], ['Caneta: Alt ao arrastar', 'Quebra a alça (canto)'],
    ['Caneta: duplo clique na linha', 'Inserir nó'], ['Caneta: arrastar a linha', 'Entortar segmento'], ['Caneta: Enter', 'Terminar'],
    ['Caneta: Shift+arrastar no vazio', 'Selecionar nós por área'], ['Pintar: Shift+clique', 'Linha reta'],
  ];
  const corpo = el('div', { class: 'atalhos' }, ...linhas.map(([k, d]) => el('div', {}, el('kbd', {}, k), ' ', d)));
  void abrirDialogo('Atalhos de teclado', corpo, [{ rotulo: 'Fechar', valor: 'ok', principal: true }], 680);
}
