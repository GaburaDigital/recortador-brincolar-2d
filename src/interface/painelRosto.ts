// Aba "Rosto": marcar olhos e boca, desenhar/importar as 5 versões de cada um
// e testar piscada e fala ali mesmo, na tela de trabalho.

import { estado, poseAtiva, avisar, acharCamada } from '../estado';
import type { SlotExpressao } from '../tipos';
import { NOMES_VERSAO, VERSOES_OLHO, VERSOES_BOCA } from '../tipos';
import { el, controleDeslizante, caixaMarcar, escolherArquivos, confirmar } from './dialogos';
import { ctx, escolherFerramenta } from '../contexto';
import {
  camadaDoSlot, marcarComoExpressao, desmarcarExpressao, ativarVersao, copiarDaNormal, limparVersao, importarNaVersao,
  miniaturaVersao, versaoDiferenteDaNormal, poseAceitaExpressao, versoesDoSlot, TITULO_SLOT, NOME_SLOT,
} from '../expressoes';
import { iniciarNovaPeca } from './assistentePeca';
import { piscar, alternarPiscadaAutomatica, piscadaAutomaticaLigada, iniciarFala, pararFala, falaRodando, definirMedidor, lerCurva, type FonteFala } from '../previa';
import { mostrarAviso } from './avisos';
import { blobParaCanvas } from '../util';

const fonteFala: FonteFala & { nomeAudio?: string; nomeCurva?: string } = {};

export function painelRosto(): HTMLElement {
  const pose = poseAtiva();
  if (!poseAceitaExpressao(pose)) {
    return el('div', { class: 'dica' }, 'Olhos e boca são marcados só nas poses de frente e de lado. A pose de costas não tem rosto.');
  }
  const caixa = el('div', { class: 'painel-rosto' });

  // atalhos de expressão (os dois olhos juntos) e boca
  const olhoEsq = camadaDoSlot('olho_esq'), olhoDir = camadaDoSlot('olho_dir'), boca = camadaDoSlot('boca');
  if (olhoEsq || olhoDir) {
    const ref = olhoEsq ?? olhoDir!;
    caixa.append(el('div', { class: 'rot-grupo' }, 'Expressão dos olhos'),
      el('div', { class: 'linha-botoes' }, ...VERSOES_OLHO.map(v => el('button', {
        class: ref.expressao!.ativa === v ? 'ligado' : '',
        onclick: () => { for (const o of [olhoEsq, olhoDir]) if (o) ativarVersao(o, v, false); },
      }, NOMES_VERSAO[v]))));
  }
  if (boca) {
    caixa.append(el('div', { class: 'rot-grupo' }, 'Boca'),
      el('div', { class: 'linha-botoes' }, ...VERSOES_BOCA.map(v => el('button', {
        class: boca.expressao!.ativa === v ? 'ligado' : '', onclick: () => ativarVersao(boca, v),
      }, NOMES_VERSAO[v]))));
  }

  for (const slot of ['olho_esq', 'olho_dir', 'boca'] as SlotExpressao[]) caixa.append(cartaoSlot(slot));
  caixa.append(caixaMarcar('Os dois olhos trocam de versão juntos', estado.sincronizarOlhos, v => (estado.sincronizarOlhos = v)));
  caixa.append(testePiscada(), testeFala());
  return caixa;
}

function cartaoSlot(slot: SlotExpressao): HTMLElement {
  const c = camadaDoSlot(slot);
  const g = el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, `${TITULO_SLOT[slot]}${c ? ` — camada "${c.nome}"` : ''}`));
  if (!c?.expressao) {
    const ativa = acharCamada(estado.camadaId);
    g.append(
      el('div', { class: 'dica' }, slot === 'boca' ? 'Contorne a boca do desenho.' : 'Contorne este olho (cada olho separado, para piscar um só).'),
      el('div', { class: 'linha-botoes' },
        el('button', { class: 'botao-peca pequeno', onclick: () => iniciarNovaPeca(slot) }, `✂ Contornar ${NOME_SLOT[slot]}`),
        ativa && !ativa.expressao && ativa.tipo !== 'base'
          ? el('button', { title: 'Se você já recortou esta parte como peça', onclick: () => marcarComoExpressao(ativa, slot) }, `Usar "${ativa.nome}"`)
          : null));
    return g;
  }
  const e = c.expressao;
  const grade = el('div', { class: 'versoes' });
  for (const v of versoesDoSlot(slot)) {
    const feita = versaoDiferenteDaNormal(c, v);
    const cartao = el('button', { class: 'versao' + (e.ativa === v ? ' ativa' : ''), title: feita ? '' : 'Ainda igual à Normal: desenhe por cima', onclick: () => {
      estado.camadaId = c.id;
      ativarVersao(c, v, false);
    } }, miniaturaVersao(c, v), el('span', {}, NOMES_VERSAO[v], feita ? '' : ' •'));
    grade.append(cartao);
  }
  g.append(grade,
    el('div', { class: 'dica' }, `Editando: ${NOMES_VERSAO[e.ativa]}. Escolha uma versão e desenhe na tela (• = ainda igual à Normal).`),
    el('div', { class: 'linha-botoes' },
      el('button', { onclick: () => { estado.camadaId = c.id; avisar('estrutura'); escolherFerramenta('pincel'); } }, '✎ Pincel'),
      el('button', { onclick: () => { estado.camadaId = c.id; avisar('estrutura'); escolherFerramenta('borracha'); } }, 'Borracha'),
      el('button', { disabled: e.ativa === 'normal', onclick: () => copiarDaNormal(c, e.ativa) }, 'Copiar da Normal'),
      el('button', { onclick: async () => {
        const [f] = await escolherArquivos('image/png,image/webp');
        if (!f) return;
        importarNaVersao(c, e.ativa, await blobParaCanvas(f));
        estado.camadaId = c.id;
        escolherFerramenta('transformar');
        ctx.ferramentas.transformar.preparar();
        mostrarAviso('Ajuste tamanho e posição; Enter aplica.');
      } }, 'Importar desenho…'),
      el('button', { onclick: () => limparVersao(c, e.ativa) }, 'Limpar'),
      el('button', { onclick: async () => { if (await confirmar('Desmarcar', `"${c.nome}" deixa de ser ${NOME_SLOT[slot]} (fica só a versão Normal).`, 'Desmarcar')) desmarcarExpressao(c); } }, 'Desmarcar')),
  );
  return g;
}

function testePiscada(): HTMLElement {
  const cfg = estado.projeto.configPiscada;
  const temOlho = !!(camadaDoSlot('olho_esq') || camadaDoSlot('olho_dir'));
  const sel = el('select', {}, el('option', { value: 'achatar' }, 'Achatar o olho'), el('option', { value: 'recortar' }, 'Pálpebra (recortar de cima)')) as HTMLSelectElement;
  sel.value = cfg.modo;
  sel.addEventListener('change', () => { cfg.modo = sel.value as typeof cfg.modo; avisar('projeto'); });
  const auto = el('button', { disabled: !temOlho, class: piscadaAutomaticaLigada() ? 'ligado' : '' }, piscadaAutomaticaLigada() ? '■ Parar automático' : '↻ Automático') as HTMLButtonElement;
  auto.addEventListener('click', () => {
    alternarPiscadaAutomatica();
    auto.classList.toggle('ligado', piscadaAutomaticaLigada());
    auto.textContent = piscadaAutomaticaLigada() ? '■ Parar automático' : '↻ Automático';
  });
  return el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, '👁 Teste de piscada'),
    el('label', { class: 'campo' }, 'Jeito de piscar', sel),
    controleDeslizante('Duração', 80, 600, 10, cfg.duracaoMs, v => (cfg.duracaoMs = v), 'ms'),
    controleDeslizante('Intervalo mín.', 0.5, 8, 0.5, cfg.intervaloMin, v => (cfg.intervaloMin = v), 's'),
    controleDeslizante('Intervalo máx.', 1, 12, 0.5, cfg.intervaloMax, v => (cfg.intervaloMax = v), 's'),
    el('div', { class: 'linha-botoes' },
      el('button', { class: 'principal', disabled: !temOlho, onclick: () => piscar() }, '👁 Piscar'),
      el('button', { disabled: !camadaDoSlot('olho_esq'), onclick: () => piscar('olho_esq') }, 'Só esq.'),
      el('button', { disabled: !camadaDoSlot('olho_dir'), onclick: () => piscar('olho_dir') }, 'Só dir.'),
      auto),
    el('div', { class: 'dica' }, 'Pálpebra: o olho some de cima para baixo e aparece o que está atrás (use o remendo automático ao contornar o olho).'),
  );
}

function testeFala(): HTMLElement {
  const cfg = estado.projeto.configFala;
  const temBoca = !!camadaDoSlot('boca');
  const barra = el('div');
  const rotulo = el('span', { class: 'dica' }, '');
  definirMedidor((v, versao) => { barra.style.width = `${Math.round(v * 100)}%`; rotulo.textContent = versao ? `${NOMES_VERSAO[versao]} · ${Math.round(v * 100)}%` : ''; });
  const info = el('div', { class: 'dica' },
    fonteFala.curva || fonteFala.audio
      ? `Usando: ${[fonteFala.nomeAudio, fonteFala.nomeCurva].filter(Boolean).join(' + ')}`
      : 'Sem arquivo: usa uma fala simulada.');
  const botao = el('button', { class: 'principal', disabled: !temBoca }, falaRodando() ? '■ Parar' : '▶ Testar fala') as HTMLButtonElement;
  botao.addEventListener('click', async () => {
    if (falaRodando()) { pararFala(); botao.textContent = '▶ Testar fala'; return; }
    await iniciarFala(fonteFala);
    botao.textContent = '■ Parar';
  });
  return el('div', { class: 'grupo' }, el('span', { class: 'rot-grupo' }, '🗣 Teste de fala'),
    el('div', { class: 'linha-botoes' },
      el('button', { onclick: async () => {
        const [f] = await escolherArquivos('audio/*,.ogg,.opus,.wav,.mp3');
        if (!f) return;
        try {
          const ac = new AudioContext();
          fonteFala.audio = await ac.decodeAudioData(await f.arrayBuffer());
          void ac.close();
          fonteFala.nomeAudio = f.name;
          avisar('projeto');
        } catch { mostrarAviso('Não consegui ler esse áudio.', 'erro'); }
      } }, 'Áudio…'),
      el('button', { title: 'Arquivo .curva.json do Estúdio de Dublagem', onclick: async () => {
        const [f] = await escolherArquivos('.json');
        if (!f) return;
        try { fonteFala.curva = lerCurva(await f.text()); fonteFala.nomeCurva = f.name; avisar('projeto'); } catch (e) { mostrarAviso('Curva inválida: ' + (e as Error).message, 'erro'); }
      } }, 'Curva .json…'),
      el('button', { onclick: () => { delete fonteFala.audio; delete fonteFala.curva; delete fonteFala.nomeAudio; delete fonteFala.nomeCurva; avisar('projeto'); } }, 'Simulada')),
    info,
    controleDeslizante('Sensibilidade', 0.2, 5, 0.1, cfg.sensibilidade, v => (cfg.sensibilidade = v)),
    controleDeslizante('Troca 1↔2', 50, 300, 5, cfg.trocaMs, v => (cfg.trocaMs = v), 'ms'),
    controleDeslizante('Achatamento', 0, 0.6, 0.01, cfg.achatamento, v => (cfg.achatamento = v)),
    controleDeslizante('Silêncio', 0, 0.4, 0.01, cfg.silencio, v => (cfg.silencio = v)),
    caixaMarcar('Usar "grito" no volume alto', cfg.usarGrito, v => (cfg.usarGrito = v)),
    controleDeslizante('Limiar grito', 0.4, 1, 0.01, cfg.limiarGrito, v => (cfg.limiarGrito = v)),
    el('div', { class: 'barra-pressao' }, barra), rotulo,
    el('div', { class: 'linha-botoes' }, botao),
    el('div', { class: 'dica' }, 'Estes ajustes vão junto na exportação para a animação.'),
  );
}
