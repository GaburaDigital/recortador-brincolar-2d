// Painel "Opções da ferramenta" (embaixo da caixa de ferramentas), como no GIMP.
// Inclui o teste da mesa digitalizadora e predefinições de pincel salvas no navegador.

import { estado, avisar, ouvir, type OpcoesPincel } from '../estado';
import { el, controleDeslizante, caixaMarcar, perguntarTexto } from './dialogos';
import { ctx } from '../contexto';
import { LISTA_FERRAMENTAS } from '../ferramentas/registro';
import * as cmd from './comandos';
import type { ModoSelecao } from '../selecao';
import { mostrarAviso } from './avisos';
import { pecaDaRegiaoAtual } from './assistentePeca';

const CHAVE_PREDEF = 'rb2d_predefinicoes_pincel';

interface Predefinicao { nome: string; op: OpcoesPincel }

const PREDEF_PADRAO: Predefinicao[] = [
  { nome: 'Contorno fino', op: { tamanho: 4, dureza: 0.9, opacidade: 1, espacamento: 0.08, suavizacao: 0.5, pressaoTamanho: true, pressaoOpacidade: false, tamanhoMinimo: 0.1, curvaPressao: 1.2 } },
  { nome: 'Contorno médio', op: { tamanho: 9, dureza: 0.9, opacidade: 1, espacamento: 0.08, suavizacao: 0.45, pressaoTamanho: true, pressaoOpacidade: false, tamanhoMinimo: 0.2, curvaPressao: 1 } },
  { nome: 'Pintura', op: { tamanho: 28, dureza: 0.85, opacidade: 1, espacamento: 0.1, suavizacao: 0.2, pressaoTamanho: true, pressaoOpacidade: false, tamanhoMinimo: 0.4, curvaPressao: 1 } },
  { nome: 'Sombra macia', op: { tamanho: 60, dureza: 0.1, opacidade: 0.35, espacamento: 0.1, suavizacao: 0.2, pressaoTamanho: false, pressaoOpacidade: true, tamanhoMinimo: 1, curvaPressao: 1 } },
];

function lerPredef(): Predefinicao[] {
  try { return JSON.parse(localStorage.getItem(CHAVE_PREDEF) ?? '[]'); } catch { return []; }
}

export function montarOpcoes(alvo: HTMLElement): void {
  const redesenhar = () => {
    alvo.innerHTML = '';
    const info = LISTA_FERRAMENTAS.find(f => f.nome === estado.ferramenta)!;
    alvo.append(el('div', { class: 'titulo-painel' }, info.titulo, el('span', { class: 'dica' }, info.atalho)));
    alvo.append(conteudo());
  };
  ouvir('ferramenta', redesenhar);
  ouvir('rig', () => { if (estado.ferramenta === 'pivo') redesenhar(); });
  redesenhar();
}

function botoesModoSelecao(): HTMLElement {
  const modos: [ModoSelecao, string][] = [['substituir', 'Substituir'], ['adicionar', 'Somar'], ['subtrair', 'Tirar'], ['intersecao', 'Cruzar']];
  const linha = el('div', { class: 'linha-botoes' });
  for (const [m, r] of modos) {
    linha.append(el('button', { class: estado.modoSelecao === m ? 'ligado' : '', onclick: () => { estado.modoSelecao = m; avisar('ferramenta'); } }, r));
  }
  return el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, 'Modo'), linha,
    el('div', { class: 'dica' }, '<Shift> soma, <Ctrl> tira, <Shift+Ctrl> cruza.'),
    el('div', { class: 'linha-botoes' },
      el('button', { onclick: () => { estado.selecao.selecionarTudo(); avisar('selecao'); } }, 'Tudo'),
      el('button', { onclick: () => { estado.selecao.limpar(); avisar('selecao'); } }, 'Nada'),
      el('button', { onclick: () => { estado.selecao.inverter(); avisar('selecao'); } }, 'Inverter'),
      el('button', { onclick: () => void cmd.crescerSelecao(true) }, 'Crescer…'),
      el('button', { onclick: () => void cmd.crescerSelecao(false) }, 'Encolher…'),
    ),
    el('div', { class: 'linha-botoes' }, el('button', { class: 'botao-peca pequeno', onclick: () => pecaDaRegiaoAtual() }, '✂ Seleção → peça')));
}

function opcoesPincel(op: OpcoesPincel, ehBorracha: boolean): HTMLElement {
  const caixa = el('div');
  // predefinições
  const todas = [...PREDEF_PADRAO, ...lerPredef()];
  const sel = el('select', {}, el('option', { value: '' }, 'Predefinições…'), ...todas.map((p, i) => el('option', { value: String(i) }, p.nome))) as HTMLSelectElement;
  sel.addEventListener('change', () => {
    const p = todas[Number(sel.value)];
    if (!p) return;
    Object.assign(op, p.op);
    avisar('ferramenta');
  });
  const salvar = el('button', { title: 'Guardar os ajustes atuais com um nome', onclick: async () => {
    const nome = await perguntarTexto('Salvar predefinição', 'Nome da predefinição', 'Meu pincel');
    if (!nome) return;
    const lista = lerPredef().filter(p => p.nome !== nome);
    lista.push({ nome, op: { ...op } });
    localStorage.setItem(CHAVE_PREDEF, JSON.stringify(lista));
    mostrarAviso('Predefinição salva.', 'ok');
    avisar('ferramenta');
  } }, 'Salvar');
  if (!ehBorracha) caixa.append(el('div', { class: 'linha-botoes' }, sel, salvar));

  caixa.append(
    controleDeslizante('Tamanho', 1, 400, 1, op.tamanho, v => (op.tamanho = v), 'px'),
    controleDeslizante('Dureza', 0, 100, 1, Math.round(op.dureza * 100), v => (op.dureza = v / 100), '%'),
    controleDeslizante('Opacidade', 1, 100, 1, Math.round(op.opacidade * 100), v => (op.opacidade = v / 100), '%'),
    controleDeslizante('Espaçamento', 2, 100, 1, Math.round(op.espacamento * 100), v => (op.espacamento = v / 100), '%'),
    controleDeslizante('Suavizar traço', 0, 95, 1, Math.round(op.suavizacao * 100), v => (op.suavizacao = v / 100), '%'),
  );
  const grupoPressao = el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, 'Mesa digitalizadora'),
    caixaMarcar('Pressão muda o tamanho', op.pressaoTamanho, v => (op.pressaoTamanho = v)),
    caixaMarcar('Pressão muda a opacidade', op.pressaoOpacidade, v => (op.pressaoOpacidade = v)),
    controleDeslizante('Mínimo', 1, 100, 1, Math.round(op.tamanhoMinimo * 100), v => (op.tamanhoMinimo = v / 100), '%'),
    controleDeslizante('Curva', 0.3, 3, 0.1, op.curvaPressao, v => (op.curvaPressao = v)),
    el('div', { class: 'dica' }, 'Curva < 1: traço engrossa com pouca força. Curva > 1: precisa apertar mais.'),
    testePressao(op),
  );
  caixa.append(grupoPressao);
  return caixa;
}

/** Área de rabisco para testar a pressão da caneta com os ajustes atuais. */
function testePressao(op: OpcoesPincel): HTMLElement {
  const cv = el('canvas', { class: 'teste-pressao', width: 200, height: 90 }) as HTMLCanvasElement;
  const barra = el('div');
  const txt = el('span', { class: 'dica' }, 'Rabisque aqui com a caneta.');
  let ult: { x: number; y: number } | null = null;
  const c = cv.getContext('2d')!;
  const pos = (e: PointerEvent) => {
    const r = cv.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * cv.width, y: ((e.clientY - r.top) / r.height) * cv.height };
  };
  cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); ult = pos(e); });
  cv.addEventListener('pointermove', e => {
    const p = e.pointerType === 'pen' ? e.pressure : e.buttons ? 1 : 0;
    barra.style.width = `${Math.round(p * 100)}%`;
    txt.textContent = `${e.pointerType === 'pen' ? 'Caneta' : e.pointerType === 'mouse' ? 'Mouse' : e.pointerType}: pressão ${p.toFixed(2)}`;
    if (!ult || !e.buttons) return;
    const q = pos(e);
    const pc = Math.pow(Math.max(0.001, p), op.curvaPressao);
    const t = op.pressaoTamanho ? op.tamanhoMinimo + (1 - op.tamanhoMinimo) * pc : 1;
    c.strokeStyle = estado.corFrente;
    c.globalAlpha = op.pressaoOpacidade ? pc : 1;
    c.lineCap = 'round';
    c.lineWidth = Math.max(1, Math.min(40, op.tamanho) * t);
    c.beginPath(); c.moveTo(ult.x, ult.y); c.lineTo(q.x, q.y); c.stroke();
    ult = q;
  });
  cv.addEventListener('pointerup', () => (ult = null));
  return el('div', {}, cv, el('div', { class: 'barra-pressao' }, barra), txt,
    el('div', { class: 'linha-botoes' }, el('button', { onclick: () => c.clearRect(0, 0, cv.width, cv.height) }, 'Limpar teste')));
}

function conteudo(): HTMLElement {
  const f = estado.ferramenta;
  const fer = ctx.ferramentas;
  switch (f) {
    case 'pincel': return opcoesPincel(estado.pincel, false);
    case 'borracha': return opcoesPincel(estado.borracha, true);
    case 'restaurar': {
      const sel = el('select', {}, el('option', { value: 'fonte' }, 'Original sem fundo (recomendado)'), el('option', { value: 'referencia' }, 'Original com fundo branco')) as HTMLSelectElement;
      sel.value = estado.restaurarDe;
      sel.addEventListener('change', () => (estado.restaurarDe = sel.value as 'fonte' | 'referencia'));
      return el('div', {},
        el('div', { class: 'dica' }, 'Pinta com os pixels da imagem original da pose, na camada ativa. Serve para devolver pedaços apagados ou cortados, ou completar uma peça.'),
        el('label', { class: 'campo' }, 'Pegar pixels de', sel),
        opcoesPincel(estado.restaurar, true));
    }
    case 'lapis': return el('div', {}, controleDeslizante('Tamanho', 1, 64, 1, estado.lapisTamanho, v => (estado.lapisTamanho = v), 'px'),
      el('div', { class: 'dica' }, 'Lápis: borda dura, pixel a pixel. Bom para retoques finos.'));
    case 'retangulo': case 'elipse': case 'laco': return botoesModoSelecao();
    case 'varinha': case 'porcor': return el('div', {},
      controleDeslizante('Tolerância', 0, 255, 1, estado.varinha.tolerancia, v => (estado.varinha.tolerancia = v)),
      caixaMarcar('Amostrar tudo que está visível', estado.varinha.amostrarTudo, v => (estado.varinha.amostrarTudo = v)),
      botoesModoSelecao());
    case 'balde': return el('div', {},
      controleDeslizante('Tolerância', 0, 255, 1, estado.balde.tolerancia, v => (estado.balde.tolerancia = v)),
      caixaMarcar('Amostrar tudo que está visível', estado.balde.amostrarTudo, v => (estado.balde.amostrarTudo = v), 'Útil para pintar numa camada abaixo do contorno'),
      caixaMarcar('Preencher a seleção inteira', estado.balde.preencherSelecao, v => (estado.balde.preencherSelecao = v)),
      el('div', { class: 'dica' }, 'Botão direito: pinta com a cor de fundo. Shift+clique: preenche a seleção.'));
    case 'contagotas': return el('div', {},
      caixaMarcar('Amostrar tudo que está visível', estado.contagotas.amostrarTudo, v => (estado.contagotas.amostrarTudo = v)),
      el('div', { class: 'dica' }, 'Clique: cor de frente. Ctrl+clique ou botão direito: cor de fundo.'));
    case 'mover': return el('div', {},
      caixaMarcar('Escolher a camada pelo clique', fer.mover.escolherPeloClique, v => (fer.mover.escolherPeloClique = v)),
      caixaMarcar('Levar junto os filhos (membro inteiro)', fer.mover.moverFilhos, v => (fer.mover.moverFilhos = v)),
      el('div', { class: 'dica' }, 'Arraste para mover a camada ativa (Alt+arraste escolhe a camada sob o mouse). Com seleção, move só os pixels selecionados. Setas: 1 px; Shift+setas: 10 px. Shift trava na horizontal/vertical.'));
    case 'transformar': return opcoesTransformar();
    case 'bezier': return opcoesBezier();
    case 'pivo': return el('div', {},
      el('div', { class: 'dica' }, estado.modoRig
        ? 'Prévia do rig ligada: arraste sobre uma peça para girá-la em volta do pivô (Shift: passos de 15°).'
        : 'Clique para pôr o pivô da camada ativa. Arraste um pivô existente para mudar de lugar. Delete remove.'),
      el('div', { class: 'linha-botoes' },
        el('button', { onclick: () => cmd.pivoNoCentro() }, 'Pivô no centro da peça'),
        el('button', { class: estado.modoRig ? 'ligado' : '', onclick: () => cmd.alternarRig() }, estado.modoRig ? 'Sair da prévia' : 'Prévia do rig')));
    case 'alfinete': return el('div', { class: 'dica' }, 'Clique no desenho para prender um comentário numerado (ex.: "esta mecha balança"). Clique num alfinete para editar ou apagar; arraste para mudar de lugar. A lista fica na aba Notas.');
    case 'zoom': return el('div', { class: 'dica' }, 'Clique aproxima; Ctrl+clique afasta. Também: Ctrl+roda do mouse, tecla 1 (100%), Shift+Ctrl+J (caber).');
  }
  return el('div');
}

function opcoesTransformar(): HTMLElement {
  const t = ctx.ferramentas.transformar;
  const caixa = el('div');
  const desenhar = () => {
    caixa.innerHTML = '';
    const s = t.lerEstado();
    if (!s) {
      caixa.append(el('div', { class: 'dica' }, 'Escolha uma camada com desenho e clique na tela.'),
        el('button', { onclick: () => t.preparar() }, 'Começar na camada ativa'));
      return;
    }
    const esc = Math.round(Math.abs(s.sx) * 100);
    caixa.append(
      controleDeslizante('Escala', 5, 400, 1, esc, v => { t.definirEscala(v); ctx.visao.pedirDesenho(); }, '%'),
      controleDeslizante('Ângulo', -180, 180, 1, Math.round(s.ang), v => { t.definirAngulo(v); ctx.visao.pedirDesenho(); }, '°'),
      el('div', { class: 'linha-botoes' },
        el('button', { onclick: () => { t.espelhar(true); ctx.visao.pedirDesenho(); } }, '⇋ Espelhar H'),
        el('button', { onclick: () => { t.espelhar(false); ctx.visao.pedirDesenho(); } }, '⇵ Espelhar V')),
      el('div', { class: 'linha-botoes' },
        el('button', { class: 'principal', onclick: () => { t.aplicar(); ctx.visao.pedirDesenho(); } }, 'Aplicar (Enter)'),
        el('button', { onclick: () => { t.cancelar(); ctx.visao.pedirDesenho(); } }, 'Cancelar (Esc)')),
      el('div', { class: 'dica' }, 'Arraste dentro: mover. Quadradinhos: escala (cantos mantêm a proporção; Shift libera). Fora da caixa: girar (Shift: 15°).'),
    );
  };
  let agendado = false;
  t.aoMudar = () => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => { agendado = false; if (estado.ferramenta === 'transformar') desenhar(); ctx.visao.pedirDesenho(); });
  };
  desenhar();
  return caixa;
}

function opcoesBezier(): HTMLElement {
  const b = ctx.ferramentas.bezier;
  const caixa = el('div');
  const desenhar = () => {
    caixa.innerHTML = '';
    const c = b.caminhoAtivo();
    const btn = (rot: string, fn: () => void, dica = '', ligado = false) => el('button', { title: dica, class: ligado ? 'ligado' : '', onclick: fn }, rot);
    caixa.append(
      el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, 'Modo'),
        el('div', { class: 'linha-botoes' },
          btn('✎ Desenhar', () => { b.modo = 'desenhar'; desenhar(); }, 'Clique cria nós', b.modo === 'desenhar'),
          btn('⬚ Editar nós', () => { b.terminar(); b.modo = 'editar'; desenhar(); }, 'Arraste nós, alças e linhas', b.modo === 'editar'),
          btn('+ Novo caminho', () => b.novoCaminho()))),
      el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, `Nós selecionados: ${b.selecionados.size}`),
        el('div', { class: 'linha-botoes' },
          btn('◼ Canto', () => b.definirTipo('canto'), 'Alças independentes'),
          btn('● Suave', () => b.definirTipo('suave'), 'Alças alinhadas'),
          btn('◆ Simétrico', () => b.definirTipo('simetrico'), 'Alças alinhadas e iguais')),
        el('div', { class: 'linha-botoes' },
          btn('Arredondar', () => b.arredondar(), 'Cria alças automáticas (sem nada selecionado: todos os nós)'),
          btn('Deixar reto', () => b.deixarReto(), 'Recolhe as alças (sem nada selecionado: todos os nós)')),
        el('div', { class: 'linha-botoes' },
          btn('Segmento reto', () => b.segmentosRetos(true)),
          btn('Segmento curvo', () => b.segmentosRetos(false))),
        el('div', { class: 'linha-botoes' },
          btn('+ Inserir nó', () => b.inserirNos(), 'Entre dois nós vizinhos selecionados'),
          btn('− Apagar nó', () => b.apagarNos()),
          btn(c?.fechado ? 'Abrir' : 'Fechar', () => b.alternarFechado()))),
      el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, 'Caminho → seleção'),
        el('div', { class: 'linha-botoes' },
          btn('Substituir', () => b.paraSelecao('substituir')), btn('Somar', () => b.paraSelecao('adicionar')),
          btn('Tirar', () => b.paraSelecao('subtrair')), btn('Cruzar', () => b.paraSelecao('intersecao'))),
        el('div', { class: 'dica' }, 'Para unir/subtrair regiões: some ou tire vários caminhos na seleção e crie a peça pela seleção.')),
      el('div', { class: 'linha-botoes' }, el('button', { class: 'botao-peca', onclick: () => pecaDaRegiaoAtual() }, '✂ Transformar em peça')),
      el('div', { class: 'dica' },
        'Clique: nó reto · clique-e-arraste: nó curvo · clique no 1º nó: fecha · Enter ou duplo clique: termina. ',
        'Editar: arraste nós, alças (Alt quebra o alinhamento) ou o meio da linha para entortar; duplo clique na linha insere nó; Shift soma à seleção; Ctrl trava o movimento; Delete apaga.'),
    );
  };
  let agendado = false;
  b.aoMudar = () => {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(() => { agendado = false; if (estado.ferramenta === 'bezier') desenhar(); });
  };
  desenhar();
  return caixa;
}
