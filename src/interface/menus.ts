// Barra de menus (estilo GIMP) e atalhos de teclado globais.

import { estado, avisar, trocarPose } from '../estado';
import { desfazer, refazer } from '../historico';
import { el } from './dialogos';
import { ctx, escolherFerramenta } from '../contexto';
import * as cmd from './comandos';
import { trocarCores, coresPadrao } from './paineis';
import { LISTA_FERRAMENTAS } from '../ferramentas/registro';
import { mostrarAviso } from './avisos';
import { iniciarNovaPeca, pecaDaRegiaoAtual } from './assistentePeca';
import { abrirAnimacoes } from './animacoes';

/** Muda o tamanho de letras, ícones e pontos da caneta (guardado no navegador). */
export function aplicarEscala(k: number): void {
  estado.escalaUI = k;
  document.documentElement.style.setProperty('--k', String(k));
  try { localStorage.setItem('rb2d_escala', String(k)); } catch { /* sem armazenamento: só nesta sessão */ }
  window.dispatchEvent(new Event('resize'));
  ctx.visao?.pedirDesenho();
}

interface ItemMenu { rotulo?: string; atalho?: string; acao?: () => void; sep?: boolean; marcado?: () => boolean }

function menus(): [string, ItemMenu[]][] {
  return [
    ['Arquivo', [
      { rotulo: 'Novo personagem…', acao: () => void cmd.novoPersonagem() },
      { rotulo: 'Importar poses (imagens)…', atalho: 'Shift+Ctrl+I', acao: () => void cmd.importarPoses() },
      { rotulo: 'Importar imagem para esta pose…', acao: () => void cmd.importarPoses(estado.poseId) },
      { rotulo: 'Importar desenho pronto como camada…', acao: () => void cmd.importarDesenhoPronto() },
      { sep: true },
      { rotulo: 'Abrir .brincolar…', atalho: 'Ctrl+O', acao: () => void cmd.abrirProjeto() },
      { rotulo: 'Salvar .brincolar', atalho: 'Ctrl+S', acao: () => void cmd.salvarProjeto() },
      { rotulo: 'Exportar ZIP (arquivos separados)', atalho: 'Ctrl+E', acao: () => void cmd.exportarZip() },
      { rotulo: '🎬 Exportar para animação…', atalho: 'Shift+Ctrl+E', acao: () => void cmd.dialogoExportarAnimacao() },
      { sep: true },
      { rotulo: 'Recuperar salvamento automático…', acao: () => void cmd.recuperarAutoSalvo() },
    ]],
    ['Editar', [
      { rotulo: 'Desfazer', atalho: 'Ctrl+Z', acao: () => desfazerComAviso() },
      { rotulo: 'Refazer', atalho: 'Ctrl+Y', acao: () => refazerComAviso() },
      { sep: true },
      { rotulo: 'Recortar', atalho: 'Ctrl+X', acao: () => cmd.copiar(true) },
      { rotulo: 'Copiar', atalho: 'Ctrl+C', acao: () => cmd.copiar(false) },
      { rotulo: 'Colar como camada nova', atalho: 'Ctrl+V', acao: () => cmd.colar() },
      { rotulo: 'Limpar seleção na camada', atalho: 'Delete', acao: () => cmd.limparNaSelecao() },
      { sep: true },
      { rotulo: 'Preencher com a cor de frente', atalho: 'Ctrl+,', acao: () => cmd.preencherSelecao(true) },
      { rotulo: 'Preencher com a cor de fundo', atalho: 'Ctrl+.', acao: () => cmd.preencherSelecao(false) },
    ]],
    ['Seleção', [
      { rotulo: 'Tudo', atalho: 'Ctrl+A', acao: () => { estado.selecao.selecionarTudo(); avisar('selecao'); } },
      { rotulo: 'Nada', atalho: 'Shift+Ctrl+A', acao: () => { estado.selecao.limpar(); avisar('selecao'); } },
      { rotulo: 'Inverter', atalho: 'Ctrl+I', acao: () => { estado.selecao.inverter(); avisar('selecao'); } },
      { rotulo: 'Alfa para seleção (contorno da camada)', acao: () => cmd.alfaParaSelecao() },
      { rotulo: 'Crescer…', acao: () => void cmd.crescerSelecao(true) },
      { rotulo: 'Encolher…', acao: () => void cmd.crescerSelecao(false) },
      { sep: true },
      { rotulo: 'Caminho ativo → seleção', acao: () => ctx.ferramentas.bezier.paraSelecao('substituir') },
    ]],
    ['Camada', [
      { rotulo: 'Nova camada', atalho: 'Shift+Ctrl+N', acao: () => cmd.novaCamada() },
      { rotulo: 'Duplicar', atalho: 'Shift+Ctrl+D', acao: () => cmd.duplicar() },
      { rotulo: 'Duplicar membro para trás… (perna/braço escondido)', acao: () => void cmd.dialogoDuplicarParaTras() },
      { rotulo: 'Apagar camada', acao: () => void cmd.apagarCamada() },
      { sep: true },
      { rotulo: '✂ Nova peça (assistente)', atalho: 'Ctrl+R', acao: () => iniciarNovaPeca() },
      { rotulo: 'Região ativa / seleção → peça', acao: () => pecaDaRegiaoAtual() },
      { rotulo: 'Trazer o original para a seleção', acao: () => cmd.trazerDoOriginalNaSelecao() },
      { rotulo: 'Nova camada com o original da pose', acao: () => cmd.novaCamadaDoOriginal() },
      { rotulo: 'Tapar buraco na seleção (rascunho)', acao: () => cmd.taparBuracoNaSelecao() },
      { rotulo: 'Remover fundo da camada…', acao: () => void cmd.removerFundoDaCamada() },
      { sep: true },
      { rotulo: 'Subir', atalho: 'Shift+PgUp', acao: () => cmd.moverCamada('subir') },
      { rotulo: 'Descer', atalho: 'Shift+PgDn', acao: () => cmd.moverCamada('descer') },
      { rotulo: 'Para o topo', acao: () => cmd.moverCamada('topo') },
      { rotulo: 'Para o fundo', acao: () => cmd.moverCamada('fundo') },
      { rotulo: 'Mesclar para baixo', acao: () => void cmd.mesclarParaBaixo() },
      { rotulo: 'Mesclar no pai (colar na peça-pai)', acao: () => cmd.mesclarNoPai() },
      { sep: true },
      { rotulo: 'Espelhar na horizontal', acao: () => cmd.espelhar(true) },
      { rotulo: 'Espelhar na vertical', acao: () => cmd.espelhar(false) },
      { rotulo: 'Transformar (escala/giro)', atalho: 'Shift+T', acao: () => escolherFerramenta('transformar') },
      { rotulo: 'Pivô no centro da peça', acao: () => cmd.pivoNoCentro() },
    ]],
    ['Pose', [
      ...estado.projeto.poses.map(p => ({ rotulo: p.nome, marcado: () => estado.poseId === p.id, acao: () => trocarPose(p.id) })),
      { sep: true },
      { rotulo: 'Espelhar pose (cria pose nova)', acao: () => cmd.espelharPoseAtiva() },
      { rotulo: 'Renomear pose…', acao: () => void cmd.renomearPose() },
      { rotulo: 'Apagar pose extra…', acao: () => void cmd.apagarPose() },
    ]],
    ['Personagem', [
      { rotulo: '🎬 Animações (descrição e rabiscos)…', acao: () => void abrirAnimacoes() },
      { rotulo: '📍 Pôr alfinete', atalho: 'K', acao: () => escolherFerramenta('alfinete') },
      { rotulo: 'Rosto: olhos e boca', acao: () => (window as unknown as { abrirAba?: (n: string) => void }).abrirAba?.('rosto') },
      { sep: true },
      { rotulo: '🎬 Exportar para animação…', acao: () => void cmd.dialogoExportarAnimacao() },
    ]],
    ['Ver', [
      { rotulo: 'Aproximar', atalho: '+', acao: () => ctx.visao.definirZoom(ctx.visao.zoom * 1.25) },
      { rotulo: 'Afastar', atalho: '-', acao: () => ctx.visao.definirZoom(ctx.visao.zoom / 1.25) },
      { rotulo: 'Zoom 100%', atalho: '1', acao: () => ctx.visao.definirZoom(1) },
      { rotulo: 'Caber na tela', atalho: 'Shift+Ctrl+J', acao: () => ctx.visao.ajustarNaTela() },
      { sep: true },
      { rotulo: 'Mostrar pivôs', marcado: () => estado.mostrarPivos, acao: () => { estado.mostrarPivos = !estado.mostrarPivos; ctx.visao.pedirDesenho(); } },
      { rotulo: 'Mostrar regiões (caminhos)', marcado: () => estado.mostrarCaminhos, acao: () => { estado.mostrarCaminhos = !estado.mostrarCaminhos; ctx.visao.pedirDesenho(); } },
      { rotulo: 'Prévia do rig', marcado: () => estado.modoRig, acao: () => cmd.alternarRig() },
      { rotulo: '👁 Ver limpo (sem marcações)', atalho: 'V', marcado: () => estado.verLimpo, acao: () => cmd.alternarVerLimpo() },
      { rotulo: 'Ver limpo: trocar o fundo', atalho: 'B', acao: () => cmd.trocarFundoLimpo() },
      { rotulo: 'Mostrar alfinetes', marcado: () => estado.mostrarAlfinetes, acao: () => { estado.mostrarAlfinetes = !estado.mostrarAlfinetes; ctx.visao.pedirDesenho(); } },
      { sep: true },
      ...[1, 1.15, 1.3, 1.5].map(k => ({ rotulo: `Tamanho da interface: ${Math.round(k * 100)}%`, marcado: () => Math.abs(estado.escalaUI - k) < 0.01, acao: () => aplicarEscala(k) })),
    ]],
    ['Ajuda', [
      { rotulo: 'Atalhos de teclado', atalho: 'F1', acao: () => cmd.mostrarAtalhos() },
    ]],
  ];
}

function desfazerComAviso(): void {
  const d = desfazer();
  mostrarAviso(d ? `Desfeito: ${d}` : 'Nada para desfazer.');
  ctx.visao.pedirDesenho();
}
function refazerComAviso(): void {
  const d = refazer();
  mostrarAviso(d ? `Refeito: ${d}` : 'Nada para refazer.');
  ctx.visao.pedirDesenho();
}

export function montarMenus(alvo: HTMLElement): void {
  let aberto: HTMLElement | null = null;
  const fechar = () => { aberto?.classList.remove('aberto'); aberto = null; };
  const desenhar = () => {
    alvo.innerHTML = '';
    for (const [titulo, itens] of menus()) {
      const lista = el('div', { class: 'menu-lista' });
      for (const it of itens) {
        if (it.sep) { lista.append(el('div', { class: 'menu-sep' })); continue; }
        const item = el('div', { class: 'menu-item' + (it.marcado?.() ? ' marcado' : ''), style: 'position:relative' },
          el('span', {}, it.rotulo ?? ''), el('span', { class: 'atalho' }, it.atalho ?? ''));
        item.addEventListener('click', e => { e.stopPropagation(); fechar(); it.acao?.(); });
        lista.append(item);
      }
      const topo = el('div', { class: 'menu-topo' }, titulo, lista);
      topo.addEventListener('click', e => {
        e.stopPropagation();
        if (aberto === topo) { fechar(); return; }
        fechar(); desenhar(); // atualiza marcas (✔)
        const novo = [...alvo.children].find(c => c.firstChild?.textContent === titulo) as HTMLElement;
        novo?.classList.add('aberto');
        aberto = novo;
      });
      topo.addEventListener('mouseenter', () => {
        if (!aberto || aberto === topo) return;
        aberto.classList.remove('aberto');
        topo.classList.add('aberto');
        aberto = topo;
      });
      alvo.append(topo);
    }
    alvo.append(el('span', { class: 'menu-titulo-app' }, 'Recortador Brincolar 2D'));
  };
  document.addEventListener('click', fechar);
  desenhar();
}

function ehCampoDeTexto(t: EventTarget | null): boolean {
  const e = t as HTMLElement | null;
  if (!e) return false;
  if (e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable) return true;
  if (e.tagName === 'INPUT') {
    const tipo = (e as HTMLInputElement).type;
    return tipo === 'text' || tipo === 'number' || tipo === 'search';
  }
  return false;
}

export function ligarAtalhos(): void {
  window.addEventListener('keydown', e => {
    if (document.querySelector('.dialogo-fundo')) return; // diálogo aberto cuida das teclas
    if (ehCampoDeTexto(e.target)) return;
    const k = e.key.toLowerCase();
    const ctrl = e.ctrlKey || e.metaKey;

    // a ferramenta ativa tem prioridade (Enter, Esc, Delete, setas…)
    if (!ctrl && ctx.visao.ferramenta?.aoTecla?.(e)) { e.preventDefault(); ctx.visao.pedirDesenho(); return; }

    const executar = (fn: () => void) => { e.preventDefault(); fn(); ctx.visao.pedirDesenho(); };
    if (ctrl) {
      if (k === 'z' && !e.shiftKey) return executar(desfazerComAviso);
      if (k === 'y' || (k === 'z' && e.shiftKey)) return executar(refazerComAviso);
      if (k === 's') return executar(() => void cmd.salvarProjeto());
      if (k === 'o') return executar(() => void cmd.abrirProjeto());
      if (k === 'e' && e.shiftKey) return executar(() => void cmd.dialogoExportarAnimacao());
      if (k === 'e') return executar(() => void cmd.exportarZip());
      if (k === 'i' && e.shiftKey) return executar(() => void cmd.importarPoses());
      if (k === 'i') return executar(() => { estado.selecao.inverter(); avisar('selecao'); });
      if (k === 'a' && e.shiftKey) return executar(() => { estado.selecao.limpar(); avisar('selecao'); });
      if (k === 'a') {
        if (estado.ferramenta === 'bezier' && ctx.visao.ferramenta?.aoTecla?.(e)) { e.preventDefault(); return; }
        return executar(() => { estado.selecao.selecionarTudo(); avisar('selecao'); });
      }
      if (k === 'c') return executar(() => cmd.copiar(false));
      if (k === 'x') return executar(() => cmd.copiar(true));
      if (k === 'v') return executar(() => cmd.colar());
      if (k === 'n' && e.shiftKey) return executar(() => cmd.novaCamada());
      if (k === 'd' && e.shiftKey) return executar(() => cmd.duplicar());
      if (k === 'j' && e.shiftKey) return executar(() => ctx.visao.ajustarNaTela());
      if (k === 'r') return executar(() => (estado.caminhoId || !estado.selecao.vazia() ? pecaDaRegiaoAtual() : iniciarNovaPeca()));
      if (e.key === ',') return executar(() => cmd.preencherSelecao(true));
      if (e.key === '.') return executar(() => cmd.preencherSelecao(false));
      return;
    }
    if (e.key === 'F1') return executar(() => cmd.mostrarAtalhos());
    if (e.key === 'Delete') return executar(() => cmd.limparNaSelecao());
    if (e.key === 'PageUp' && e.shiftKey) return executar(() => cmd.moverCamada('subir'));
    if (e.key === 'PageDown' && e.shiftKey) return executar(() => cmd.moverCamada('descer'));
    if (e.key === '+' || e.key === '=') return executar(() => ctx.visao.definirZoom(ctx.visao.zoom * 1.25));
    if (e.key === '-') return executar(() => ctx.visao.definirZoom(ctx.visao.zoom / 1.25));
    if (e.key === '1') return executar(() => ctx.visao.definirZoom(1));
    if (e.key === '[' || e.key === ']') {
      const op = estado.ferramenta === 'borracha' ? estado.borracha : estado.pincel;
      const passo = Math.max(1, Math.round(op.tamanho * 0.15));
      op.tamanho = Math.max(1, Math.min(400, op.tamanho + (e.key === ']' ? passo : -passo)));
      return executar(() => avisar('ferramenta'));
    }
    if (k === 'v' && !e.shiftKey) return executar(() => cmd.alternarVerLimpo());
    if (k === 'b' && !e.shiftKey && estado.verLimpo) return executar(() => cmd.trocarFundoLimpo());
    if (k === 'x' && !e.shiftKey) return executar(trocarCores);
    if (k === 'd' && !e.shiftKey) return executar(coresPadrao);
    // atalhos de ferramenta
    const combo = (e.shiftKey ? 'Shift+' : '') + e.key.toUpperCase();
    const f = LISTA_FERRAMENTAS.find(x => x.atalho === combo);
    if (f) return executar(() => escolherFerramenta(f.nome));
  });
}
