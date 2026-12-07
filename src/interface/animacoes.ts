// Janela "Animações do personagem": lista de animações (padrão idle, comemorar, errar, andar),
// cada uma com nome, duração estimada, poses, comentário detalhado e rabiscos de referência por cima da pose.

import { estado, avisar } from '../estado';
import type { Animacao, Rabisco } from '../tipos';
import { el, abrirDialogo, perguntarTexto, confirmar } from './dialogos';
import { criarCanvas, ctx2d, novoId } from '../util';
import { compostoVisivel } from '../ferramentas/comum';

export const ANIMACOES_SUGERIDAS = ['idle', 'comemorar', 'errar', 'andar', 'flutuar', 'voar', 'pular', 'falar', 'acenar', 'pensar', 'surpresa', 'dormir'];
const TAM_RABISCO = 512;

export function garantirAnimacoesPadrao(): void {
  if (estado.projeto.animacoes.length) return;
  const poses = estado.projeto.poses.map(p => p.id);
  const padrao: [string, number, string][] = [
    ['idle', 2, 'Parado, respirando. Loop.'],
    ['comemorar', 1.5, ''],
    ['errar', 1.2, ''],
    ['andar', 1, 'Ciclo de caminhada. Loop.'],
  ];
  estado.projeto.animacoes = padrao.map(([nome, duracao, comentario]) => ({ id: novoId('anim'), nome, duracao, comentario, poses: [...poses], rabiscos: [] }));
}

export async function abrirAnimacoes(): Promise<void> {
  garantirAnimacoesPadrao();
  let atual: Animacao | null = estado.projeto.animacoes[0] ?? null;
  const lista = el('ul', { class: 'lista-simples lista-animacoes' });
  const editor = el('div', { class: 'editor-animacao' });

  const desenharLista = () => {
    lista.innerHTML = '';
    for (const a of estado.projeto.animacoes) {
      const li = el('li', { class: a === atual ? 'ativa' : '' }, el('span', {}, a.nome), el('span', { class: 'dica', style: 'margin:0;color:inherit' }, `${a.duracao}s${a.rabiscos.length ? ` · ✎${a.rabiscos.length}` : ''}`));
      li.addEventListener('click', () => { atual = a; desenharLista(); desenharEditor(); });
      lista.append(li);
    }
  };

  const desenharEditor = () => {
    editor.innerHTML = '';
    if (!atual) { editor.append(el('div', { class: 'dica' }, 'Nenhuma animação. Clique em "+ Animação".')); return; }
    const a = atual;
    const nome = el('input', { type: 'text', value: a.nome, list: 'animacoes-sugeridas' }) as HTMLInputElement;
    nome.addEventListener('change', () => { a.nome = nome.value.trim() || a.nome; desenharLista(); });
    const dur = el('input', { type: 'number', min: 0.1, max: 60, step: 0.1, value: a.duracao, class: 'num' }) as HTMLInputElement;
    dur.addEventListener('change', () => { a.duracao = Math.max(0.1, Number(dur.value) || 1); desenharLista(); });
    const poses = el('div', { class: 'linha-botoes' }, ...estado.projeto.poses.map(p => {
      const cb = el('input', { type: 'checkbox' }) as HTMLInputElement;
      cb.checked = a.poses.includes(p.id);
      cb.addEventListener('change', () => { a.poses = cb.checked ? [...new Set([...a.poses, p.id])] : a.poses.filter(x => x !== p.id); });
      return el('label', { class: 'marcar', style: 'margin-right:10px' }, cb, ' ', p.nome);
    }));
    const com = el('textarea', { rows: 9, placeholder: 'Descreva com detalhes: o que o personagem faz, ritmo, exageros, o que NÃO pode acontecer, como começa e termina, se é loop, emoção dos olhos e da boca em cada momento…' }) as HTMLTextAreaElement;
    com.value = a.comentario;
    com.addEventListener('input', () => (a.comentario = com.value));
    const rabiscos = el('div', { class: 'rabiscos' });
    const desenharRabiscos = () => {
      rabiscos.innerHTML = '';
      for (const r of a.rabiscos) rabiscos.append(cartaoRabisco(a, r, () => { desenharRabiscos(); desenharLista(); }));
    };
    desenharRabiscos();
    editor.append(
      el('div', { class: 'linha-campos' },
        el('label', { class: 'campo', style: 'flex:2' }, 'Nome', nome),
        el('label', { class: 'campo', style: 'flex:1' }, 'Duração estimada (s)', dur)),
      el('div', { class: 'campo' }, 'Poses em que a animação deve existir', poses),
      el('label', { class: 'campo' }, 'Descrição detalhada', com),
      el('div', { class: 'titulo-painel' }, 'Rabiscos de referência',
        el('button', { onclick: () => {
          a.rabiscos.push({ id: novoId('rab'), poseId: a.poses[0] ?? estado.projeto.poses[0].id, canvas: criarCanvas(TAM_RABISCO, TAM_RABISCO), legenda: '' });
          desenharRabiscos(); desenharLista();
        } }, '+ Rabisco')),
      rabiscos,
      el('div', { class: 'linha-botoes' }, el('button', { onclick: async () => {
        if (!(await confirmar('Apagar animação', `Apagar "${a.nome}" e os rabiscos dela?`, 'Apagar'))) return;
        estado.projeto.animacoes = estado.projeto.animacoes.filter(x => x !== a);
        atual = estado.projeto.animacoes[0] ?? null;
        desenharLista(); desenharEditor();
      } }, '🗑 Apagar esta animação')),
    );
  };

  const adicionar = async () => {
    const n = await perguntarTexto('Nova animação', 'Nome (ex.: flutuar, voar, acenar)', '');
    if (!n) return;
    const nova: Animacao = { id: novoId('anim'), nome: n, duracao: 1.5, comentario: '', poses: estado.projeto.poses.map(p => p.id), rabiscos: [] };
    estado.projeto.animacoes.push(nova);
    atual = nova;
    desenharLista(); desenharEditor();
  };

  const sugestoes = el('datalist', { id: 'animacoes-sugeridas' }, ...ANIMACOES_SUGERIDAS.map(n => el('option', { value: n })));
  desenharLista();
  desenharEditor();
  const corpo = el('div', { class: 'janela-animacoes' },
    sugestoes,
    el('div', { class: 'coluna-lista' }, lista, el('div', { class: 'linha-botoes' }, el('button', { onclick: () => void adicionar() }, '+ Animação'))),
    editor);
  await abrirDialogo(`🎬 Animações — ${estado.projeto.nome}`, corpo, [{ rotulo: 'Fechar', valor: 'ok', principal: true }], 1040);
  avisar('projeto');
}

/** Um rabisco: desenho livre por cima da pose (mostrada clarinha ao fundo). */
function cartaoRabisco(a: Animacao, r: Rabisco, aoMudar: () => void): HTMLElement {
  const fundo = el('canvas', { width: TAM_RABISCO, height: TAM_RABISCO, class: 'rabisco-fundo' }) as HTMLCanvasElement;
  const tela = r.canvas;
  tela.className = 'rabisco-tela';
  const desenharFundo = () => {
    const pose = estado.projeto.poses.find(p => p.id === r.poseId) ?? estado.projeto.poses[0];
    const x = ctx2d(fundo);
    x.clearRect(0, 0, TAM_RABISCO, TAM_RABISCO);
    x.fillStyle = '#fff'; x.fillRect(0, 0, TAM_RABISCO, TAM_RABISCO);
    x.globalAlpha = 0.35;
    x.drawImage(compostoVisivel(pose), 0, 0, TAM_RABISCO, TAM_RABISCO);
    x.globalAlpha = 1;
  };
  desenharFundo();
  let cor = '#e53935', larg = 5, apagar = false;
  let ult: { x: number; y: number } | null = null;
  const pos = (e: PointerEvent) => {
    const b = tela.getBoundingClientRect();
    return { x: ((e.clientX - b.left) / b.width) * TAM_RABISCO, y: ((e.clientY - b.top) / b.height) * TAM_RABISCO };
  };
  tela.onpointerdown = e => { tela.setPointerCapture(e.pointerId); ult = pos(e); };
  tela.onpointermove = e => {
    if (!ult || !e.buttons) return;
    const p = pos(e);
    const x = ctx2d(tela);
    const pressao = e.pointerType === 'pen' ? Math.max(0.2, e.pressure) : 1;
    x.globalCompositeOperation = apagar ? 'destination-out' : 'source-over';
    x.strokeStyle = cor; x.lineCap = 'round'; x.lineJoin = 'round';
    x.lineWidth = (apagar ? larg * 3 : larg) * pressao;
    x.beginPath(); x.moveTo(ult.x, ult.y); x.lineTo(p.x, p.y); x.stroke();
    x.globalCompositeOperation = 'source-over';
    ult = p;
  };
  tela.onpointerup = () => (ult = null);

  const selPose = el('select', {}, ...estado.projeto.poses.map(p => el('option', { value: p.id }, p.nome))) as HTMLSelectElement;
  selPose.value = r.poseId;
  selPose.addEventListener('change', () => { r.poseId = selPose.value; desenharFundo(); });
  const cores = ['#e53935', '#1e88e5', '#43a047', '#000000'];
  const botoesCor = cores.map(c => el('button', { class: 'cor-rabisco', style: `background:${c}`, title: c, onclick: () => { cor = c; apagar = false; } }));
  const legenda = el('input', { type: 'text', value: r.legenda, placeholder: 'Legenda (ex.: "pose-chave 2: braços para cima")', style: 'width:100%' }) as HTMLInputElement;
  legenda.addEventListener('input', () => (r.legenda = legenda.value));
  return el('div', { class: 'cartao-rabisco' },
    el('div', { class: 'rabisco-pilha' }, fundo, tela),
    el('div', { class: 'rabisco-ferramentas' },
      el('label', { class: 'campo' }, 'Pose de fundo', selPose),
      el('div', { class: 'linha-botoes' }, ...botoesCor),
      el('div', { class: 'linha-botoes' },
        el('button', { onclick: () => { larg = 3; apagar = false; } }, 'Fino'),
        el('button', { onclick: () => { larg = 6; apagar = false; } }, 'Médio'),
        el('button', { onclick: () => { larg = 12; apagar = false; } }, 'Grosso'),
        el('button', { onclick: () => (apagar = true) }, 'Borracha')),
      el('div', { class: 'linha-botoes' },
        el('button', { onclick: () => ctx2d(tela).clearRect(0, 0, TAM_RABISCO, TAM_RABISCO) }, 'Limpar'),
        el('button', { onclick: () => { a.rabiscos = a.rabiscos.filter(x => x !== r); aoMudar(); } }, '🗑 Apagar rabisco')),
      legenda),
  );
}
