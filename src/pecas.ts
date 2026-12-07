// Operações de "peças" (Fase 2): transformar região em camada (com margem nas juntas),
// tapar o buraco que fica no corpo, duplicar peça para trás, espelhar camada/pose, importar desenho pronto.

import { estado, poseAtiva, criarCamada, inserirCamada, avisar, acharCamada, nomeUnico, novaPose } from './estado';
import { pixelsEfetivos } from './efetivo';
import { registrar } from './historico';
import { caminhoParaMascara, espelharCaminho } from './bezier';
import { clonarCanvas, criarCanvas, ctx2d, expandirMascara, limitesAlfa, novoId } from './util';
import type { Camada, Pose } from './tipos';

export interface OpcoesNovaPeca {
  nome: string;
  /** de onde vêm os pixels: original da pose (recomendado), camada ativa ou tudo visível */
  origem: 'fonte' | 'ativa' | 'visiveis';
  /** camadas que recebem o corte (não destrutivo quando a peça vem de um caminho) */
  cortarDe: string[];
  margem: number;
  /** o que fazer com o buraco: nada, camada de remendo vazia (para pintar) ou rascunho automático */
  remendo: 'nenhum' | 'vazio' | 'rascunho';
  paiId: string | null;
  /** caminho Bézier da região; null = usar a seleção de pixels */
  caminhoId: string | null;
}

/** Junta as camadas visíveis SEM os cortes (os pixels "de verdade"). */
function compostoBruto(pose: Pose): HTMLCanvasElement {
  const c = criarCanvas(pose.largura, pose.altura);
  const x = ctx2d(c);
  for (const cam of pose.camadas) if (cam.visivel) { x.globalAlpha = cam.opacidade; x.drawImage(cam.canvas, 0, 0); }
  return c;
}

/** Imagem de onde as peças saem. Sem original guardado, usa as camadas visíveis. */
export function imagemFonte(pose: Pose, origem: OpcoesNovaPeca['origem'] = 'fonte'): HTMLCanvasElement {
  if (origem === 'fonte' && pose.fonte) return pose.fonte;
  if (origem === 'ativa') { const a = acharCamada(estado.camadaId, pose); if (a) return a.canvas; }
  return compostoBruto(pose);
}

function mascaraDoCaminho(pose: Pose, caminhoId: string): HTMLCanvasElement | null {
  const k = pose.caminhos.find(c => c.id === caminhoId);
  if (!k || k.nos.length < 3) return null;
  return caminhoParaMascara(k, pose.largura, pose.altura);
}

function recortarPixels(fonte: HTMLCanvasElement, mascara: HTMLCanvasElement, margem: number): HTMLCanvasElement {
  const m = margem > 0 ? expandirMascara(mascara, margem) : mascara;
  const pix = clonarCanvas(fonte);
  const x = ctx2d(pix);
  x.globalCompositeOperation = 'destination-in';
  x.drawImage(m, 0, 0);
  return pix;
}

/** Camada "base" sugerida para receber o corte: a base visível mais à frente. */
export function baseSugerida(pose: Pose = poseAtiva()): Camada | null {
  for (let i = pose.camadas.length - 1; i >= 0; i--) {
    const c = pose.camadas[i];
    if (c.visivel && c.tipo === 'base') return c;
  }
  return null;
}

export function criarPeca(o: OpcoesNovaPeca): Camada | null {
  const pose = poseAtiva();
  const mascara = o.caminhoId ? mascaraDoCaminho(pose, o.caminhoId) : estado.selecao.mascara ? clonarCanvas(estado.selecao.mascara) : null;
  if (!mascara) return null;
  const alvos = o.cortarDe.map(id => acharCamada(id, pose)).filter((c): c is Camada => !!c);
  // sem caminho o corte só pode ser destrutivo: guardamos os pixels para o desfazer
  registrar('Nova peça', o.caminhoId ? [] : alvos.map(a => a.id));

  const pixels = recortarPixels(imagemFonte(pose, o.origem), mascara, o.margem);
  const nova = criarCamada(nomeUnico(o.nome || 'peça'), 'peca', pose, pixels);
  nova.paiId = o.paiId;
  nova.regiao = o.caminhoId ? { caminhoId: o.caminhoId, margem: o.margem } : null;

  for (const a of alvos) {
    if (o.caminhoId) {
      if (!a.cortes.includes(o.caminhoId)) a.cortes.push(o.caminhoId);
    } else {
      const x = ctx2d(a.canvas);
      x.save(); x.globalCompositeOperation = 'destination-out'; x.drawImage(mascara, 0, 0); x.restore();
    }
  }

  // a peça entra logo acima da camada cortada mais alta (ou acima da ativa)
  const idxAlvo = alvos.length ? Math.max(...alvos.map(a => pose.camadas.indexOf(a))) : pose.camadas.findIndex(c => c.id === estado.camadaId);
  inserirCamada(nova, pose, idxAlvo + 1);

  if (o.remendo !== 'nenhum' && alvos.length) {
    const base = alvos[0];
    const rem = criarCamada(nomeUnico(`remendo ${nova.nome}`), 'remendo', pose);
    rem.comentario = `Tapa o buraco que "${nova.nome}" deixou em "${base.nome}". Pode apagar se não precisar.`;
    // o remendo anda junto com a camada que ele tapa (ex.: a cabeça)
    rem.paiId = base.id;
    if (o.remendo === 'rascunho') {
      // o rascunho é calculado numa cópia da base já com o buraco; só a parte do buraco vai para o remendo
      const comBuraco = clonarCanvas(pixelsEfetivos(base, pose));
      const antes = o.caminhoId ? base.canvas : imagemFonte(pose, 'fonte');
      taparBuraco(comBuraco, antes, mascara);
      const rx = ctx2d(rem.canvas);
      rx.drawImage(comBuraco, 0, 0);
      rx.globalCompositeOperation = 'destination-in';
      rx.drawImage(mascara, 0, 0);
      rx.globalCompositeOperation = 'source-over';
    }
    // o remendo fica logo acima da base cortada (atrás da peça)
    pose.camadas.splice(pose.camadas.indexOf(base) + 1, 0, rem);
    if (o.remendo === 'vazio') {
      estado.camadaId = rem.id;
      estado.selecao.combinar(mascara, 'substituir');
    } else {
      estado.camadaId = nova.id;
    }
  }
  avisar('estrutura', 'documento', 'selecao', 'caminhos');
  return nova;
}

/** Refaz os pixels da peça a partir do original, usando o contorno atual (as pinturas na peça são substituídas). */
export function atualizarPecaDoOriginal(peca: Camada): boolean {
  const pose = poseAtiva();
  if (!peca.regiao) return false;
  const m = mascaraDoCaminho(pose, peca.regiao.caminhoId);
  if (!m) return false;
  registrar('Atualizar peça do original', [peca.id]);
  const pix = recortarPixels(imagemFonte(pose, 'fonte'), m, peca.regiao.margem);
  const x = ctx2d(peca.canvas);
  x.clearRect(0, 0, peca.canvas.width, peca.canvas.height);
  x.drawImage(pix, 0, 0);
  avisar('documento');
  return true;
}

/** Liga/desliga o corte de uma região numa camada (não destrutivo). */
export function definirCorte(camada: Camada, caminhoId: string, ligar: boolean): void {
  registrar(ligar ? 'Cortar região' : 'Desfazer corte');
  camada.cortes = camada.cortes.filter(id => id !== caminhoId);
  if (ligar) camada.cortes.push(caminhoId);
  avisar('documento', 'estrutura');
}

/** Pinta na camada os pixels do original dentro da máscara (seleção ou região). */
export function trazerDoOriginal(camada: Camada, mascara: HTMLCanvasElement | null): void {
  const pose = poseAtiva();
  registrar('Trazer do original', [camada.id]);
  const pix = clonarCanvas(imagemFonte(pose, 'fonte'));
  if (mascara) {
    const px = ctx2d(pix);
    px.globalCompositeOperation = 'destination-in';
    px.drawImage(mascara, 0, 0);
  }
  ctx2d(camada.canvas).drawImage(pix, 0, 0);
  avisar('documento');
}

/** Camada nova com a imagem original inteira (para recomeçar um pedaço sem reimportar). */
export function camadaDoOriginal(): Camada | null {
  const pose = poseAtiva();
  if (!pose.fonte) return null;
  registrar('Camada do original');
  const c = criarCamada(nomeUnico('original'), 'base', pose, clonarCanvas(pose.fonte));
  inserirCamada(c, pose);
  avisar('estrutura', 'documento');
  return c;
}

/**
 * Rascunho automático do buraco: preenche só o que fica "dentro do corpo"
 * (pixel com corpo dos dois lados na horizontal ou na vertical), espalhando a cor dos vizinhos.
 */
export function taparBuraco(camada: HTMLCanvasElement, antes: HTMLCanvasElement, regiao: HTMLCanvasElement): void {
  const L = camada.width, A = camada.height, N = L * A;
  const img = ctx2d(camada).getImageData(0, 0, L, A);
  const d = img.data;
  const r = ctx2d(regiao).getImageData(0, 0, L, A).data;
  const orig = ctx2d(antes).getImageData(0, 0, L, A).data;
  const solido = (p: number) => d[p * 4 + 3] > 200;
  const alvo = new Uint8Array(N);
  const ALCANCE = 400;
  for (let p = 0; p < N; p++) {
    if (r[p * 4 + 3] < 128 || orig[p * 4 + 3] < 20 || solido(p)) continue;
    const x = p % L, y = (p - x) / L;
    const raio = (dx: number, dy: number): boolean => {
      for (let k = 1; k < ALCANCE; k++) {
        const xx = x + dx * k, yy = y + dy * k;
        if (xx < 0 || yy < 0 || xx >= L || yy >= A) return false;
        const q = yy * L + xx;
        if (r[q * 4 + 3] < 128) return d[q * 4 + 3] > 100;
      }
      return false;
    };
    const horiz = raio(-1, 0) && raio(1, 0);
    const vert = raio(0, -1) && raio(0, 1);
    if (horiz || vert) alvo[p] = 1;
  }
  // espalhar a cor em camadas (de fora para dentro)
  let fronteira: number[] = [];
  const conhecido = new Uint8Array(N);
  for (let p = 0; p < N; p++) if (solido(p)) conhecido[p] = 1;
  for (let p = 0; p < N; p++) if (alvo[p]) fronteira.push(p);
  let voltas = 0;
  while (fronteira.length && voltas < 2000) {
    voltas++;
    const prox: number[] = [];
    const prontos: [number, number, number, number][] = [];
    for (const p of fronteira) {
      const x = p % L;
      let sr = 0, sg = 0, sb = 0, n = 0;
      for (const q of [x > 0 ? p - 1 : -1, x < L - 1 ? p + 1 : -1, p - L, p + L, x > 0 ? p - L - 1 : -1, x < L - 1 ? p - L + 1 : -1, x > 0 ? p + L - 1 : -1, x < L - 1 ? p + L + 1 : -1]) {
        if (q < 0 || q >= N || !conhecido[q]) continue;
        const i = q * 4;
        // evita espalhar o preto do contorno para dentro da cor
        const lum = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        const peso = lum < 60 ? 0.15 : 1;
        sr += d[i] * peso; sg += d[i + 1] * peso; sb += d[i + 2] * peso; n += peso;
      }
      if (n > 0) prontos.push([p, sr / n, sg / n, sb / n]);
      else prox.push(p);
    }
    if (!prontos.length) break;
    for (const [p, rr, gg, bb] of prontos) {
      const i = p * 4;
      d[i] = rr; d[i + 1] = gg; d[i + 2] = bb; d[i + 3] = 255;
      conhecido[p] = 1;
    }
    fronteira = prox;
  }
  ctx2d(camada).putImageData(img, 0, 0);
}

export interface OpcoesDuplicarTras {
  escurecer: number; // 0..1
  dx: number;
  dy: number;
  /** atrás do corpo (abaixo da base), logo atrás de cada original, ou no fundo de tudo */
  posicao: 'atras_do_corpo' | 'atras_da_original' | 'fundo';
  espelhar: boolean;
  sufixo: string;
}

/** Peça + todos os descendentes (ex.: braço → antebraço → mão). */
export function membroCompleto(id: string, pose: Pose = poseAtiva()): Camada[] {
  const res: Camada[] = [];
  const visitar = (pid: string) => {
    const c = acharCamada(pid, pose);
    if (!c || res.includes(c)) return;
    res.push(c);
    for (const f of pose.camadas) if (f.paiId === pid) visitar(f.id);
  };
  visitar(id);
  return res;
}

/**
 * Duplica várias peças de uma vez (um membro inteiro) para o lado de trás.
 * A hierarquia entre as cópias é mantida: a cópia do antebraço fica filha da cópia do braço.
 */
export function duplicarMembro(ids: string[], o: OpcoesDuplicarTras): Camada[] {
  const pose = poseAtiva();
  const originais = pose.camadas.filter(c => ids.includes(c.id)); // na ordem de desenho
  if (!originais.length) return [];
  registrar(originais.length > 1 ? 'Duplicar membro para trás' : 'Duplicar peça para trás');
  // eixo do espelho: centro do membro inteiro
  let x0 = Infinity, x1 = -Infinity;
  for (const c of originais) {
    const lim = limitesAlfa(pixelsEfetivos(c, pose));
    if (lim) { x0 = Math.min(x0, lim.x); x1 = Math.max(x1, lim.x + lim.l); }
  }
  const eixo = isFinite(x0) ? (x0 + x1) / 2 : pose.largura / 2;
  const espX = (x: number) => (o.espelhar ? 2 * eixo - x : x) + o.dx;

  const mapa = new Map<string, Camada>();
  for (const orig of originais) {
    const pix = criarCanvas(pose.largura, pose.altura);
    const c = ctx2d(pix);
    c.save();
    if (o.espelhar) { c.translate(2 * eixo + o.dx, o.dy); c.scale(-1, 1); } else c.translate(o.dx, o.dy);
    c.drawImage(pixelsEfetivos(orig, pose), 0, 0);
    c.restore();
    if (o.escurecer > 0) {
      c.save();
      c.globalCompositeOperation = 'source-atop';
      c.fillStyle = `rgba(0,0,0,${o.escurecer})`;
      c.fillRect(0, 0, pix.width, pix.height);
      c.restore();
    }
    const nova = criarCamada(nomeUnico(`${orig.nome}${o.sufixo}`), 'peca', pose, pix);
    if (orig.pivo) nova.pivo = { x: Math.round(espX(orig.pivo.x)), y: orig.pivo.y + o.dy };
    nova.comentario = `Cópia de "${orig.nome}" para o lado de trás.`;
    mapa.set(orig.id, nova);
  }
  // pais: se o pai também foi copiado, a cópia é filha da cópia; senão, do mesmo pai do original
  for (const orig of originais) {
    const nova = mapa.get(orig.id)!;
    nova.paiId = orig.paiId ? mapa.get(orig.paiId)?.id ?? orig.paiId : null;
  }
  // ordem de desenho
  if (o.posicao === 'atras_da_original') {
    for (const orig of originais) pose.camadas.splice(pose.camadas.indexOf(orig), 0, mapa.get(orig.id)!);
  } else {
    let idx = 0;
    if (o.posicao === 'atras_do_corpo') {
      const base = baseSugerida(pose);
      idx = base ? pose.camadas.indexOf(base) : 0;
    }
    pose.camadas.splice(idx, 0, ...originais.map(c => mapa.get(c.id)!));
  }
  const copias = originais.map(c => mapa.get(c.id)!);
  // ativa = a cópia mais alta na hierarquia (para mover o membro todo)
  const raiz = copias.find(c => !copias.some(p => p.id === c.paiId)) ?? copias[0];
  estado.camadaId = raiz.id;
  avisar('estrutura', 'documento');
  return copias;
}

/** Compatibilidade: duplica só a peça ativa. */
export function duplicarParaTras(o: OpcoesDuplicarTras): Camada | null {
  if (!estado.camadaId) return null;
  return duplicarMembro([estado.camadaId], o)[0] ?? null;
}

export function duplicarCamada(): Camada | null {
  const pose = poseAtiva();
  const orig = acharCamada(estado.camadaId);
  if (!orig) return null;
  registrar('Duplicar camada');
  const nova: Camada = { ...orig, id: novoId('cam'), nome: nomeUnico(`${orig.nome} cópia`), canvas: clonarCanvas(orig.canvas),
    pivo: orig.pivo ? { ...orig.pivo } : null, cortes: [...orig.cortes], regiao: orig.regiao ? { ...orig.regiao } : null, expressao: null };
  // cópia de olho/boca não vira outro olho/boca: leva só a versão que está aparecendo
  inserirCamada(nova, pose, pose.camadas.indexOf(orig) + 1);
  avisar('estrutura', 'documento');
  return nova;
}

export function espelharCanvas(c: HTMLCanvasElement, horizontal: boolean): void {
  const copia = clonarCanvas(c);
  const x = ctx2d(c);
  x.save();
  x.clearRect(0, 0, c.width, c.height);
  if (horizontal) { x.translate(c.width, 0); x.scale(-1, 1); } else { x.translate(0, c.height); x.scale(1, -1); }
  x.drawImage(copia, 0, 0);
  x.restore();
}

export function espelharCamada(horizontal: boolean): void {
  const cam = acharCamada(estado.camadaId);
  if (!cam) return;
  registrar(horizontal ? 'Espelhar camada (horizontal)' : 'Espelhar camada (vertical)', [cam.id]);
  espelharCanvas(cam.canvas, horizontal);
  if (cam.pivo) cam.pivo = horizontal ? { x: cam.canvas.width - cam.pivo.x, y: cam.pivo.y } : { x: cam.pivo.x, y: cam.canvas.height - cam.pivo.y };
  avisar('documento', 'rig');
}

/** Troca esquerdo<->direito nos nomes ao espelhar ("braço esq" vira "braço dir"). */
export function trocarLadoNoNome(nome: string): string {
  const pares: [RegExp, string][] = [
    [/esquerd/gi, '\u0001'], [/direit/gi, 'esquerd'], [/\u0001/g, 'direit'],
  ];
  let s = nome;
  for (const [re, sub] of pares) s = s.replace(re, sub);
  s = s.replace(/\besq\b/gi, '\u0002').replace(/\bdir\b/gi, 'esq').replace(/\u0002/g, 'dir');
  return s;
}

/** Cria uma pose nova espelhando outra (ex.: "Lado" virado para o outro lado). Você corrige à mão o que for assimétrico. */
export function espelharPose(origem: Pose): Pose {
  registrar('Espelhar pose');
  let id = `${origem.id}_espelhado`;
  let n = 2;
  while (estado.projeto.poses.some(p => p.id === id)) id = `${origem.id}_espelhado_${n++}`;
  const nova = novaPose(id, `${origem.nome} (espelhado)`, origem.largura, origem.altura);
  const mapaIds = new Map<string, string>();
  for (const c of origem.camadas) mapaIds.set(c.id, novoId('cam'));
  const mapaCaminhos = new Map<string, string>();
  for (const k of origem.caminhos) mapaCaminhos.set(k.id, novoId('cam_bz'));
  nova.camadas = origem.camadas.map(c => {
    const canvas = clonarCanvas(c.canvas);
    espelharCanvas(canvas, true);
    return {
      ...c,
      id: mapaIds.get(c.id)!,
      nome: trocarLadoNoNome(c.nome),
      canvas,
      paiId: c.paiId ? mapaIds.get(c.paiId) ?? null : null,
      pivo: c.pivo ? { x: origem.largura - c.pivo.x, y: c.pivo.y } : null,
      rotacaoTeste: 0,
      cortes: c.cortes.map(id => mapaCaminhos.get(id)).filter((x): x is string => !!x),
      expressao: c.expressao ? espelharExpressao(c.expressao) : null,
      regiao: c.regiao && mapaCaminhos.has(c.regiao.caminhoId) ? { ...c.regiao, caminhoId: mapaCaminhos.get(c.regiao.caminhoId)! } : null,
    };
  });
  // com expressão, o canvas da camada é a versão ativa espelhada
  for (const c of nova.camadas) if (c.expressao) c.canvas = c.expressao.versoes[c.expressao.ativa];
  nova.caminhos = JSON.parse(JSON.stringify(origem.caminhos));
  for (const cam of nova.caminhos) { espelharCaminho(cam, origem.largura); cam.id = mapaCaminhos.get(cam.id)!; cam.nome = trocarLadoNoNome(cam.nome); }
  if (origem.fonte) { nova.fonte = clonarCanvas(origem.fonte); espelharCanvas(nova.fonte, true); }
  nova.comentario = `Espelhada a partir de "${origem.nome}". Confira detalhes assimétricos.`;
  const idx = estado.projeto.poses.indexOf(origem);
  estado.projeto.poses.splice(idx + 1, 0, nova);
  return nova;
}

/** Importa um desenho pronto (PNG transparente) como camada nova, centralizado e reduzido se for grande. */
export function importarDesenho(img: HTMLCanvasElement, nome: string): Camada {
  const pose = poseAtiva();
  registrar('Importar desenho');
  const pix = criarCanvas(pose.largura, pose.altura);
  const escala = Math.min(1, (pose.largura * 0.6) / img.width, (pose.altura * 0.6) / img.height);
  const l = img.width * escala, a = img.height * escala;
  const c = ctx2d(pix);
  c.imageSmoothingQuality = 'high';
  c.drawImage(img, (pose.largura - l) / 2, (pose.altura - a) / 2, l, a);
  const nova = criarCamada(nomeUnico(nome), 'importada', pose, pix);
  inserirCamada(nova, pose);
  avisar('estrutura', 'documento');
  return nova;
}

function espelharExpressao(e: NonNullable<Camada['expressao']>): NonNullable<Camada['expressao']> {
  const versoes: Record<string, HTMLCanvasElement> = {};
  for (const [v, cv] of Object.entries(e.versoes)) { const n = clonarCanvas(cv); espelharCanvas(n, true); versoes[v] = n; }
  // o olho esquerdo (de quem olha) vira o direito depois de espelhar
  const slot = e.slot === 'olho_esq' ? 'olho_dir' : e.slot === 'olho_dir' ? 'olho_esq' : e.slot;
  return { slot, ativa: e.ativa, versoes };
}
