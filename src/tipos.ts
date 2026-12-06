// Tipos do projeto: personagem, poses, camadas e caminhos Bézier.
// Tudo que vai para o arquivo .brincolar parte daqui.

export const VERSAO_FORMATO = 2;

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
}

export interface Projeto {
  versao_formato: number;
  id: string;
  nome: string;
  comentario: string;
  poses: Pose[];
  criadoEm: string;
}

export type NomeFerramenta =
  | 'mover' | 'transformar' | 'retangulo' | 'elipse' | 'laco' | 'varinha' | 'porcor'
  | 'bezier' | 'pincel' | 'lapis' | 'borracha' | 'restaurar' | 'balde' | 'contagotas' | 'pivo' | 'zoom';
