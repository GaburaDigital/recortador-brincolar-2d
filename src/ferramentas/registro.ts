// Cria uma instância de cada ferramenta e guarda os atalhos de teclado (iguais ao GIMP quando existe).

import type { Visao, Ferramenta } from '../visao';
import type { NomeFerramenta } from '../tipos';
import { FerramentaPintura } from './pintura';
import { FerramentaSelecaoForma, FerramentaLaco, FerramentaVarinha, FerramentaBalde, FerramentaContaGotas, FerramentaZoom } from './simples';
import { FerramentaMover, FerramentaTransformar, FerramentaPivo } from './transformacao';
import { FerramentaBezier } from './bezier';
import { FerramentaAlfinete } from './alfinete';

export interface InfoFerramenta { nome: NomeFerramenta; titulo: string; atalho: string; icone: string }

export const LISTA_FERRAMENTAS: InfoFerramenta[] = [
  { nome: 'mover', titulo: 'Mover', atalho: 'M', icone: 'mover' },
  { nome: 'transformar', titulo: 'Transformar (escala, giro, espelho)', atalho: 'Shift+T', icone: 'transformar' },
  { nome: 'retangulo', titulo: 'Seleção retangular', atalho: 'R', icone: 'retangulo' },
  { nome: 'elipse', titulo: 'Seleção elíptica', atalho: 'E', icone: 'elipse' },
  { nome: 'laco', titulo: 'Laço (seleção livre)', atalho: 'F', icone: 'laco' },
  { nome: 'varinha', titulo: 'Varinha mágica', atalho: 'U', icone: 'varinha' },
  { nome: 'porcor', titulo: 'Selecionar por cor', atalho: 'Shift+O', icone: 'porcor' },
  { nome: 'bezier', titulo: 'Caneta Bézier (regiões)', atalho: 'B', icone: 'bezier' },
  { nome: 'pincel', titulo: 'Pincel', atalho: 'P', icone: 'pincel' },
  { nome: 'lapis', titulo: 'Lápis', atalho: 'N', icone: 'lapis' },
  { nome: 'borracha', titulo: 'Borracha', atalho: 'Shift+E', icone: 'borracha' },
  { nome: 'restaurar', titulo: 'Restaurar do original (pincel)', atalho: 'Y', icone: 'restaurar' },
  { nome: 'balde', titulo: 'Balde de tinta', atalho: 'Shift+B', icone: 'balde' },
  { nome: 'contagotas', titulo: 'Conta-gotas', atalho: 'O', icone: 'contagotas' },
  { nome: 'pivo', titulo: 'Pivô (centro de rotação)', atalho: 'A', icone: 'pivo' },
  { nome: 'alfinete', titulo: 'Alfinete (comentário num ponto)', atalho: 'K', icone: 'alfinete' },
  { nome: 'zoom', titulo: 'Lupa', atalho: 'Z', icone: 'zoom' },
];

export interface Ferramentas {
  mapa: Record<NomeFerramenta, Ferramenta>;
  bezier: FerramentaBezier;
  transformar: FerramentaTransformar;
  mover: FerramentaMover;
}

export function criarFerramentas(v: () => Visao): Ferramentas {
  const bezier = new FerramentaBezier(v);
  const transformar = new FerramentaTransformar(v);
  const mover = new FerramentaMover();
  const mapa: Record<NomeFerramenta, Ferramenta> = {
    mover,
    transformar,
    retangulo: new FerramentaSelecaoForma('retangulo'),
    elipse: new FerramentaSelecaoForma('elipse'),
    laco: new FerramentaLaco(),
    varinha: new FerramentaVarinha('varinha'),
    porcor: new FerramentaVarinha('porcor'),
    bezier,
    pincel: new FerramentaPintura('pincel'),
    lapis: new FerramentaPintura('lapis'),
    borracha: new FerramentaPintura('borracha'),
    restaurar: new FerramentaPintura('restaurar'),
    balde: new FerramentaBalde(),
    contagotas: new FerramentaContaGotas(),
    pivo: new FerramentaPivo(v),
    alfinete: new FerramentaAlfinete(v),
    zoom: new FerramentaZoom(v),
  };
  return { mapa, bezier, transformar, mover };
}
