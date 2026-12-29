// Who is busy when. The load table, "Qui fait quoi" and today's work all read it,
// and the Excel export will: same numbers everywhere.
// Recorded hours (lost hours included) on validated days, planned hours after them.
import { depuisBase, versBase, type Jour } from "@/lib/dates";
import { creerCalendrier, type Calendrier } from "@/lib/planning/calendrier";
import type { StatutProjet } from "@/lib/planning/types";

export interface Absence {
  debut: Jour;
  fin: Jour;
  motif: string;
}

export interface OperationActivite {
  operationId: number;
  projetId: number;
  numero: number;
  nom: string;
  metierId: number;
  necessiteOuvrier: boolean;
  terminee: boolean;
  ouvriers: number[];
  machineId: number | null;
  /** machineId: the machine used that day, which may differ from today's. */
  saisies: { jour: Jour; ouvrierId: number | null; machineId: number | null; heuresTravaillees: number; heuresPerdues: number }[];
  /** Planned work, from the planning engine. */
  troncons: { jour: Jour; debut: number; fin: number }[];
  /** Work left that has no date (blocked, paused): it cannot be in any week. */
  sansDate: number;
}

export interface Activite {
  heuresParJour: number;
  joursOuvres: number[];
  joursFermes: { date: Jour; motif: string }[];
  ouvriers: { id: number; nom: string; actif: boolean; metierId: number; metier: string; absences: Absence[] }[];
  machines: { id: number; nom: string; actif: boolean; absences: Absence[] }[];
  metiers?: { id: number; nom: string }[];
  projets: { id: number; numero: string; statut: StatutProjet; archive: boolean }[];
  operations: OperationActivite[];
}

export interface Occupation {
  jour: Jour;
  operationId: number;
  projetId: number;
  /** Null: nobody is assigned, or the operation needs nobody. */
  ouvrierId: number | null;
  heures: number;
  perdues: number;
  /** Recorded, not planned. */
  reel: boolean;
}

export interface OccupationMachine {
  jour: Jour;
  machineId: number;
  heures: number;
  reel: boolean;
}

const arrondir = (n: number) => Math.round(n * 100) / 100;

/** A line may hold only a remark: it is not work. */
const avecHeures = (saisies: OperationActivite["saisies"]) => saisies.filter((s) => s.heuresTravaillees > 0 || s.heuresPerdues > 0);

export function occupations(operations: Pick<OperationActivite, "operationId" | "projetId" | "ouvriers" | "machineId" | "saisies" | "troncons">[]) {
  const ouvriers: Occupation[] = [];
  const machines: OccupationMachine[] = [];
  for (const o of operations) {
    const base = { operationId: o.operationId, projetId: o.projetId };
    const jours = new Map<Jour, Map<number | null, Occupation>>();
    for (const s of avecHeures(o.saisies)) {
      const duJour = jours.get(s.jour) ?? new Map<number | null, Occupation>();
      jours.set(s.jour, duJour);
      const ligne = duJour.get(s.ouvrierId) ?? { ...base, jour: s.jour, ouvrierId: s.ouvrierId, heures: 0, perdues: 0, reel: true };
      ligne.heures += s.heuresTravaillees + s.heuresPerdues;
      ligne.perdues += s.heuresPerdues;
      duJour.set(s.ouvrierId, ligne);
    }
    for (const [jour, duJour] of jours) {
      ouvriers.push(...duJour.values());
      // Two workers for 4 h occupy the machine for 4 h, not 8. The lines of a day share their machine.
      const machineId = o.saisies.find((s) => s.jour === jour)!.machineId;
      if (machineId !== null) machines.push({ jour, machineId, heures: Math.max(...[...duJour.values()].map((l) => l.heures)), reel: true });
    }
    for (const t of o.troncons) {
      const heures = t.fin - t.debut;
      // Everyone in a team is busy for the whole time.
      for (const ouvrierId of o.ouvriers.length ? o.ouvriers : [null]) ouvriers.push({ ...base, jour: t.jour, ouvrierId, heures, perdues: 0, reel: false });
      if (o.machineId !== null) machines.push({ jour: t.jour, machineId: o.machineId, heures, reel: false });
    }
  }
  return { ouvriers, machines };
}

export function ajouterJours(jour: Jour, nombre: number): Jour {
  const date = versBase(jour);
  date.setUTCDate(date.getUTCDate() + nombre);
  return depuisBase(date);
}

/** The Monday of the week: the key of a week, also across years. */
export function lundi(jour: Jour): Jour {
  return ajouterJours(jour, -((versBase(jour).getUTCDay() + 6) % 7));
}

export const absent = (absences: Absence[], jour: Jour) => absences.find((a) => a.debut <= jour && a.fin >= jour);

/** After closed days and leave. The absence rate is already in the planned hours. */
export function heuresDisponibles(calendrier: Calendrier, absences: Absence[], jours: Jour[], heuresParJour: number): number {
  return jours.filter((j) => calendrier.estOuvre(j) && !absent(absences, j)).length * heuresParJour;
}

export interface LigneCharge {
  id: number;
  nom: string;
  detail: string;
  semaines: { heures: number; disponibles: number | null }[];
  total: number;
}

export const calendrierDe = (a: Pick<Activite, "joursOuvres" | "joursFermes">) =>
  creerCalendrier({ joursOuvres: a.joursOuvres, joursFermes: a.joursFermes.map((f) => f.date) });

/** One project, or all of them: then only real work, never estimations. */
function operationsDe(activite: Activite, projetId?: number) {
  if (projetId !== undefined) return activite.operations.filter((o) => o.projetId === projetId);
  const planifies = new Set(activite.projets.filter((p) => p.statut === "PLANIFIE").map((p) => p.id));
  return activite.operations.filter((o) => !planifies.has(o.projetId));
}

/** The first week with work: of the project, or of the workshop. */
export function premiereSemaine(activite: Activite, projetId?: number): Jour | null {
  const jours = operationsDe(activite, projetId).flatMap((o) => [...avecHeures(o.saisies).map((s) => s.jour), ...o.troncons.map((t) => t.jour)]);
  return jours.length ? lundi(jours.reduce((a, b) => (b < a ? b : a))) : null;
}

const SEMAINES_MAX = 104;

export function tableauCharge(activite: Activite, { depuis, projetId }: { depuis: Jour; projetId?: number }) {
  const calendrier = calendrierDe(activite);
  const operations = operationsDe(activite, projetId);
  const { ouvriers, machines } = occupations(operations);
  const debut = lundi(depuis);
  const dernier = [...ouvriers, ...machines].reduce((max, o) => (o.jour > max ? o.jour : max), debut);
  const semaines: Jour[] = [];
  for (let s = debut; s <= dernier && semaines.length < SEMAINES_MAX; s = ajouterJours(s, 7)) semaines.push(s);
  const rang = new Map(semaines.map((s, i) => [s, i]));
  const jours = semaines.map((s) => Array.from({ length: 7 }, (_, i) => ajouterJours(s, i)));

  const parSemaine = (lignes: { jour: Jour; heures: number }[]) => {
    const sommes = semaines.map(() => 0);
    for (const l of lignes) {
      const i = rang.get(lundi(l.jour));
      if (i !== undefined) sommes[i]! += l.heures;
    }
    return sommes;
  };
  // Sums first, rounding after.
  const ligne = (id: number, nom: string, detail: string, heures: number[], disponibles: (number | null)[]): LigneCharge => ({
    id,
    nom,
    detail,
    semaines: heures.map((h, i) => ({ heures: arrondir(h), disponibles: disponibles[i]! })),
    total: arrondir(heures.reduce((a, b) => a + b, 0)),
  });
  // Someone deactivated gives no more hours; the weeks they did work keep theirs.
  const disponibles = (actif: boolean, absences: Absence[], siennes: { jour: Jour; reel: boolean }[]) => {
    const travaillees = new Set(siennes.filter((o) => o.reel).map((o) => lundi(o.jour)));
    return jours.map((j, i) => (actif || travaillees.has(semaines[i]!) ? heuresDisponibles(calendrier, absences, j, activite.heuresParJour) : 0));
  };
  // Inactive workers and machines only appear with hours.
  const utile = (actif: boolean, l: LigneCharge) => actif || l.total > 0;

  const lignesOuvriers = activite.ouvriers.flatMap((w) => {
    const siennes = ouvriers.filter((o) => o.ouvrierId === w.id);
    const l = ligne(w.id, w.nom, w.metier, parSemaine(siennes), disponibles(w.actif, w.absences, siennes));
    return utile(w.actif, l) ? [{ ...l, metierId: w.metierId }] : [];
  });
  const lignesMachines = activite.machines.flatMap((m) => {
    const siennes = machines.filter((o) => o.machineId === m.id);
    const l = ligne(m.id, m.nom, "Machine", parSemaine(siennes), disponibles(m.actif, m.absences, siennes));
    return utile(m.actif, l) ? [l] : [];
  });

  const metiers = [...new Set(lignesOuvriers.map((l) => l.metierId))].map((metierId) => {
    const siennes = lignesOuvriers.filter((l) => l.metierId === metierId);
    const somme = (valeur: (s: LigneCharge["semaines"][number]) => number) => semaines.map((_, i) => siennes.reduce((t, l) => t + valeur(l.semaines[i]!), 0));
    return ligne(metierId, siennes[0]!.detail, "Total du métier", somme((s) => s.heures), somme((s) => s.disponibles ?? 0));
  });

  // Planned work nobody is assigned to: it would otherwise be missing from the load.
  const libres = operations.filter((o) => o.necessiteOuvrier && !o.ouvriers.length);
  const nonAffectes = [...new Set(libres.map((o) => o.metierId))].flatMap((metierId) => {
    const nom = activite.metiers?.find((m) => m.id === metierId)?.nom ?? "";
    const siennes = new Set(libres.filter((o) => o.metierId === metierId).map((o) => o.operationId));
    const l = ligne(metierId, `Non affectée : ${nom}`, "Aucun ouvrier", parSemaine(ouvriers.filter((o) => o.ouvrierId === null && siennes.has(o.operationId))), semaines.map(() => null));
    return l.total > 0 ? [l] : [];
  });

  return {
    semaines,
    ouvriers: lignesOuvriers,
    machines: lignesMachines,
    metiers,
    nonAffectes,
    sansDate: arrondir(operations.reduce((t, o) => t + o.sansDate, 0)),
    estimation: activite.projets.find((p) => p.id === projetId)?.statut === "PLANIFIE",
  };
}

export function quiFaitQuoi(activite: Activite, { jours, projetId }: { jours: Jour[]; projetId?: number }) {
  const operations = operationsDe(activite, projetId);
  const parId = new Map(operations.map((o) => [o.operationId, o]));
  const numeros = new Map(activite.projets.map((p) => [p.id, p.numero]));
  const { ouvriers } = occupations(operations);
  const fermes = new Map(activite.joursFermes.map((f) => [f.date, f.motif]));
  const voulus = new Set(jours);
  const retenues = ouvriers.filter((o) => voulus.has(o.jour));

  const travaux = (ouvrierId: number | null, jour: Jour) =>
    retenues
      .filter((o) => o.ouvrierId === ouvrierId && o.jour === jour)
      .map((o) => {
        const { numero, nom } = parId.get(o.operationId)!;
        return { operationId: o.operationId, projet: numeros.get(o.projetId)!, numero, nom, heures: arrondir(o.heures), perdues: arrondir(o.perdues), reel: o.reel };
      })
      .sort((a, b) => a.projet.localeCompare(b.projet) || a.numero - b.numero);

  const lignes = [
    ...activite.ouvriers
      .filter((w) => w.actif || retenues.some((o) => o.ouvrierId === w.id))
      .map((w) => ({
        id: w.id,
        nom: w.nom,
        metier: w.metier,
        jours: jours.map((j) => {
          const a = absent(w.absences, j);
          return { date: j, absence: a ? a.motif || "Absent" : null, travaux: travaux(w.id, j) };
        }),
      })),
    // Heat treatment, drying… and what nobody is assigned to.
    ...(retenues.some((o) => o.ouvrierId === null)
      ? [{ id: 0, nom: "Sans ouvrier", metier: "", jours: jours.map((j) => ({ date: j, absence: null, travaux: travaux(null, j) })) }]
      : []),
  ];
  return { jours: jours.map((date) => ({ date, ferme: fermes.get(date) ?? null })), lignes };
}

/** The workshop on one day, and the hours lost since the first of its month. */
export function resumeDuJour(activite: Activite, jour: Jour) {
  const ouvert = calendrierDe(activite).estOuvre(jour);
  const lignes = quiFaitQuoi(activite, { jours: [jour] }).lignes.filter((l) => l.id !== 0);
  const actifs = new Set(activite.ouvriers.filter((w) => w.actif).map((w) => w.id));
  const auTravail = lignes.filter((l) => l.jours[0]!.travaux.length).length;
  const absents = lignes.filter((l) => actifs.has(l.id) && !l.jours[0]!.travaux.length && l.jours[0]!.absence).length;
  const libres = lignes.filter((l) => actifs.has(l.id) && !l.jours[0]!.travaux.length && !l.jours[0]!.absence).length;
  const mois = jour.slice(0, 7);
  const perdues = activite.operations.flatMap((o) => o.saisies).filter((s) => s.jour.startsWith(mois) && s.jour <= jour).reduce((t, s) => t + s.heuresPerdues, 0);
  return { ouvert, auTravail, absents: ouvert ? absents : 0, sansOperation: ouvert ? libres : 0, perdues: arrondir(perdues) };
}

/** "001" for "P-2027-001", unless two projects would then look the same. */
export function etiquettesProjets(numeros: string[]): string[] {
  const court = (numero: string) => numero.split("-").at(-1)!;
  return numeros.map((n) => (numeros.filter((x) => court(x) === court(n)).length > 1 ? n : court(n)));
}
