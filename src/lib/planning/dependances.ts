export interface NoeudDependance {
  id: number;
  numero: number;
  dependances: number[]; // ids of the operations it waits for
}

/** Numbers of the operations of a loop, each one waiting for the next; null when there is none. */
export function trouverBoucle(operations: NoeudDependance[]): number[] | null {
  const parId = new Map(operations.map((o) => [o.id, o]));
  const terminees = new Set<number>();
  const chemin: NoeudDependance[] = [];

  function visiter(op: NoeudDependance): number[] | null {
    if (terminees.has(op.id)) return null;
    const position = chemin.indexOf(op);
    if (position >= 0) return chemin.slice(position).map((o) => o.numero);
    chemin.push(op);
    for (const id of op.dependances) {
      const precedente = parId.get(id);
      const boucle = precedente && visiter(precedente);
      if (boucle) return boucle;
    }
    chemin.pop();
    terminees.add(op.id);
    return null;
  }

  for (const op of [...operations].sort((a, b) => a.numero - b.numero)) {
    const boucle = visiter(op);
    if (boucle) {
      // Always start from the smallest number, whatever the order of the data.
      const debut = boucle.indexOf(Math.min(...boucle));
      return [...boucle.slice(debut), ...boucle.slice(0, debut)];
    }
  }
  return null;
}

export function messageBoucle(boucle: number[]): string {
  const liens = boucle.map((n, i) => `l'opération ${n} attend l'opération ${boucle[(i + 1) % boucle.length]}`);
  return `Dépendance circulaire : ${liens.join(", ")}.`;
}
