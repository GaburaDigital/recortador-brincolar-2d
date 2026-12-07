// Exporta o pacote para ANIMAÇÃO (Fase 4): atlas por pose (WebP para web, PNG para desktop),
// personagem.json (peças, hierarquia, pivôs, olhos/boca, fala, piscada, animações) e descricao.md para leitura humana.
// É este ZIP que vai para a skill de animação gerar a página de prévia com Three.js.

import JSZip from 'jszip';
import { estado } from './estado';
import type { Camada, Pose } from './tipos';
import { pixelsEfetivos } from './efetivo';
import { canvasParaBlob, criarCanvas, ctx2d, limitesAlfa, paraIdAscii } from './util';
import { compostoVisivel } from './ferramentas/comum';
import { gerarBrincolar } from './arquivo';
import { NOMES_VERSAO } from './tipos';

export interface OpcoesExportacao {
  web: boolean;
  desktop: boolean;
  escala: number;          // 1, 0.75, 0.5
  qualidadeWeb: number;    // 0..1
  incluirProjeto: boolean; // leva o .brincolar junto (para ajustes)
}

interface Item { chave: string; img: HTMLCanvasElement; x: number; y: number; l: number; a: number; ax?: number; ay?: number }

const ESPACO = 4; // pixels entre os quadros do atlas (evita "sangrar" a cor do vizinho)

/** Recorta e escala os pixels de um canvas do tamanho da pose. */
function recortar(fonte: HTMLCanvasElement, escala: number): Omit<Item, 'chave'> | null {
  const lim = limitesAlfa(fonte, 0);
  if (!lim) return null;
  const l = Math.max(1, Math.ceil(lim.l * escala)), a = Math.max(1, Math.ceil(lim.a * escala));
  const img = criarCanvas(l, a);
  const x = ctx2d(img);
  x.imageSmoothingQuality = 'high';
  x.drawImage(fonte, lim.x, lim.y, lim.l, lim.a, 0, 0, l, a);
  return { img, x: lim.x * escala, y: lim.y * escala, l, a };
}

/** Empacotamento em prateleiras: simples, rápido e bom para peças de personagem. */
function empacotar(itens: Item[], maximo: number): { largura: number; altura: number } {
  const ordenados = [...itens].sort((p, q) => q.a - p.a);
  for (const largura of [256, 512, 1024, 2048, 4096].filter(v => v <= maximo)) {
    let x = 0, y = 0, alturaLinha = 0, cabe = true;
    for (const it of ordenados) {
      const l = it.l + ESPACO, a = it.a + ESPACO;
      if (l > largura) { cabe = false; break; }
      if (x + l > largura) { x = 0; y += alturaLinha; alturaLinha = 0; }
      it.ax = x + ESPACO / 2; it.ay = y + ESPACO / 2;
      x += l; alturaLinha = Math.max(alturaLinha, a);
    }
    const usado = y + alturaLinha;
    if (cabe && usado <= largura * 2 && usado <= maximo) {
      let altura = 64;
      while (altura < usado) altura *= 2;
      return { largura, altura };
    }
  }
  throw new Error('As peças não cabem num atlas de 4096 px. Diminua a escala.');
}

function idsDeArquivo(pose: Pose): Map<string, string> {
  const usados = new Set<string>();
  const m = new Map<string, string>();
  for (const c of pose.camadas) {
    const base = paraIdAscii(c.nome);
    let n = base, k = 2;
    while (usados.has(n)) n = `${base}_${k++}`;
    usados.add(n);
    m.set(c.id, n);
  }
  return m;
}

/** Camadas que entram na animação: visíveis e não-referência. */
function camadasExportaveis(pose: Pose): Camada[] {
  return pose.camadas.filter(c => c.visivel && !c.nome.startsWith('original (refer'));
}

export async function gerarPacoteAnimacao(o: OpcoesExportacao, progresso?: (t: string) => void): Promise<Blob> {
  const p = estado.projeto;
  const zip = new JSZip();
  const idPers = paraIdAscii(p.nome);
  const k = o.escala;
  const posesJson: Record<string, unknown> = {};
  const md: string[] = [`# ${p.nome} — pacote para animação`, '', `Gerado em ${new Date().toLocaleString('pt-BR')} pelo Recortador Brincolar 2D.`, ''];
  if (p.comentario) md.push('## Sobre o personagem', '', p.comentario, '');

  for (const pose of p.poses) {
    const camadas = camadasExportaveis(pose);
    if (!camadas.length) continue;
    progresso?.(`Montando atlas: ${pose.nome}…`);
    const ids = idsDeArquivo(pose);
    const itens: Item[] = [];
    for (const c of camadas) {
      const id = ids.get(c.id)!;
      if (c.expressao) {
        for (const [v, cv] of Object.entries(c.expressao.versoes)) {
          const r = recortar(cv, k);
          if (r) itens.push({ chave: `${id}__${v}`, ...r });
        }
      } else {
        const r = recortar(pixelsEfetivos(c, pose), k);
        if (r) itens.push({ chave: id, ...r });
      }
    }
    const tam = empacotar(itens, 4096);
    const atlas = criarCanvas(tam.largura, tam.altura);
    const ax = ctx2d(atlas);
    for (const it of itens) ax.drawImage(it.img, it.ax!, it.ay!);
    const arquivos: Record<string, string> = {};
    if (o.web) { arquivos.web = `web/atlas_${pose.id}.webp`; zip.file(arquivos.web, await canvasParaBlob(atlas, 'image/webp', o.qualidadeWeb)); }
    if (o.desktop) { arquivos.desktop = `desktop/atlas_${pose.id}.png`; zip.file(arquivos.desktop, await canvasParaBlob(atlas, 'image/png')); }

    // prévia da pose montada (referência visual)
    const comp = compostoVisivel(pose);
    const previa = criarCanvas(Math.round(pose.largura * k), Math.round(pose.altura * k));
    ctx2d(previa).drawImage(comp, 0, 0, previa.width, previa.height);
    zip.file(`previas/${pose.id}.png`, await canvasParaBlob(previa));

    const porChave = new Map(itens.map(i => [i.chave, i]));
    const quadro = (it: Item) => ({ atlas: { x: it.ax, y: it.ay, l: it.l, a: it.a }, x: +it.x.toFixed(2), y: +it.y.toFixed(2), l: it.l, a: it.a });
    const pecas = [];
    for (const c of camadas) {
      const id = ids.get(c.id)!;
      const pai = c.paiId && camadas.some(x => x.id === c.paiId) ? ids.get(c.paiId)! : null;
      const base = {
        id, nome: c.nome, tipo: c.tipo, ordem: pose.camadas.indexOf(c), pai,
        pivo: c.pivo ? { x: +(c.pivo.x * k).toFixed(2), y: +(c.pivo.y * k).toFixed(2) } : null,
        opacidade: c.opacidade, comentario: c.comentario,
      };
      if (c.expressao) {
        const versoes: Record<string, unknown> = {};
        for (const v of Object.keys(c.expressao.versoes)) { const it = porChave.get(`${id}__${v}`); versoes[v] = it ? quadro(it) : null; }
        pecas.push({ ...base, expressao: { slot: c.expressao.slot, padrao: 'normal', versoes } });
      } else {
        const it = porChave.get(id);
        if (!it) continue; // camada vazia
        pecas.push({ ...base, ...quadro(it) });
      }
    }
    posesJson[pose.id] = {
      nome: pose.nome, largura: Math.round(pose.largura * k), altura: Math.round(pose.altura * k),
      atlas: { ...arquivos, largura: tam.largura, altura: tam.altura }, previa: `previas/${pose.id}.png`,
      comentario: pose.comentario,
      alfinetes: pose.alfinetes.map(a => ({ n: a.n, x: +(a.x * k).toFixed(1), y: +(a.y * k).toFixed(1), texto: a.texto })),
      pecas,
    };

    // descrição legível
    md.push(`## Pose: ${pose.nome}`, '');
    if (pose.comentario) md.push(pose.comentario, '');
    md.push('Peças (hierarquia):', '');
    const linha = (c: Camada, prof: number) => {
      const extra = [c.pivo ? 'pivô ✓' : 'sem pivô', c.expressao ? `${c.expressao.slot}: ${Object.keys(c.expressao.versoes).map(v => NOMES_VERSAO[v] ?? v).join(', ')}` : '', c.comentario].filter(Boolean).join(' · ');
      md.push(`${'  '.repeat(prof)}- **${c.nome}** — ${extra}`);
      for (const f of camadas) if (f.paiId === c.id) linha(f, prof + 1);
    };
    for (const c of camadas) if (!c.paiId || !camadas.some(x => x.id === c.paiId)) linha(c, 0);
    md.push('');
    if (pose.alfinetes.length) {
      md.push('Alfinetes (ver previas/' + pose.id + '.png):', '');
      for (const a of pose.alfinetes) md.push(`${a.n}. (${Math.round(a.x)}, ${Math.round(a.y)}) ${a.texto}`);
      md.push('');
    }
  }

  // animações e rabiscos
  progresso?.('Rabiscos e descrições…');
  const animacoes = [];
  md.push('## Animações pedidas', '');
  for (const a of p.animacoes) {
    const rab = [];
    for (let i = 0; i < a.rabiscos.length; i++) {
      const r = a.rabiscos[i];
      const pose = p.poses.find(x => x.id === r.poseId) ?? p.poses[0];
      const t = criarCanvas(r.canvas.width, r.canvas.height);
      const x = ctx2d(t);
      x.fillStyle = '#fff'; x.fillRect(0, 0, t.width, t.height);
      x.globalAlpha = 0.35; x.drawImage(compostoVisivel(pose), 0, 0, t.width, t.height); x.globalAlpha = 1;
      x.drawImage(r.canvas, 0, 0);
      const arq = `rabiscos/${paraIdAscii(a.nome)}_${i + 1}.png`;
      zip.file(arq, await canvasParaBlob(t));
      rab.push({ arquivo: arq, pose: r.poseId, legenda: r.legenda });
    }
    animacoes.push({ id: paraIdAscii(a.nome), nome: a.nome, duracao: a.duracao, poses: a.poses, comentario: a.comentario, rabiscos: rab });
    md.push(`### ${a.nome} (~${a.duracao}s) — poses: ${a.poses.join(', ') || '—'}`, '', a.comentario || '_(sem descrição)_', '');
    for (const r of rab) md.push(`- ![${r.legenda || 'rabisco'}](${r.arquivo}) ${r.legenda}`);
    md.push('');
  }
  md.push('## Rosto', '', `Fala: ${JSON.stringify(p.configFala)}`, '', `Piscada: ${JSON.stringify(p.configPiscada)}`, '');

  const personagem = {
    versao_formato: 1,
    tipo: 'brincolar-cutout-2d',
    id: idPers,
    nome: p.nome,
    comentario: p.comentario,
    gerado_em: new Date().toISOString(),
    escala: k,
    coordenadas: 'pixels, origem no canto superior esquerdo da pose; y para baixo; esq/dir = de quem olha',
    poses: posesJson,
    fala: p.configFala,
    piscada: p.configPiscada,
    animacoes,
  };
  zip.file('personagem.json', JSON.stringify(personagem, null, 2));
  zip.file('descricao.md', md.join('\n'));
  if (o.incluirProjeto) {
    progresso?.('Incluindo o projeto .brincolar…');
    zip.file(`${idPers}.brincolar`, await gerarBrincolar());
  }
  progresso?.('Compactando…');
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}
