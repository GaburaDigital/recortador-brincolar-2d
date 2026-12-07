// Tipos do projeto: personagem, poses, camadas e caminhos Bézier.
// Tudo que vai para o arquivo .brincolar parte daqui.

export const VERSAO_FORMATO = 3;

export interface Ponto { x: number; y: number }

/** canto: alças independentes; suave: alças alinhadas; simetrico: alinhadas e do mesmo tamanho (como no Inkscape). */
export type TipoNo = 'canto' | 'suave' | 'simetrico';

/** Nó de um caminho Bézier. As alças são guardadas em coordenadas absolutas do documento. */
export interface NoBezier {
  x: number; y: number;
  /** alça de entrada (vem do nó anterior) */
  ex: number; ey: number;
  /** alça de saída (vai para o próximo nó) */
  sx: number; sy: number;
  tipo: TipoNo;
}

/** Um contorno feito com a caneta. Uma "região" é um caminho com nome. */
export interface Caminho {
  id: string;
  nome: string;
  nos: NoBezier[];
  fechado: boolean;
}

export type TipoCamada = 'base' | 'peca' | 'remendo' | 'importada' | 'desenho';

export interface Camada {
  id: string;
  /** nome que você vê (pode ter acento); o id do arquivo é gerado sem acento */
  nome: string;
  /** pixels da camada, sempre do tamanho da pose */
  canvas: HTMLCanvasElement;
  visivel: boolean;
  opacidade: number;
  travarAlfa: boolean;
  tipo: TipoCamada;
  /** hierarquia: independente da ordem de desenho */
  paiId: string | null;
  /** centro de rotação, em coordenadas do documento */
  pivo: Ponto | null;
  comentario: string;
  /** só para a prévia do rig (graus); não é animação */
  rotacaoTeste: number;
  /**
   * Cortes NÃO destrutivos: ids de caminhos (regiões) que são "furados" desta camada na hora de desenhar/exportar.
   * Os pixels continuam guardados; tirar o id da lista desfaz o corte.
   */
  cortes: string[];
  /** Se a camada é uma peça: de qual região (caminho) ela nasceu e com qual sobreposição. */
  regiao: { caminhoId: string; margem: number } | null;
  /** Se a camada é olho ou boca: as versões (desenhos) e qual está ativa. `canvas` aponta para a versão ativa. */
  expressao: ExpressaoCamada | null;
}

export type SlotExpressao = 'olho_esq' | 'olho_dir' | 'boca';
export const VERSOES_OLHO = ['normal', 'feliz', 'confuso', 'derrotado', 'afetado'] as const;
export const VERSOES_BOCA = ['normal', 'fechada', 'falando1', 'falando2', 'grito'] as const;
export const NOMES_VERSAO: Record<string, string> = {
  normal: 'Normal', feliz: 'Feliz', confuso: 'Confuso', derrotado: 'Derrotado', afetado: 'Afetado',
  fechada: 'Fechada', falando1: 'Falando 1', falando2: 'Falando 2', grito: 'Grito',
};

export interface ExpressaoCamada {
  slot: SlotExpressao;
  versoes: Record<string, HTMLCanvasElement>;
  ativa: string;
}

/** Alfinete numerado na tela, para comentar um ponto exato. */
export interface Alfinete { id: string; n: number; x: number; y: number; texto: string }

/** Rabisco de referência de uma animação (traços por cima da pose). */
export interface Rabisco { id: string; poseId: string; canvas: HTMLCanvasElement; legenda: string }

export interface Animacao {
  id: string;
  nome: string;
  duracao: number;     // segundos (estimativa)
  comentario: string;
  poses: string[];     // em quais poses a animação deve existir
  rabiscos: Rabisco[];
}

export interface ConfigFala {
  sensibilidade: number; // multiplica o volume
  trocaMs: number;       // tempo entre falando1 e falando2
  achatamento: number;   // 0..0.6 quanto a boca achata no volume baixo
  silencio: number;      // abaixo disso: boca fechada
  usarGrito: boolean;
  limiarGrito: number;
}

export interface ConfigPiscada {
  modo: 'achatar' | 'recortar';
  duracaoMs: number;
  intervaloMin: number; // segundos
  intervaloMax: number;
}

export interface Pose {
  id: string;
  nome: string;
  largura: number;
  altura: number;
  /** índice 0 = fundo; último = frente */
  camadas: Camada[];
  caminhos: Caminho[];
  comentario: string;
  /** Imagem original da pose (já sem fundo), guardada para sempre. Peças e o pincel Restaurar pegam pixels daqui. */
  fonte: HTMLCanvasElement | null;
  alfinetes: Alfinete[];
}

export interface Projeto {
  versao_formato: number;
  id: string;
  nome: string;
  comentario: string;
  poses: Pose[];
  criadoEm: string;
  animacoes: Animacao[];
  configFala: ConfigFala;
  configPiscada: ConfigPiscada;
}

export type NomeFerramenta =
  | 'mover' | 'transformar' | 'retangulo' | 'elipse' | 'laco' | 'varinha' | 'porcor'
  | 'bezier' | 'pincel' | 'lapis' | 'borracha' | 'restaurar' | 'balde' | 'contagotas' | 'pivo' | 'alfinete' | 'zoom';
