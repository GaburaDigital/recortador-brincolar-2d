// Salvar e abrir o projeto (.brincolar), exportar ZIP com os arquivos separados
// e salvamento automático no navegador (IndexedDB) a cada 2 minutos.

import JSZip from 'jszip';
import { estado, novaPose, FALA_PADRAO, PISCADA_PADRAO } from './estado';
import { VERSAO_FORMATO } from './tipos';
import type { Camada, Pose, Projeto, SlotExpressao, Alfinete, ConfigFala, ConfigPiscada } from './tipos';
import { pixelsEfetivos } from './efetivo';
import { blobParaCanvas, canvasParaBlob, criarCanvas, ctx2d, limitesAlfa, paraIdAscii } from './util';

interface CamadaJson {
  id: string; nome: string; id_arquivo: string; arquivo: string; visivel: boolean; opacidade: number; travar_alfa: boolean;
  tipo: Camada['tipo']; pai_id: string | null; pivo: { x: number; y: number } | null; comentario: string;
  /** v2: regiões que furam esta camada (corte não destrutivo) */
  cortes?: string[];
  /** v2: região de onde a peça nasceu */
  regiao?: { caminho_id: string; margem: number } | null;
  /** v3: olho/boca com as versões (arquivo de cada uma) */
  expressao?: { slot: SlotExpressao; ativa: string; versoes: Record<string, string> } | null;
}

interface PoseJson {
  id: string; nome: string; largura: number; altura: number; comentario: string;
  camadas: CamadaJson[]; caminhos: Pose['caminhos'];
  /** v2: imagem original da pose (sem fundo) */
  fonte?: string | null;
  /** v3 */
  alfinetes?: Alfinete[];
}

interface ProjetoJson {
  versao_formato: number; ferramenta: string; id: string; nome: string; comentario: string;
  criado_em: string; salvo_em: string; poses: PoseJson[];
  /** v3 */
  animacoes?: { id: string; nome: string; duracao: number; comentario: string; poses: string[];
    rabiscos: { id: string; pose_id: string; arquivo: string; legenda: string }[] }[];
  config_fala?: ConfigFala;
  config_piscada?: ConfigPiscada;
}

/** Nomes de arquivo únicos e sem acento para cada camada da pose. */
function nomesDeArquivo(pose: Pose): Map<string, string> {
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

async function montarZip(p: Projeto, comPecas: boolean): Promise<JSZip> {
  const zip = new JSZip();
  const json: ProjetoJson = {
    versao_formato: VERSAO_FORMATO,
    ferramenta: 'recortador-brincolar-2d',
    id: paraIdAscii(p.nome),
    nome: p.nome,
    comentario: p.comentario,
    criado_em: p.criadoEm,
    salvo_em: new Date().toISOString(),
    poses: [],
    animacoes: [],
    config_fala: p.configFala,
    config_piscada: p.configPiscada,
  };
  for (const a of p.animacoes) {
    const rab = [];
    for (const r of a.rabiscos) {
      const arquivo = `rabiscos/${paraIdAscii(a.nome)}_${r.id}.png`;
      zip.file(arquivo, await canvasParaBlob(r.canvas));
      rab.push({ id: r.id, pose_id: r.poseId, arquivo, legenda: r.legenda });
    }
    json.animacoes!.push({ id: a.id, nome: a.nome, duracao: a.duracao, comentario: a.comentario, poses: a.poses, rabiscos: rab });
  }
  const pecasInfo: Record<string, unknown[]> = {};
  for (const pose of p.poses) {
    const nomes = nomesDeArquivo(pose);
    const pj: PoseJson = { id: pose.id, nome: pose.nome, largura: pose.largura, altura: pose.altura, comentario: pose.comentario, camadas: [], caminhos: pose.caminhos, alfinetes: pose.alfinetes };
    pecasInfo[pose.id] = [];
    if (pose.fonte) {
      pj.fonte = `fontes/${pose.id}.png`;
      zip.file(pj.fonte, await canvasParaBlob(pose.fonte));
    }
    for (let i = 0; i < pose.camadas.length; i++) {
      const c = pose.camadas[i];
      const idArq = nomes.get(c.id)!;
      const arquivo = `camadas/${pose.id}/${String(i).padStart(2, '0')}_${idArq}.png`;
      zip.file(arquivo, await canvasParaBlob(c.canvas));
      pj.camadas.push({
        id: c.id, nome: c.nome, id_arquivo: idArq, arquivo, visivel: c.visivel, opacidade: c.opacidade, travar_alfa: c.travarAlfa,
        tipo: c.tipo, pai_id: c.paiId, pivo: c.pivo, comentario: c.comentario,
        cortes: c.cortes, regiao: c.regiao ? { caminho_id: c.regiao.caminhoId, margem: c.regiao.margem } : null,
        expressao: null,
      });
      if (c.expressao) {
        const versoes: Record<string, string> = {};
        for (const [v, cv] of Object.entries(c.expressao.versoes)) {
          versoes[v] = `expressoes/${pose.id}/${idArq}/${v}.png`;
          zip.file(versoes[v], await canvasParaBlob(cv));
        }
        pj.camadas[pj.camadas.length - 1].expressao = { slot: c.expressao.slot, ativa: c.expressao.ativa, versoes };
      }
      if (comPecas && c.visivel) {
        // peça recortada só no tamanho do desenho, com a posição guardada
        // a peça exportada já sai com os cortes aplicados
        const efetivo = pixelsEfetivos(c, pose);
        const lim = limitesAlfa(efetivo, 0);
        if (!lim) continue;
        const peca = criarCanvas(lim.l, lim.a);
        ctx2d(peca).drawImage(efetivo, lim.x, lim.y, lim.l, lim.a, 0, 0, lim.l, lim.a);
        const arqPeca = `pecas/${pose.id}/${idArq}.png`;
        zip.file(arqPeca, await canvasParaBlob(peca));
        const pai = c.paiId ? nomes.get(c.paiId) ?? null : null;
        pecasInfo[pose.id].push({
          id: idArq, nome: c.nome, arquivo: arqPeca, ordem: i, x: lim.x, y: lim.y, largura: lim.l, altura: lim.a,
          pai, pivo: c.pivo, pivo_local: c.pivo ? { x: c.pivo.x - lim.x, y: c.pivo.y - lim.y } : null, comentario: c.comentario,
        });
      }
    }
    json.poses.push(pj);
  }
  zip.file('projeto.json', JSON.stringify(json, null, 2));
  if (comPecas) {
    zip.file('pecas.json', JSON.stringify({ versao_formato: VERSAO_FORMATO, personagem: json.id, poses: pecasInfo }, null, 2));
    zip.file('LEIA-ME.txt', [
      `Recortador Brincolar 2D — ${p.nome}`,
      '',
      'projeto.json  -> projeto completo (abre de novo na ferramenta se renomear o .zip para .brincolar)',
      'fontes/       -> imagem original de cada pose, sem fundo (nunca é alterada)',
      'camadas/      -> cada camada no tamanho cheio da pose, SEM os cortes aplicados (PNG)',
      'pecas/        -> cada peça já com os cortes aplicados, só no tamanho do desenho (PNG)',
      'pecas.json    -> posição, pai, pivô e comentário de cada peça',
      '',
      'Coordenadas em pixels, origem no canto superior esquerdo da pose. "esq/dir" = de quem olha.',
    ].join('\n'));
  }
  return zip;
}

export async function gerarBrincolar(p: Projeto = estado.projeto): Promise<Blob> {
  const zip = await montarZip(p, false);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function gerarZipExportacao(p: Projeto = estado.projeto): Promise<Blob> {
  const zip = await montarZip(p, true);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export async function abrirBrincolar(dados: Blob | ArrayBuffer): Promise<Projeto> {
  const zip = await JSZip.loadAsync(dados);
  const texto = await zip.file('projeto.json')?.async('string');
  if (!texto) throw new Error('Arquivo sem projeto.json');
  const j = JSON.parse(texto) as ProjetoJson;
  if (j.versao_formato > VERSAO_FORMATO) throw new Error('Este arquivo é de uma versão mais nova da ferramenta.');
  const projeto: Projeto = {
    versao_formato: VERSAO_FORMATO, id: j.id, nome: j.nome, comentario: j.comentario ?? '', poses: [], criadoEm: j.criado_em ?? new Date().toISOString(),
    animacoes: [],
    configFala: { ...FALA_PADRAO, ...(j.config_fala ?? {}) },
    configPiscada: { ...PISCADA_PADRAO, ...(j.config_piscada ?? {}) },
  };
  for (const a of j.animacoes ?? []) {
    const rabiscos = [];
    for (const r of a.rabiscos ?? []) {
      const f = zip.file(r.arquivo);
      rabiscos.push({ id: r.id, poseId: r.pose_id, legenda: r.legenda ?? '', canvas: f ? await blobParaCanvas(await f.async('blob')) : criarCanvas(512, 512) });
    }
    projeto.animacoes.push({ id: a.id, nome: a.nome, duracao: a.duracao ?? 1, comentario: a.comentario ?? '', poses: a.poses ?? [], rabiscos });
  }
  for (const pj of j.poses) {
    const pose = novaPose(pj.id, pj.nome, pj.largura, pj.altura);
    pose.comentario = pj.comentario ?? '';
    pose.caminhos = pj.caminhos ?? [];
    pose.alfinetes = pj.alfinetes ?? [];
    if (pj.fonte && zip.file(pj.fonte)) pose.fonte = await blobParaCanvas(await zip.file(pj.fonte)!.async('blob'));
    for (const cj of pj.camadas) {
      const arq = zip.file(cj.arquivo);
      let canvas = criarCanvas(pj.largura, pj.altura);
      if (arq) {
        const img = await blobParaCanvas(await arq.async('blob'));
        if (img.width === pj.largura && img.height === pj.altura) canvas = img;
        else ctx2d(canvas).drawImage(img, 0, 0);
      }
      pose.camadas.push({
        id: cj.id, nome: cj.nome, canvas, visivel: cj.visivel, opacidade: cj.opacidade, travarAlfa: cj.travar_alfa,
        tipo: cj.tipo, paiId: cj.pai_id, pivo: cj.pivo, comentario: cj.comentario ?? '', rotacaoTeste: 0,
        cortes: cj.cortes ?? [], regiao: cj.regiao ? { caminhoId: cj.regiao.caminho_id, margem: cj.regiao.margem } : null,
        expressao: null,
      });
      if (cj.expressao) {
        const versoes: Record<string, HTMLCanvasElement> = {};
        for (const [v, arqV] of Object.entries(cj.expressao.versoes)) {
          const f = zip.file(arqV);
          const cv = criarCanvas(pj.largura, pj.altura);
          if (f) ctx2d(cv).drawImage(await blobParaCanvas(await f.async('blob')), 0, 0);
          versoes[v] = cv;
        }
        const cam = pose.camadas[pose.camadas.length - 1];
        const ativa = versoes[cj.expressao.ativa] ? cj.expressao.ativa : 'normal';
        cam.expressao = { slot: cj.expressao.slot, ativa, versoes };
        if (versoes[ativa]) cam.canvas = versoes[ativa];
      }
    }
    // pai inválido (ela mesma ou camada que não existe), deixado por versões antigas ao mesclar: vira peça raiz
    for (const c of pose.camadas) {
      if (c.paiId && (c.paiId === c.id || !pose.camadas.some(x => x.id === c.paiId))) c.paiId = null;
    }
    // arquivos da versão 1 não tinham o original guardado: usamos a camada "base" mais ao fundo
    if (!pose.fonte) {
      const base = pose.camadas.find(c => c.tipo === 'base' && c.visivel) ?? pose.camadas.find(c => c.tipo === 'base');
      if (base) { pose.fonte = criarCanvas(pose.largura, pose.altura); ctx2d(pose.fonte).drawImage(base.canvas, 0, 0); }
    }
    projeto.poses.push(pose);
  }
  return projeto;
}

// ---------- salvamento automático ----------
const BANCO = 'recortador-brincolar-2d';
const LOJA = 'autosalvo';

function abrirBanco(): Promise<IDBDatabase> {
  return new Promise((ok, erro) => {
    const r = indexedDB.open(BANCO, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(LOJA);
    r.onsuccess = () => ok(r.result);
    r.onerror = () => erro(r.error);
  });
}

export async function autoSalvar(): Promise<void> {
  const blob = await gerarBrincolar();
  const db = await abrirBanco();
  await new Promise<void>((ok, erro) => {
    const tx = db.transaction(LOJA, 'readwrite');
    tx.objectStore(LOJA).put({ blob, data: new Date().toISOString(), nome: estado.projeto.nome }, 'ultimo');
    tx.oncomplete = () => ok();
    tx.onerror = () => erro(tx.error);
  });
  db.close();
}

export async function lerAutoSalvo(): Promise<{ blob: Blob; data: string; nome: string } | null> {
  try {
    const db = await abrirBanco();
    const r = await new Promise<{ blob: Blob; data: string; nome: string } | null>((ok, erro) => {
      const tx = db.transaction(LOJA, 'readonly');
      const q = tx.objectStore(LOJA).get('ultimo');
      q.onsuccess = () => ok(q.result ?? null);
      q.onerror = () => erro(q.error);
    });
    db.close();
    return r;
  } catch {
    return null;
  }
}

export async function apagarAutoSalvo(): Promise<void> {
  const db = await abrirBanco();
  await new Promise<void>(ok => {
    const tx = db.transaction(LOJA, 'readwrite');
    tx.objectStore(LOJA).delete('ultimo');
    tx.oncomplete = () => ok();
    tx.onerror = () => ok();
  });
  db.close();
}

