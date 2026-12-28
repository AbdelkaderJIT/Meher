// What "Suivi du jour" proposes for one operation: the day as it was planned.

const arrondir = (heures: number) => Math.round(heures * 100) / 100;

/** Splits person-hours between workers to the hundredth, so that the sum stays exact. */
export function repartir(heures: number, parts: number): number[] {
  const centiemes = Math.round(heures * 100);
  return Array.from({ length: parts }, (_, i) => (Math.floor(centiemes / parts) + (i < centiemes % parts ? 1 : 0)) / 100);
}

export interface OperationPrevue {
  operationId: number;
  ouvriers: number[];
  nonAffectee: boolean;
  /** Person-hours left before this day. */
  reste: number;
  /** Elapsed hours of planned work on this day, the absence rate included. */
  duree: number;
  /** The planning ends it on this day. */
  finit: boolean;
}

export interface LigneProposee {
  operationId: number;
  ouvrierId: number | null;
  prevu: number;
  travaillees: number;
}

export function proposer({ operationId, ouvriers, nonAffectee, reste, duree, finit }: OperationPrevue): LigneProposee[] {
  const prevu = arrondir(duree);
  // Nobody assigned: no real work is recorded unless the user says who did it.
  if (nonAffectee) return [{ operationId, ouvrierId: null, prevu, travaillees: 0 }];
  const nombre = Math.max(1, ouvriers.length);
  const parts = repartir(finit ? reste : Math.min(reste, arrondir(duree * nombre)), nombre);
  return parts.map((travaillees, i) => ({ operationId, ouvrierId: ouvriers[i] ?? null, prevu, travaillees }));
}

/** What the screen sends back: the lines of the day, and the settings of each operation. */
export interface SaisieJournee {
  lignes: {
    operationId: number;
    ouvrierId: number | null;
    heuresTravaillees: number;
    heuresPerdues: number;
    causeId: number | null;
    remarque: string;
  }[];
  operations: { operationId: number; terminee: boolean; heuresRestantes: number | null }[];
}

/** The day saved as it is shown: what "Valider la journée" sends without any correction. */
export function commePrevu(journee: {
  lignes: { operationId: number; ouvrierId: number | null; travaillees: number; perdues: number; causeId: number | null; remarque: string }[];
  operations: { id: number; terminee: boolean; termineeLe: string | null; heuresRestantes: number | null; verrouillee: boolean }[];
}): SaisieJournee {
  const parId = new Map(journee.operations.map((o) => [o.id, o]));
  const lignes = journee.lignes.filter((l) => !parId.get(l.operationId)!.verrouillee);
  return {
    lignes: lignes.map(({ operationId, ouvrierId, travaillees, perdues, causeId, remarque }) => ({
      operationId,
      ouvrierId,
      heuresTravaillees: travaillees,
      heuresPerdues: perdues,
      causeId,
      remarque,
    })),
    operations: [...new Set(lignes.map((l) => l.operationId))]
      .map((id) => parId.get(id)!)
      .filter((o) => o.termineeLe === null)
      .map((o) => ({ operationId: o.id, terminee: o.terminee, heuresRestantes: o.heuresRestantes })),
  };
}
