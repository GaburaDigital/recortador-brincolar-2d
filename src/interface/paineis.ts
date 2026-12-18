// Painéis da direita: Camadas (em cima) e, embaixo, as abas Peça, Notas, Regiões, Rig e Histórico.
// Também a caixa de ferramentas e o seletor de cores da esquerda.

import { estado, poseAtiva, ouvir, avisar, acharCamada, ehAncestral, trocarPose } from '../estado';
import { registrar, desfazer, refazer, listaHistorico, aoMudarHistorico } from '../historico';
import { el, perguntarTexto } from './dialogos';
import { ICONES } from './icones';
import { LISTA_FERRAMENTAS } from '../ferramentas/registro';
import { ctx, escolherFerramenta } from '../contexto';
import * as cmd from './comandos';
import { abrirAnimacoes } from './animacoes';
import { zerarRig } from '../rig';
import type { Camada, TipoCamada } from '../tipos';
import { limitesAlfa } from '../util';
import { iniciarNovaPeca, pecaDaRegiaoAtual } from './assistentePeca';
import { definirCorte, atualizarPecaDoOriginal } from '../pecas';
import { camadasCortadasPor } from '../efetivo';
import { painelRosto } from './painelRosto';
import { editarAlfinete } from '../ferramentas/alfinete';

// ---------- caixa de ferramentas ----------
export function montarCaixaFerramentas(alvo: HTMLElement): void {
  const botoes = new Map<string, HTMLElement>();
  for (const f of LISTA_FERRAMENTAS) {
    const b = el('button', { class: 'ferr', title: `${f.titulo}  (${f.atalho})`, html: ICONES[f.icone], onclick: () => escolherFerramenta(f.nome) });
    botoes.set(f.nome, b);
    alvo.append(b);
  }
  const marcar = () => botoes.forEach((b, n) => b.classList.toggle('ativa', n === estado.ferramenta));
  ouvir('ferramenta', marcar);
  marcar();
}

// ---------- cores ----------
const recentes: string[] = ['#000000', '#ffffff', '#3b2a20', '#f4c7a1', '#e74c3c', '#3498db', '#2ecc71', '#f1c40f'];

export function montarCores(alvo: HTMLElement): void {
  const frente = el('input', { type: 'color', style: 'display:none' }) as HTMLInputElement;
  const fundo = el('input', { type: 'color', style: 'display:none' }) as HTMLInputElement;
  const qFrente = el('div', { class: 'cor-quad cor-frente', title: 'Cor de frente (clique para escolher)', onclick: () => frente.click() });
  const qFundo = el('div', { class: 'cor-quad cor-fundo', title: 'Cor de fundo', onclick: () => fundo.click() });
  const lista = el('div', { class: 'cores-recentes', title: 'Cores recentes (clique usa como cor de frente)' });
  frente.addEventListener('input', () => { estado.corFrente = frente.value; avisar('cores'); });
  frente.addEventListener('change', () => lembrar(estado.corFrente));
  fundo.addEventListener('input', () => { estado.corFundo = fundo.value; avisar('cores'); });
  const lembrar = (c: string) => {
    const i = recentes.indexOf(c);
    if (i >= 0) recentes.splice(i, 1);
    recentes.unshift(c);
    recentes.length = Math.min(recentes.length, 16);
    desenhar();
  };
  const desenhar = () => {
    qFrente.style.background = estado.corFrente;
    qFundo.style.background = estado.corFundo;
    frente.value = estado.corFrente;
    fundo.value = estado.corFundo;
    lista.innerHTML = '';
    for (const c of recentes) lista.append(el('span', { style: `background:${c}`, title: c, onclick: () => { estado.corFrente = c; avisar('cores'); } }));
  };
  alvo.append(
    el('div', { class: 'cores-pilha' }, qFrente, qFundo, frente, fundo),
    el('div', { class: 'cores-botoes' },
      el('button', { title: 'Trocar (X)', onclick: () => trocarCores() }, '⇄'),
      el('button', { title: 'Preto e branco (D)', onclick: () => coresPadrao() }, '■□')),
    lista,
  );
  ouvir('cores', () => { desenhar(); if (!recentes.includes(estado.corFrente)) lembrar(estado.corFrente); });
  desenhar();
}

export function trocarCores(): void { [estado.corFrente, estado.corFundo] = [estado.corFundo, estado.corFrente]; avisar('cores'); }
export function coresPadrao(): void { estado.corFrente = '#000000'; estado.corFundo = '#ffffff'; avisar('cores'); }

// ---------- abas de poses ----------
export function montarAbasPoses(alvo: HTMLElement): void {
  const desenhar = () => {
    alvo.innerHTML = '';
    for (const p of estado.projeto.poses) {
      alvo.append(el('div', { class: 'aba' + (p.id === estado.poseId ? ' ativa' : ''), title: p.comentario || p.nome, onclick: () => { trocarPose(p.id); ctx.visao.pedirDesenho(); } },
        p.nome, el('span', { class: 'qtd' }, `(${p.camadas.length})`)));
    }
    const ativa = acharCamada(estado.camadaId);
    alvo.append(el('div', { class: 'abas-direita' },
      el('button', { class: 'botao-peca', title: 'Contornar uma parte do desenho e transformar em peça (Ctrl+R)', onclick: () => iniciarNovaPeca() }, '✂ Nova peça'),
      el('span', { class: 'chip-camada', title: 'Camada onde as ferramentas de desenho agem' }, 'Camada: ', el('b', {}, ativa ? ativa.nome : '—')),
      el('button', { title: 'Importar imagem para esta pose', onclick: () => void cmd.importarPoses(estado.poseId) }, 'Importar…'),
      el('button', { title: 'Cria uma pose nova espelhada a partir desta', onclick: () => cmd.espelharPoseAtiva() }, 'Espelhar'),
      el('button', { class: estado.verLimpo ? 'ligado' : '', title: 'Ver só o desenho, sem regiões, pivôs e alfinetes (V). No modo limpo, B troca o fundo.', onclick: () => cmd.alternarVerLimpo() }, '👁 Ver limpo'),
      el('button', { title: 'Descrever as animações e rabiscar referências', onclick: () => void abrirAnimacoes() }, '🎬 Animações'),
      el('button', { class: estado.modoRig ? 'ligado' : '', title: 'Testar a montagem girando as peças', onclick: () => cmd.alternarRig() }, estado.modoRig ? '● Prévia do rig' : 'Prévia do rig'),
    ));
  };
  ouvir('pose', desenhar); ouvir('projeto', desenhar); ouvir('estrutura', desenhar); ouvir('rig', desenhar); ouvir('ferramenta', desenhar);
  desenhar();
}

// ---------- camadas ----------
export function montarCamadas(alvo: HTMLElement): void {
  const topo = el('div', { class: 'camadas-topo' });
  const lista = el('div', { class: 'lista-camadas' });
  const botoes = el('div', { class: 'camadas-botoes' },
    el('button', { class: 'botao-peca pequeno', title: 'Assistente de nova peça (Ctrl+R)', onclick: () => iniciarNovaPeca() }, '✂ Peça'),
    el('button', { title: 'Nova camada (Shift+Ctrl+N)', onclick: () => cmd.novaCamada() }, '+ Nova'),
    el('button', { title: 'Importar desenho pronto (PNG transparente)', onclick: () => void cmd.importarDesenhoPronto() }, 'Importar'),
    el('button', { title: 'Duplicar camada (Shift+Ctrl+D)', onclick: () => cmd.duplicar() }, 'Duplicar'),
    el('button', { title: 'Duplicar um membro inteiro (braço, antebraço, mão…) para o lado de trás', onclick: () => void cmd.dialogoDuplicarParaTras() }, 'Membro trás…'),
    el('button', { title: 'Subir', onclick: () => cmd.moverCamada('subir') }, '▲'),
    el('button', { title: 'Descer', onclick: () => cmd.moverCamada('descer') }, '▼'),
    el('button', { title: 'Espelhar na horizontal', onclick: () => cmd.espelhar(true) }, '⇋'),
    el('button', { title: 'Mesclar para baixo', onclick: () => void cmd.mesclarParaBaixo() }, 'Mesclar'),
    el('button', { title: 'Mesclar no pai: cola esta camada na peça-pai (ex.: um pedaço da bochecha na cabeça)', onclick: () => cmd.mesclarNoPai() }, 'No pai'),
    el('button', { title: 'Apagar camada', onclick: () => void cmd.apagarCamada() }, '🗑'),
  );
  alvo.append(topo, lista, botoes);

  const miniaturas = new Map<string, HTMLCanvasElement>();
  let arrastandoId: string | null = null;

  const desenharTopo = () => {
    topo.innerHTML = '';
    const c = acharCamada(estado.camadaId);
    const op = el('input', { type: 'range', min: 0, max: 100, value: Math.round((c?.opacidade ?? 1) * 100), disabled: !c }) as HTMLInputElement;
    let registrou = false;
    op.addEventListener('pointerdown', () => { registrou = false; });
    op.addEventListener('input', () => {
      if (!c) return;
      if (!registrou) { registrar('Opacidade'); registrou = true; }
      c.opacidade = Number(op.value) / 100;
      avisar('documento');
    });
    const trava = el('input', { type: 'checkbox' }) as HTMLInputElement;
    trava.checked = !!c?.travarAlfa;
    trava.disabled = !c;
    trava.addEventListener('change', () => { if (c) { c.travarAlfa = trava.checked; avisar('estrutura'); } });
    topo.append(el('span', {}, 'Opacidade'), op, el('span', {}, 'Travar'), el('label', { title: 'Pintar só onde já existe desenho' }, trava, ' transparência'));
  };

  const linha = (c: Camada): HTMLElement => {
    let mini = miniaturas.get(c.id);
    if (!mini) { mini = el('canvas', { width: 40, height: 32 }) as HTMLCanvasElement; miniaturas.set(c.id, mini); }
    desenharMiniatura(mini, c);
    const pai = c.paiId ? acharCamada(c.paiId) : null;
    const vis = el('div', { class: 'vis' + (c.visivel ? ' on' : ''), title: 'Mostrar/ocultar', html: ICONES.olho, onclick: (e: Event) => {
      e.stopPropagation(); c.visivel = !c.visivel; avisar('estrutura', 'documento');
    } });
    const marcas = el('div', { class: 'marcas' });
    if (c.pivo) marcas.append(el('span', { title: 'Tem pivô', html: ICONES.pivo }));
    if (c.travarAlfa) marcas.append(el('span', { title: 'Transparência travada', html: ICONES.cadeado }));
    if (c.comentario) marcas.append(el('span', { title: c.comentario }, '💬'));
    if (c.cortes.length) marcas.append(el('span', { title: `${c.cortes.length} região(ões) cortada(s) — reversível no painel Peça` }, '✂'));
    const sub = pai ? `↳ filho de ${pai.nome}` : c.tipo === 'base' ? 'base' : c.tipo === 'remendo' ? 'remendo' : '';
    const ln = el('div', { class: 'camada' + (c.id === estado.camadaId ? ' ativa' : ''), draggable: 'true', title: c.comentario || c.nome },
      vis, mini, el('div', { class: 'nome' }, c.nome, sub ? el('span', { class: 'sub' }, sub) : null), marcas);
    ln.addEventListener('click', () => { estado.camadaId = c.id; avisar('estrutura'); ctx.visao.pedirDesenho(); });
    ln.addEventListener('dblclick', async () => {
      const n = await perguntarTexto('Renomear camada', 'Nome', c.nome);
      if (n) { registrar('Renomear camada'); c.nome = n; avisar('estrutura'); }
    });
    // arrastar e soltar para mudar a ordem de desenho
    ln.addEventListener('dragstart', e => { arrastandoId = c.id; ln.classList.add('arrastando'); e.dataTransfer?.setData('text/plain', c.id); });
    ln.addEventListener('dragend', () => { arrastandoId = null; ln.classList.remove('arrastando'); });
    ln.addEventListener('dragover', e => {
      if (!arrastandoId || arrastandoId === c.id) return;
      e.preventDefault();
      const r = ln.getBoundingClientRect();
      const cima = e.clientY < r.top + r.height / 2;
      ln.classList.toggle('alvo-cima', cima); ln.classList.toggle('alvo-baixo', !cima);
    });
    ln.addEventListener('dragleave', () => ln.classList.remove('alvo-cima', 'alvo-baixo'));
    ln.addEventListener('drop', e => {
      e.preventDefault();
      ln.classList.remove('alvo-cima', 'alvo-baixo');
      if (!arrastandoId || arrastandoId === c.id) return;
      const pose = poseAtiva();
      const r = ln.getBoundingClientRect();
      const cima = e.clientY < r.top + r.height / 2;
      const movida = acharCamada(arrastandoId)!;
      const semMovida = pose.camadas.filter(x => x !== movida);
      let idx = semMovida.indexOf(c);
      // a lista mostra o topo primeiro: "acima" na lista = índice maior
      if (cima) idx += 1;
      cmd.reordenarCamada(movida.id, idx);
    });
    return ln;
  };

  const desenhar = () => {
    desenharTopo();
    lista.innerHTML = '';
    const pose = poseAtiva();
    const ids = new Set(pose.camadas.map(c => c.id));
    for (const k of [...miniaturas.keys()]) if (!ids.has(k)) miniaturas.delete(k);
    for (let i = pose.camadas.length - 1; i >= 0; i--) lista.append(linha(pose.camadas[i]));
    if (!pose.camadas.length) lista.append(el('div', { class: 'dica', style: 'padding:10px' }, 'Nenhuma camada. Use Arquivo → Importar poses.'));
  };

  // miniaturas são atualizadas com atraso para não pesar durante o traço
  let tempo = 0;
  const atualizarMiniaturas = () => {
    clearTimeout(tempo);
    tempo = window.setTimeout(() => {
      const pose = poseAtiva();
      for (const c of pose.camadas) { const m = miniaturas.get(c.id); if (m) desenharMiniatura(m, c); }
    }, 350);
  };
  ouvir('estrutura', desenhar); ouvir('pose', desenhar); ouvir('projeto', desenhar);
  ouvir('documento', atualizarMiniaturas);
  desenhar();
}

function desenharMiniatura(m: HTMLCanvasElement, c: Camada): void {
  const x = m.getContext('2d')!;
  x.clearRect(0, 0, m.width, m.height);
  const k = Math.min(m.width / c.canvas.width, m.height / c.canvas.height);
  const l = c.canvas.width * k, a = c.canvas.height * k;
  x.drawImage(c.canvas, (m.width - l) / 2, (m.height - a) / 2, l, a);
}

// ---------- abas de baixo ----------
type NomeAba = 'peca' | 'rosto' | 'notas' | 'regioes' | 'rig' | 'historico';

export function montarAbasBaixo(cabecalho: HTMLElement, corpo: HTMLElement): void {
  let aba: NomeAba = 'peca';
  const titulos: [NomeAba, string][] = [['peca', 'Peça'], ['rosto', 'Rosto'], ['notas', 'Notas'], ['regioes', 'Regiões'], ['rig', 'Rig'], ['historico', 'Histórico']];
  const desenharCab = () => {
    cabecalho.innerHTML = '';
    for (const [n, t] of titulos) cabecalho.append(el('div', { class: 'doca-aba' + (n === aba ? ' ativa' : ''), onclick: () => { aba = n; desenharCab(); desenhar(); } }, t));
  };
  const desenhar = () => {
    // não redesenhar se o usuário está digitando num campo da aba (para não perder o foco)
    const foco = document.activeElement;
    if (foco && corpo.contains(foco) && (foco.tagName === 'TEXTAREA' || (foco.tagName === 'INPUT' && (foco as HTMLInputElement).type === 'text'))) return;
    corpo.innerHTML = '';
    if (aba === 'peca') corpo.append(painelPeca());
    if (aba === 'rosto') corpo.append(painelRosto());
    if (aba === 'notas') corpo.append(painelNotas());
    if (aba === 'regioes') corpo.append(painelRegioes());
    if (aba === 'rig') corpo.append(painelRig());
    if (aba === 'historico') corpo.append(painelHistorico());
  };
  ouvir('estrutura', desenhar); ouvir('pose', desenhar); ouvir('projeto', desenhar); ouvir('caminhos', () => { if (aba === 'regioes') desenhar(); });
  ouvir('rig', () => { if (aba === 'rig' || aba === 'peca') desenhar(); });
  let atraso = 0;
  ouvir('documento', () => { if (aba !== 'rosto') return; clearTimeout(atraso); atraso = window.setTimeout(desenhar, 400); });
  aoMudarHistorico(() => { if (aba === 'historico') desenhar(); });
  desenharCab();
  desenhar();
  (window as unknown as { abrirAba: (n: NomeAba) => void }).abrirAba = (n: NomeAba) => { aba = n; desenharCab(); desenhar(); };
}

function painelPeca(): HTMLElement {
  const c = acharCamada(estado.camadaId);
  if (!c) return el('div', { class: 'dica' }, 'Escolha uma camada para ver as propriedades da peça.');
  cmd.listaDeNomes();
  const pose = poseAtiva();
  const nome = el('input', { type: 'text', list: 'nomes-sugeridos', value: c.nome }) as HTMLInputElement;
  nome.addEventListener('change', () => { if (nome.value.trim()) { registrar('Renomear'); c.nome = nome.value.trim(); avisar('estrutura'); } });
  const tipos: [TipoCamada, string][] = [['base', 'Base / corpo'], ['peca', 'Peça'], ['desenho', 'Desenho'], ['importada', 'Importada'], ['remendo', 'Remendo']];
  const tipo = el('select', {}, ...tipos.map(([v, r]) => el('option', { value: v }, r))) as HTMLSelectElement;
  tipo.value = c.tipo;
  tipo.addEventListener('change', () => { c.tipo = tipo.value as TipoCamada; avisar('estrutura'); });
  // pai: qualquer camada que não seja ela mesma nem uma descendente
  const opcoes = [...pose.camadas].reverse().filter(o => o.id !== c.id && !ehAncestral(c.id, o.id));
  const pai = el('select', {}, el('option', { value: '' }, '(nenhum — peça raiz)'), ...opcoes.map(o => el('option', { value: o.id }, o.nome))) as HTMLSelectElement;
  pai.value = c.paiId ?? '';
  pai.addEventListener('change', () => cmd.definirPai(c.id, pai.value || null));
  const px = el('input', { type: 'number', class: 'num', value: c.pivo ? Math.round(c.pivo.x) : '', placeholder: 'x' }) as HTMLInputElement;
  const py = el('input', { type: 'number', class: 'num', value: c.pivo ? Math.round(c.pivo.y) : '', placeholder: 'y' }) as HTMLInputElement;
  const mudarPivo = () => {
    if (px.value === '' || py.value === '') return;
    registrar('Pivô');
    c.pivo = { x: Number(px.value), y: Number(py.value) };
    avisar('rig', 'documento');
  };
  px.addEventListener('change', mudarPivo); py.addEventListener('change', mudarPivo);
  const com = el('textarea', { placeholder: 'Comentário da peça (ex.: "o cabelo balança devagar", "trocar cor do laço")' }) as HTMLTextAreaElement;
  com.value = c.comentario;
  com.addEventListener('change', () => { c.comentario = com.value; avisar('estrutura'); });
  const filhos = pose.camadas.filter(f => f.paiId === c.id).map(f => f.nome);
  const lim = limitesAlfa(c.canvas);
  const secaoRegiao = secaoCortes(c);
  return el('div', {},
    el('label', { class: 'campo' }, 'Nome', nome),
    secaoRegiao,
    el('label', { class: 'campo' }, 'Tipo', tipo),
    el('label', { class: 'campo' }, 'Pai (hierarquia, independente da ordem de desenho)', pai),
    filhos.length ? el('div', { class: 'dica' }, 'Filhos: ' + filhos.join(', ')) : null,
    el('div', { class: 'campo' }, 'Pivô (centro de rotação)',
      el('div', { class: 'linha-botoes' }, px, py,
        el('button', { onclick: () => escolherFerramenta('pivo') }, 'Marcar na tela'),
        el('button', { onclick: () => cmd.pivoNoCentro() }, 'Centro'),
        el('button', { onclick: () => { registrar('Remover pivô'); c.pivo = null; avisar('rig', 'estrutura', 'documento'); } }, 'Remover'))),
    el('label', { class: 'campo' }, 'Comentário', com),
    lim ? el('div', { class: 'dica' }, `Tamanho do desenho: ${lim.l} × ${lim.a} px (em x=${lim.x}, y=${lim.y})`) : el('div', { class: 'dica' }, 'Camada vazia.'),
  );
}

/** Região de origem da peça e cortes (ligar/desligar sem perder nada). */
function secaoCortes(c: Camada): HTMLElement | null {
  const pose = poseAtiva();
  const grupo = el('div', { class: 'grupo' });
  const regiao = c.regiao ? pose.caminhos.find(k => k.id === c.regiao!.caminhoId) : null;
  if (c.regiao && regiao) {
    grupo.append(el('span', { class: 'rot-grupo' }, `✂ Região: ${regiao.nome}`));
    // em quais camadas esta região está cortada (bases, desenhos e qualquer uma que já tenha o corte)
    const candidatas = [...pose.camadas].reverse().filter(o => o.id !== c.id && ((o.tipo !== 'peca' && o.visivel) || o.cortes.includes(regiao.id)));
    for (const o of candidatas) {
      const cb = el('input', { type: 'checkbox' }) as HTMLInputElement;
      cb.checked = o.cortes.includes(regiao.id);
      cb.addEventListener('change', () => definirCorte(o, regiao.id, cb.checked));
      grupo.append(el('label', { class: 'marcar' }, cb, ` cortar de "${o.nome}"`));
    }
    grupo.append(
      el('div', { class: 'linha-botoes' },
        el('button', { title: 'Mostra o contorno para arrastar os pontos', onclick: () => {
          estado.caminhoId = regiao.id; escolherFerramenta('bezier'); ctx.ferramentas.bezier.modo = 'editar'; avisar('caminhos'); ctx.ferramentas.bezier.aoMudar?.();
        } }, 'Editar contorno'),
        el('button', { title: 'Refaz os pixels da peça a partir do original com o contorno atual (substitui pinturas feitas nela)', onclick: () => atualizarPecaDoOriginal(c) }, 'Recortar de novo do original')),
      el('div', { class: 'dica' }, 'Desmarcar devolve o pedaço ao corpo. Mexer no contorno muda o corte na hora; para a peça acompanhar, use "Recortar de novo".'),
    );
  } else if (c.regiao) {
    grupo.append(el('div', { class: 'dica' }, 'A região desta peça foi apagada.'));
  }
  // cortes que esta camada recebeu
  if (c.cortes.length) {
    grupo.append(el('span', { class: 'rot-grupo' }, 'Partes cortadas desta camada'));
    for (const id of c.cortes) {
      const k = pose.caminhos.find(x => x.id === id);
      const cb = el('input', { type: 'checkbox' }) as HTMLInputElement;
      cb.checked = true;
      cb.addEventListener('change', () => definirCorte(c, id, cb.checked));
      grupo.append(el('label', { class: 'marcar' }, cb, ` ${k ? k.nome : '(região apagada)'}`));
    }
    grupo.append(el('div', { class: 'dica' }, 'Desmarque para devolver o pedaço (nada foi apagado de verdade).'));
  }
  grupo.append(el('div', { class: 'linha-botoes' },
    el('button', { title: 'Pincel que pinta com os pixels do original (Y)', onclick: () => escolherFerramenta('restaurar') }, '↺ Pincel Restaurar'),
    el('button', { title: 'Copia o original para dentro da seleção, nesta camada', onclick: () => cmd.trazerDoOriginalNaSelecao() }, 'Original na seleção')));
  return grupo;
}

function painelNotas(): HTMLElement {
  const p = poseAtiva();
  const nome = el('input', { type: 'text', value: estado.projeto.nome }) as HTMLInputElement;
  nome.addEventListener('change', () => { estado.projeto.nome = nome.value.trim() || 'Personagem'; avisar('projeto'); });
  const comPers = el('textarea', { placeholder: 'Sobre o personagem: como ele se move, personalidade, o que é importante preservar…' }) as HTMLTextAreaElement;
  comPers.value = estado.projeto.comentario;
  comPers.addEventListener('change', () => { estado.projeto.comentario = comPers.value; avisar('projeto'); });
  const comPose = el('textarea', { placeholder: `Sobre a pose "${p.nome}": contexto, cuidados, peças especiais…` }) as HTMLTextAreaElement;
  comPose.value = p.comentario;
  comPose.addEventListener('change', () => { p.comentario = comPose.value; avisar('pose'); });
  return el('div', {},
    el('label', { class: 'campo' }, 'Nome do personagem', nome),
    el('label', { class: 'campo' }, 'Comentário do personagem', comPers),
    el('label', { class: 'campo' }, `Comentário da pose (${p.nome})`, comPose),
    el('div', { class: 'rot-grupo', style: 'margin-top:8px' }, `📍 Alfinetes desta pose (${p.alfinetes.length})`),
    p.alfinetes.length
      ? el('ul', { class: 'lista-simples' }, ...p.alfinetes.map(a => {
          const li = el('li', { title: 'Clique para editar' }, el('span', {}, `${a.n}. ${a.texto || '(sem texto)'}`));
          li.addEventListener('click', () => void editarAlfinete(a));
          return li;
        }))
      : el('div', { class: 'dica' }, 'Use a ferramenta Alfinete (K) para prender um comentário num ponto do desenho.'),
    el('div', { class: 'linha-botoes' },
      el('button', { onclick: () => escolherFerramenta('alfinete') }, '📍 Pôr alfinete'),
      el('button', { onclick: () => void abrirAnimacoes() }, '🎬 Animações do personagem…')),
  );
}

function painelRegioes(): HTMLElement {
  const pose = poseAtiva();
  const lista = el('ul', { class: 'lista-simples' });
  for (const c of pose.caminhos) {
    const peca = pose.camadas.find(x => x.regiao?.caminhoId === c.id);
    const cortadas = camadasCortadasPor(c.id, pose).length;
    const info = `${c.nos.length} nós${c.fechado ? '' : ' · aberto'}${peca ? ' · peça' : ''}${cortadas ? ` · ✂${cortadas}` : ''}`;
    const li = el('li', { class: c.id === estado.caminhoId ? 'ativa' : '' },
      el('span', {}, c.nome), el('span', { class: 'dica', style: 'margin:0;color:inherit' }, info));
    li.addEventListener('click', () => { estado.caminhoId = c.id; escolherFerramenta('bezier'); ctx.ferramentas.bezier.modo = 'editar'; avisar('caminhos'); ctx.ferramentas.bezier.aoMudar?.(); ctx.visao.pedirDesenho(); });
    li.addEventListener('dblclick', async () => {
      const n = await perguntarTexto('Renomear região', 'Nome', c.nome);
      if (n) { registrar('Renomear região'); c.nome = n; avisar('caminhos'); }
    });
    lista.append(li);
  }
  const ativo = pose.caminhos.find(c => c.id === estado.caminhoId);
  return el('div', {},
    pose.caminhos.length ? lista : el('div', { class: 'dica' }, 'Nenhuma região. Use a caneta Bézier (B) para contornar uma parte do desenho.'),
    el('div', { class: 'linha-botoes' },
      el('button', { class: 'botao-peca pequeno', onclick: () => iniciarNovaPeca() }, '✂ Nova peça'),
      el('button', { disabled: !ativo, onclick: async () => {
        if (!ativo) return;
        const n = await perguntarTexto('Renomear região', 'Nome', ativo.nome);
        if (n) { registrar('Renomear região'); ativo.nome = n; avisar('caminhos'); }
      } }, 'Renomear'),
      el('button', { disabled: !ativo, onclick: () => {
        if (!ativo) return;
        registrar('Duplicar região');
        const copia = JSON.parse(JSON.stringify(ativo));
        copia.id = ativo.id + '_c' + Date.now().toString(36);
        copia.nome = ativo.nome + ' cópia';
        pose.caminhos.push(copia);
        estado.caminhoId = copia.id;
        avisar('caminhos');
      } }, 'Duplicar'),
      el('button', { disabled: !ativo, onclick: () => {
        if (!ativo) return;
        registrar('Apagar região');
        pose.caminhos = pose.caminhos.filter(c => c !== ativo);
        // o corte some junto (o pedaço volta para o corpo); a peça continua existindo
        for (const cam of pose.camadas) cam.cortes = cam.cortes.filter(id => id !== ativo.id);
        estado.caminhoId = null;
        avisar('caminhos');
        ctx.visao.pedirDesenho();
      } }, 'Apagar')),
    el('div', { class: 'linha-botoes' },
      el('button', { disabled: !ativo, onclick: () => ctx.ferramentas.bezier.paraSelecao('substituir') }, '→ Seleção'),
      el('button', { class: 'principal', disabled: !ativo, onclick: () => pecaDaRegiaoAtual() }, '→ Peça…')),
    el('div', { class: 'dica' }, 'Duplo clique no nome para renomear. As regiões ficam salvas e podem ser reaproveitadas.'),
  );
}

// balanço automático para testar o rig
let balanco = 0;
let amplitude = 15;

function painelRig(): HTMLElement {
  const pose = poseAtiva();
  const raiz = el('ul', { class: 'arvore arvore-raiz' });
  const montar = (pai: string | null, ul: HTMLElement, profundidade: number) => {
    // ordem: como na lista de camadas (topo primeiro)
    for (const c of [...pose.camadas].reverse()) {
      if (c.paiId !== pai) continue;
      if (pai === null && c.paiId && acharCamada(c.paiId)) continue;
      const li = el('li', { class: 'no-rig' });
      const cab = el('div', { class: 'cab' + (c.id === estado.camadaId ? ' ativa' : ''), onclick: () => { estado.camadaId = c.id; avisar('estrutura'); ctx.visao.pedirDesenho(); } },
        el('span', {}, (profundidade ? '└ ' : '') + c.nome), c.pivo ? null : el('span', { class: 'sem-pivo' }, 'sem pivô'));
      li.append(cab);
      if (c.pivo && estado.modoRig) {
        const sl = el('input', { type: 'range', min: -180, max: 180, value: c.rotacaoTeste }) as HTMLInputElement;
        sl.addEventListener('input', () => { c.rotacaoTeste = Number(sl.value); ctx.visao.pedirDesenho(); });
        li.append(sl);
      }
      const sub = el('ul', { class: 'arvore' });
      montar(c.id, sub, profundidade + 1);
      if (sub.childElementCount) li.append(sub);
      ul.append(li);
    }
  };
  montar(null, raiz, 0);
  const amp = el('input', { type: 'range', min: 2, max: 45, value: amplitude }) as HTMLInputElement;
  amp.addEventListener('input', () => (amplitude = Number(amp.value)));
  return el('div', {},
    el('div', { class: 'linha-botoes' },
      el('button', { class: estado.modoRig ? 'ligado' : '', onclick: () => cmd.alternarRig() }, estado.modoRig ? '● Prévia ligada' : 'Ligar prévia'),
      el('button', { disabled: !estado.modoRig, onclick: () => { zerarRig(pose); ctx.visao.pedirDesenho(); avisar('rig'); } }, 'Zerar'),
      el('button', { disabled: !estado.modoRig, class: balanco ? 'ligado' : '', onclick: () => alternarBalanco() }, balanco ? 'Parar balanço' : 'Balançar tudo')),
    estado.modoRig ? el('div', { class: 'deslizante' }, el('span', { class: 'rot' }, 'Amplitude'), amp, el('span'), el('span')) : null,
    el('div', { class: 'dica' }, estado.modoRig
      ? 'Arraste uma peça na tela (ferramenta Pivô) ou use os sliders. Filhos acompanham o pai.'
      : 'Hierarquia de peças (quem carrega quem). Ligue a prévia para testar giros.'),
    pose.camadas.length ? raiz : el('div', { class: 'dica' }, 'Sem camadas.'),
  );
}

function alternarBalanco(): void {
  if (balanco) { cancelAnimationFrame(balanco); balanco = 0; zerarRig(poseAtiva()); avisar('rig'); ctx.visao.pedirDesenho(); return; }
  const t0 = performance.now();
  const passo = () => {
    if (!estado.modoRig) { balanco = 0; avisar('rig'); return; }
    const t = (performance.now() - t0) / 1000;
    poseAtiva().camadas.forEach((c, i) => { if (c.pivo && c.paiId) c.rotacaoTeste = amplitude * Math.sin(t * 2.2 + i * 0.7); });
    ctx.visao.pedirDesenho();
    balanco = requestAnimationFrame(passo);
  };
  balanco = requestAnimationFrame(passo);
  avisar('rig');
}

function painelHistorico(): HTMLElement {
  const h = listaHistorico();
  const lista = el('ul', { class: 'lista-simples' });
  lista.append(el('li', { class: 'futuro' }, '— início —'));
  h.desfazer.forEach(d => lista.append(el('li', {}, d)));
  if (h.desfazer.length) lista.lastElementChild?.classList.add('ativa');
  [...h.refazer].reverse().forEach(d => lista.append(el('li', { class: 'futuro' }, d)));
  return el('div', {},
    el('div', { class: 'linha-botoes' },
      el('button', { disabled: !h.desfazer.length, onclick: () => desfazer() }, '↶ Desfazer'),
      el('button', { disabled: !h.refazer.length, onclick: () => refazer() }, '↷ Refazer')),
    lista,
    el('div', { class: 'dica' }, 'Guarda os últimos 20 passos.'));
}
