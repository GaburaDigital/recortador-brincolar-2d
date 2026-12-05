// Prévia do rig: calcula a transformação de cada peça seguindo a hierarquia pai/filho,
// girando em torno do pivô. Funciona como os nós Node2D da Godot: o filho herda o giro do pai.

import type { Camada, Pose } from './tipos';

export function matrizLocal(c: Camada): DOMMatrix {
  const m = new DOMMatrix();
  if (!c.rotacaoTeste) return m;
  const p = c.pivo ?? { x: 0, y: 0 };
  return m.translate(p.x, p.y).rotate(c.rotacaoTeste).translate(-p.x, -p.y);
}

/** Matriz final (mundo) de cada camada. Ciclos são ignorados por segurança. */
export function matrizesMundo(pose: Pose): Map<string, DOMMatrix> {
  const res = new Map<string, DOMMatrix>();
  const porId = new Map(pose.camadas.map(c => [c.id, c]));
  const calc = (c: Camada, pilha: Set<string>): DOMMatrix => {
    const pronta = res.get(c.id);
    if (pronta) return pronta;
    let m = matrizLocal(c);
    const pai = c.paiId ? porId.get(c.paiId) : undefined;
    if (pai && !pilha.has(pai.id)) {
      pilha.add(c.id);
      m = calc(pai, pilha).multiply(m);
    }
    res.set(c.id, m);
    return m;
  };
  for (const c of pose.camadas) calc(c, new Set());
  return res;
}

/** Posição do pivô no mundo (para desenhar a marca no lugar certo durante a prévia). */
export function pivoMundo(c: Camada, mundo: Map<string, DOMMatrix>): { x: number; y: number } | null {
  if (!c.pivo) return null;
  const m = mundo.get(c.id) ?? new DOMMatrix();
  const p = m.transformPoint(new DOMPoint(c.pivo.x, c.pivo.y));
  return { x: p.x, y: p.y };
}

export function zerarRig(pose: Pose): void {
  for (const c of pose.camadas) c.rotacaoTeste = 0;
}
