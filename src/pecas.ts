// Operações de "peças" (Fase 2): transformar região em camada (com margem nas juntas),
// tapar o buraco que fica no corpo, duplicar peça para trás, espelhar camada/pose, importar desenho pronto.

import { estado, poseAtiva, criarCamada, inserirCamada, avisar, acharCamada, nomeUnico, novaPose } from './estado';
import { registrar } from './historico';
import { caminhoParaMascara, espelharCaminho } from './bezier';
import { clonarCanvas, criarCanvas, ctx2d, expandirMascara, novoId } from './util';
import type { Camada, Pose } from './tipos';
import { compostoVisivel } from './ferramentas/comum';

export interface OpcoesRegiaoParaCamada {
  nome: string;
  origem: 'ativa' | 'visiveis';
  acao: 'copiar' | 'recortar';
  margem: number;
  buraco: 'manual' | 'rascunho';
  paiId: string | null;
  usarSelecao: boolean; // true: usa a seleção de pixels; false: usa o caminho ativo
}

/** Máscara da região: o caminho ativo (fechado) ou a seleção atual. */
export function mascaraDaRegiao(usarSelecao: boolean): HTMLCanvasElement | null {
  const pose = poseAtiva();
  if (usarSelecao) return estado.selecao.mascara ? clonarCanvas(estado.selecao.mascara) : null;
  const c = pose.caminhos.find(x => x.id === estado.caminhoId);
  if (!c || c.nos.length < 3) return null;
  return caminhoParaMascara(c, pose.largura, pose.altura);
}

export function regiaoParaCamada(o: OpcoesRegiaoParaCamada): Camada | null {
  const pose = poseAtiva();
  const regiao = mascaraDaRegiao(o.usarSelecao);
  if (!regiao) return null;
  const ativa = acharCamada(estado.camadaId);
  const fontes = o.origem === 'ativa' ? (ativa ? [ativa] : []) : pose.camadas.filter(c => c.visivel);
  if (!fontes.length) return null;

  registrar(o.acao === 'recortar' ? 'Recortar região para camada' : 'Copiar região para camada', o.acao === 'recortar' ? fontes.map(f => f.id) : []);

  // a peça leva uma margem extra (sobreposição nas juntas) para não abrir fresta ao girar
  const mascaraPeca = o.margem > 0 ? expandirMascara(regiao, o.margem) : regiao;
  const imagemFonte = o.origem === 'ativa' ? clonarCanvas(fontes[0].canvas) : compostoVisivel(pose);
  const pixels = clonarCanvas(imagemFonte);
  const pc = ctx2d(pixels);
  pc.globalCompositeOperation = 'destination-in';
  pc.drawImage(mascaraPeca, 0, 0);

  const nova = criarCamada(nomeUnico(o.nome || 'peça'), 'peca', pose, pixels);
  nova.paiId = o.paiId;

  if (o.acao === 'recortar') {
    for (const f of fontes) {
      const antes = clonarCanvas(f.canvas);
      const fc = ctx2d(f.canvas);
      fc.save();
      fc.globalCompositeOperation = 'destination-out';
      fc.drawImage(regiao, 0, 0);
      fc.restore();
      if (o.buraco === 'rascunho') taparBuraco(f.canvas, antes, regiao);
    }
  }
  // a peça nova entra logo acima da camada mais alta que foi usada
  const indiceTopo = Math.max(...fontes.map(f => pose.camadas.indexOf(f)));
  inserirCamada(nova, pose, indiceTopo + 1);

  // no modo manual, deixamos a área do buraco selecionada para você pintar só ali
  if (o.acao === 'recortar' && o.buraco === 'manual') {
    estado.selecao.combinar(regiao, 'substituir');
  }
  avisar('estrutura', 'documento', 'selecao');
  return nova;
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
  posicao: 'atras_da_original' | 'fundo';
  espelhar: boolean;
}

/** Duplica a peça (ex.: perna da frente) para usar atrás, um pouco mais escura e deslocada. */
export function duplicarParaTras(o: OpcoesDuplicarTras): Camada | null {
  const pose = poseAtiva();
  const orig = acharCamada(estado.camadaId);
  if (!orig) return null;
  registrar('Duplicar peça para trás');
  const pix = criarCanvas(pose.largura, pose.altura);
  const c = ctx2d(pix);
  if (o.espelhar) {
    c.save(); c.translate(pose.largura, 0); c.scale(-1, 1);
    c.drawImage(orig.canvas, -o.dx, o.dy);
    c.restore();
  } else c.drawImage(orig.canvas, o.dx, o.dy);
  if (o.escurecer > 0) {
    c.save();
    c.globalCompositeOperation = 'source-atop';
    c.fillStyle = `rgba(0,0,0,${o.escurecer})`;
    c.fillRect(0, 0, pix.width, pix.height);
    c.restore();
  }
  const nova = criarCamada(nomeUnico(`${orig.nome} trás`), 'peca', pose, pix);
  nova.paiId = orig.paiId;
  if (orig.pivo) nova.pivo = o.espelhar ? { x: pose.largura - orig.pivo.x + o.dx, y: orig.pivo.y + o.dy } : { x: orig.pivo.x + o.dx, y: orig.pivo.y + o.dy };
  nova.comentario = `Cópia de "${orig.nome}" para o lado de trás.`;
  inserirCamada(nova, pose, o.posicao === 'fundo' ? 0 : pose.camadas.indexOf(orig));
  avisar('estrutura', 'documento');
  return nova;
}

export function duplicarCamada(): Camada | null {
  const pose = poseAtiva();
  const orig = acharCamada(estado.camadaId);
  if (!orig) return null;
  registrar('Duplicar camada');
  const nova: Camada = { ...orig, id: novoId('cam'), nome: nomeUnico(`${orig.nome} cópia`), canvas: clonarCanvas(orig.canvas), pivo: orig.pivo ? { ...orig.pivo } : null };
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
    };
  });
  nova.caminhos = JSON.parse(JSON.stringify(origem.caminhos));
  for (const cam of nova.caminhos) { espelharCaminho(cam, origem.largura); cam.id = novoId('cam_bz'); cam.nome = trocarLadoNoNome(cam.nome); }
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
