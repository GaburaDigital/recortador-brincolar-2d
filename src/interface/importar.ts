// Diálogo de importação: mostra o ORIGINAL e o AUTOMÁTICO (fundo removido) lado a lado,
// com ajuste de tolerância/suavização, padronização de tamanho e escolha da pose de destino.

import { el, abrirDialogo, controleDeslizante, caixaMarcar } from './dialogos';
import { removerFundo, padronizar, encaixarSemEscala, OPCOES_FUNDO_PADRAO, PADRONIZAR_PADRAO, type OpcoesFundo, type OpcoesPadronizar } from '../fundo';
import { estado } from '../estado';
import { criarCanvas, ctx2d, limitesAlfa } from '../util';

export interface ResultadoImportacao {
  canvas: HTMLCanvasElement;       // imagem final (já no tamanho da pose)
  original: HTMLCanvasElement;     // original no mesmo enquadramento (para guardar como referência)
  poseId: string;
  manterOriginal: boolean;
  substituir: boolean;
}

/** Tenta adivinhar a pose pelo nome do arquivo (ex.: CAPIRELLA_LADO.png). */
export function adivinharPose(nomeArquivo: string): string {
  const n = nomeArquivo.toLowerCase();
  if (/costa/.test(n)) return 'costa';
  if (/lado|perfil/.test(n)) return 'lado';
  return 'frente';
}

// guardamos os últimos ajustes para a próxima imagem do mesmo personagem
let ultimoFundo: OpcoesFundo = { ...OPCOES_FUNDO_PADRAO };
let ultimoPadrao: OpcoesPadronizar = { ...PADRONIZAR_PADRAO };

export async function dialogoImportar(fonte: HTMLCanvasElement, titulo: string, modo: 'pose' | 'camada', poseSugerida = 'frente'):
  Promise<ResultadoImportacao | null> {
  // imagens enormes (ex.: 4500 px) são reduzidas antes: o documento tem 1024 px e assim os ajustes ficam rápidos
  if (modo === 'pose' && Math.max(fonte.width, fonte.height) > 2048) {
    const k = 2048 / Math.max(fonte.width, fonte.height);
    const menor = criarCanvas(fonte.width * k, fonte.height * k);
    const mc = ctx2d(menor);
    mc.imageSmoothingQuality = 'high';
    mc.drawImage(fonte, 0, 0, menor.width, menor.height);
    fonte = menor;
  }
  const fundoOp: OpcoesFundo = { ...ultimoFundo };
  const padOp: OpcoesPadronizar = { ...ultimoPadrao, ativo: modo === 'pose' ? ultimoPadrao.ativo : false };
  let poseId = poseSugerida;
  let manterOriginal = true;
  let substituir = true;
  let zoom = 0; // 0 = caber na caixa
  let fundoVisual = 'xadrez';

  const cvOriginal = criarCanvas(1, 1);
  const cvAuto = criarCanvas(1, 1);
  const caixaOrig = el('div', { class: 'previa fundo-xadrez' }, cvOriginal);
  const caixaAuto = el('div', { class: 'previa fundo-xadrez' }, cvAuto);
  const infoAuto = el('span', { class: 'dica' });

  // rolagem sincronizada das duas prévias (para comparar detalhes no zoom)
  let sincronizando = false;
  const sinc = (a: HTMLElement, b: HTMLElement) => a.addEventListener('scroll', () => {
    if (sincronizando) return;
    sincronizando = true;
    b.scrollLeft = a.scrollLeft; b.scrollTop = a.scrollTop;
    requestAnimationFrame(() => (sincronizando = false));
  });
  sinc(caixaOrig, caixaAuto); sinc(caixaAuto, caixaOrig);

  let resultadoAuto: HTMLCanvasElement = fonte;
  let resultadoOrig: HTMLCanvasElement = fonte;

  const enquadrar = (c: HTMLCanvasElement): HTMLCanvasElement => {
    if (modo === 'camada') return c;
    return padOp.ativo ? padronizar(c, padOp) : encaixarSemEscala(c, padOp.tamanhoDoc);
  };

  const mostrar = (destino: HTMLCanvasElement, img: HTMLCanvasElement, caixa: HTMLElement) => {
    destino.width = img.width; destino.height = img.height;
    ctx2d(destino).drawImage(img, 0, 0);
    const largura = caixa.clientWidth || 380;
    const escala = zoom === 0 ? Math.min((largura - 4) / img.width, (378) / img.height) : zoom;
    destino.style.width = img.width * escala + 'px';
    destino.style.height = img.height * escala + 'px';
    destino.style.imageRendering = escala >= 2 ? 'pixelated' : 'auto';
  };

  let pendente = 0;
  const atualizar = () => {
    clearTimeout(pendente);
    pendente = window.setTimeout(() => {
      const r = removerFundo(fonte, fundoOp);
      infoAuto.textContent = r.jaTransparente ? 'Esta imagem já tem fundo transparente: nada foi removido.' : '';
      // o original também passa pela mesma padronização, usando o recorte do automático como guia
      resultadoAuto = enquadrar(r.canvas);
      resultadoOrig = modo === 'pose' && padOp.ativo ? enquadrarIgual(fonte, r.canvas) : enquadrar(fonte);
      mostrar(cvOriginal, resultadoOrig, caixaOrig);
      mostrar(cvAuto, resultadoAuto, caixaAuto);
    }, 120);
  };

  /** Aplica no original o mesmo corte/escala calculado para a versão sem fundo. */
  const enquadrarIgual = (orig: HTMLCanvasElement, semFundo: HTMLCanvasElement): HTMLCanvasElement => {
    const T = padOp.tamanhoDoc;
    const guia = padronizar(semFundo, padOp);
    // descobrimos a transformação comparando os limites antes/depois
    const limA = limitesAlfa(semFundo, 8), limB = limitesAlfa(guia, 8);
    const saida = criarCanvas(T, T);
    if (!limA || !limB) return saida;
    const esc = limB.l / limA.l;
    const c = ctx2d(saida);
    c.imageSmoothingQuality = 'high';
    c.drawImage(orig, limB.x - limA.x * esc, limB.y - limA.y * esc, orig.width * esc, orig.height * esc);
    return saida;
  };

  const seletorFundo = el('select', {}, ...['xadrez', 'preto', 'branco', 'magenta', 'verde'].map(v => el('option', { value: v }, `Fundo da prévia: ${v}`))) as HTMLSelectElement;
  seletorFundo.addEventListener('change', () => {
    fundoVisual = seletorFundo.value;
    for (const c of [caixaOrig, caixaAuto]) c.className = `previa fundo-${fundoVisual}`;
  });
  const seletorZoom = el('select', {}, el('option', { value: '0' }, 'Zoom: caber'), el('option', { value: '1' }, 'Zoom: 100%'),
    el('option', { value: '2' }, 'Zoom: 200%'), el('option', { value: '4' }, 'Zoom: 400%')) as HTMLSelectElement;
  seletorZoom.addEventListener('change', () => { zoom = Number(seletorZoom.value); mostrar(cvOriginal, resultadoOrig, caixaOrig); mostrar(cvAuto, resultadoAuto, caixaAuto); });

  const seletorPose = el('select', {}, ...estado.projeto.poses.map(p => el('option', { value: p.id }, p.nome))) as HTMLSelectElement;
  seletorPose.value = poseId;
  seletorPose.addEventListener('change', () => (poseId = seletorPose.value));

  const colunaFundo = el('div', { class: 'grupo' },
    el('span', { class: 'rot-grupo' }, 'Remoção do fundo'),
    controleDeslizante('Tolerância', 0, 100, 1, fundoOp.tolerancia, v => { fundoOp.tolerancia = v; atualizar(); }),
    controleDeslizante('Suavização', 0, 4, 1, fundoOp.suavizacao, v => { fundoOp.suavizacao = v; atualizar(); }, 'px'),
    controleDeslizante('Sujeira', 0, 400, 10, fundoOp.limparSujeira, v => { fundoOp.limparSujeira = v; atualizar(); }, 'px'),
    caixaMarcar('Só o fundo ligado à borda (protege brancos internos)', fundoOp.soBorda, v => { fundoOp.soBorda = v; atualizar(); }),
    el('div', { class: 'dica' }, 'Tolerância: quanto o "quase branco" conta como fundo. Suavização: limpa a franja branca do contorno. Sujeira: apaga pontinhos soltos menores que isso.'),
  );

  const colunaPadrao = el('div', { class: 'grupo' },
    el('span', { class: 'rot-grupo' }, modo === 'pose' ? 'Tamanho e destino' : 'Opções'),
    modo === 'pose' ? el('label', { class: 'campo' }, 'Pose de destino', seletorPose) : null,
    modo === 'pose' ? caixaMarcar('Padronizar tamanho (mesma altura e chão em todas as poses)', padOp.ativo, v => { padOp.ativo = v; atualizar(); }) : null,
    modo === 'pose' ? controleDeslizante('Altura', 200, 1000, 10, padOp.alturaPersonagem, v => { padOp.alturaPersonagem = v; atualizar(); }, 'px') : null,
    modo === 'pose' ? controleDeslizante('Chão', 0, 300, 5, padOp.margemChao, v => { padOp.margemChao = v; atualizar(); }, 'px') : null,
    modo === 'pose' ? caixaMarcar('Guardar o original como camada oculta (referência)', manterOriginal, v => (manterOriginal = v)) : null,
    modo === 'pose' ? caixaMarcar('Se a pose já tiver camadas, substituir tudo', substituir, v => (substituir = v)) : null,
    el('div', { class: 'linha-botoes' }, seletorFundo, seletorZoom),
  );

  const corpo = el('div', {},
    el('div', { class: 'comparar' },
      el('figure', {}, el('figcaption', {}, 'Original'), caixaOrig),
      el('figure', {}, el('figcaption', {}, 'Automático (sem fundo) ', infoAuto), caixaAuto),
    ),
    el('div', { class: 'importar-opcoes' }, colunaFundo, colunaPadrao),
  );

  setTimeout(atualizar, 30);
  const r = await abrirDialogo(titulo, corpo, [
    { rotulo: 'Cancelar', valor: 'cancelar' },
    { rotulo: 'Usar original', valor: 'original' },
    { rotulo: 'Usar automático', valor: 'auto', principal: true },
  ], 900);
  clearTimeout(pendente);
  if (!r || r === 'cancelar') return null;
  ultimoFundo = { ...fundoOp };
  if (modo === 'pose') ultimoPadrao = { ...padOp };
  // garante que o resultado final está calculado com os valores atuais
  const final = removerFundo(fonte, fundoOp);
  resultadoAuto = enquadrar(final.canvas);
  resultadoOrig = modo === 'pose' && padOp.ativo ? enquadrarIgual(fonte, final.canvas) : enquadrar(fonte);
  return { canvas: r === 'auto' ? resultadoAuto : resultadoOrig, original: resultadoOrig, poseId, manterOriginal, substituir };
}
