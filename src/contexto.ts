// Referências preenchidas pelo main.ts (visão e ferramentas), para os comandos e painéis usarem sem import circular.

import type { Visao } from './visao';
import type { Ferramentas } from './ferramentas/registro';
import type { NomeFerramenta } from './tipos';
import { estado } from './estado';

export const ctx = {
  visao: null as unknown as Visao,
  ferramentas: null as unknown as Ferramentas,
};

export function escolherFerramenta(nome: NomeFerramenta): void {
  estado.ferramenta = nome;
  ctx.visao.definirFerramenta(ctx.ferramentas.mapa[nome]);
}
