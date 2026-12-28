import type { Jour } from "@/lib/dates";
import { creerCalendrier, type Axe } from "./calendrier";
import { messageBoucle, trouverBoucle } from "./dependances";
import type {
  DonneesPlanning,
  OperationAPlanifier,
  OperationPlanifiee,
  Planning,
  Priorite,
  ProjetAPlanifier,
  ProjetPlanifie,
  Raison,
  Ressource,
} from "./types";

// The planning engine: a pure function, data in, schedule out.
//
// Time is a number of units since the morning of the origin, on an axis that
// holds only working days. Unit = 1/2520 of a hundredth of an hour: whole
// numbers, so that dividing between 2 to 10 workers is exact and two events of
// the same moment are really equal.
//
// A moment between two days belongs to both: work that ends there ends in the
// evening, work that starts there starts the next morning.

const UNITES_PAR_HEURE = 252_000;
const RANG_PRIORITE: Record<Priorite, number> = { URGENTE: 0, HAUTE: 1, NORMALE: 2 };

/** A worker or a machine, with its unavailable days as [first, end[ on the axis. */
interface Moyen {
  type: "OUVRIER" | "MACHINE";
  id: number;
  nom: string;
  absences: [number, number][];
}

interface Tache {
  projet: ProjetAPlanifier;
  op: OperationAPlanifier;
  moyens: Moyen[];
  /** From when an operation in progress keeps each of them: the day of its assignment. */
  gardeDepuis: Map<Moyen, number>;
  duree: number;
  plancher: number; // never planned before
  jourPlancher: Jour; // the same, not moved to the start of the planning
  raisonPlancher: Raison;
  blocages: Raison[]; // what prevented the start the last time it was tried
  debut: number | null;
  fin: number | null;
  troncons: { index: number; debut: number; fin: number }[];
  marge: number | null;
}

interface Contexte {
  axe: Axe;
  parJour: number; // length of a day
  debut: number; // first moment that can be planned
  donnees: DonneesPlanning;
  ouvriers: Map<number, Moyen>;
  machines: Map<number, Moyen>;
  /** First day on which work can follow something finished on `jour`. */
  indexApres(jour: Jour): number;
  premierOuvre(jour: Jour): Jour;
  suivant(jour: Jour): Jour;
}

const estActif = (p: ProjetAPlanifier) => p.statut === "EN_COURS" || p.statut === "EN_PAUSE";
const min = (jours: Jour[]) => jours.reduce((a, b) => (b < a ? b : a));
const max = (jours: Jour[]) => jours.reduce((a, b) => (b > a ? b : a));

export function planifier(entree: DonneesPlanning): Planning {
  const donnees = ordonner(entree);
  verifier(donnees);

  const calendrier = creerCalendrier(donnees);
  const { aujourdhui, dernierJourValide, projets } = donnees;
  const actifs = projets.filter(estActif);

  const apresValidation = dernierJourValide && calendrier.suivant(dernierJourValide);
  const debutPlanification = apresValidation ?? calendrier.premierOuvre(actifs.length ? min(actifs.map((p) => p.dateDebut)) : aujourdhui);

  // A project that is not launched is calculated as if it were launched today,
  // which can be before the start of all the active projects.
  const lances = projets.filter((p) => p.statut === "PLANIFIE").map((p) => ({ ...p, statut: "EN_COURS" as const, lanceLe: aujourdhui }));
  const debutEstimation = (p: ProjetAPlanifier) => apresValidation ?? min([debutPlanification, calendrier.premierOuvre(max([p.dateDebut, aujourdhui]))]);

  const origine = min([debutPlanification, ...actifs.map((p) => calendrier.premierOuvre(p.dateDebut)), ...lances.map(debutEstimation)]);
  const axe = calendrier.axe(origine);
  const indexApres = (jour: Jour) => axe.index(calendrier.suivant(jour));
  const parJour = Math.round(donnees.heuresParJour * UNITES_PAR_HEURE);
  const moyens = (type: Moyen["type"], ressources: Ressource[]) =>
    new Map(
      ressources.map((r): [number, Moyen] => [
        r.id,
        { type, id: r.id, nom: r.nom, absences: r.indisponibilites.map((i) => [axe.index(i.debut), indexApres(i.fin)]) },
      ]),
    );
  const contexte: Contexte = {
    axe,
    parJour,
    debut: axe.index(debutPlanification) * parJour,
    donnees,
    ouvriers: moyens("OUVRIER", donnees.ouvriers),
    machines: moyens("MACHINE", donnees.machines),
    indexApres,
    premierOuvre: calendrier.premierOuvre,
    suivant: calendrier.suivant,
  };

  const tachesActives = simuler(actifs, contexte);
  const aValider = (t: Tache) => t.debut !== null && jourDebut(t, contexte) < aujourdhui;
  const passeAValider = tachesActives.some(aValider);

  const resultat = (projet: ProjetAPlanifier, taches: Tache[]): ProjetPlanifie =>
    assembler(projet, taches.filter((t) => t.projet === projet), contexte, passeAValider);

  const joursAValider: Jour[] = [];
  if (actifs.length) for (let j = debutPlanification; j < aujourdhui; j = calendrier.suivant(j)) joursAValider.push(j);

  return {
    origine,
    debutPlanification,
    joursAValider,
    projets: projets.map((p) => {
      const lance = lances.find((l) => l.id === p.id);
      if (!lance) return resultat(p, estActif(p) ? tachesActives : []);
      // Each planned project is alone with the active ones: they must not compete with each other.
      const debut = axe.index(debutEstimation(lance)) * parJour;
      return { ...resultat(lance, simuler([...actifs, lance], { ...contexte, debut })), estimation: true };
    }),
  };
}

/** Same data, same result, whatever the order in which it was read. */
function ordonner(donnees: DonneesPlanning): DonneesPlanning {
  const parId = (a: { id: number }, b: { id: number }) => a.id - b.id;
  return {
    ...donnees,
    projets: donnees.projets.toSorted(parId).map((p) => ({
      ...p,
      operations: p.operations.toSorted((a, b) => a.ordre - b.ordre || a.id - b.id).map((o) => ({ ...o, ouvriers: o.ouvriers.toSorted(parId) })),
    })),
  };
}

function verifier({ heuresParJour, tauxAbsence, projets }: DonneesPlanning) {
  if (!(heuresParJour > 0 && heuresParJour <= 24)) throw new Error("Le nombre d'heures par jour doit être compris entre 0 et 24.");
  if (!(tauxAbsence >= 0 && tauxAbsence < 1)) throw new Error("Le taux d'absence doit être compris entre 0 et 100 %.");
  for (const { numero, operations } of projets) {
    const boucle = trouverBoucle(operations);
    if (boucle) throw new Error(`${numero} : ${messageBoucle(boucle)}`);
    const ids = new Set(operations.map((o) => o.id));
    for (const o of operations) {
      if (o.dependances.some((id) => !ids.has(id))) throw new Error(`${numero}: operation ${o.numero} depends on an operation outside its project`);
    }
  }
}

// ---------------------------------------------------------------- Simulation

function creerTache(projet: ProjetAPlanifier, op: OperationAPlanifier, contexte: Contexte): Tache {
  const { axe, parJour, donnees } = contexte;
  const trouver = (moyens: Map<number, Moyen>, id: number) => {
    const moyen = moyens.get(id);
    if (!moyen) throw new Error(`${projet.numero}: unknown worker or machine ${id} on operation ${op.numero}`);
    return moyen;
  };
  const ouvriers = op.ouvriers.map((o) => ({ moyen: trouver(contexte.ouvriers, o.id), affecteLe: o.affecteLe }));
  const machine = op.machine && { moyen: trouver(contexte.machines, op.machine.id), affecteeLe: op.machine.affecteeLe };

  const planchers: Extract<Raison, { jour: Jour }>[] = [
    { type: "DEBUT_PROJET", jour: projet.dateDebut },
    ...(projet.lanceLe ? [{ type: "PROJET_LANCE" as const, jour: projet.lanceLe }] : []),
    { type: "OPERATION_CREEE", jour: op.creeeLe },
    ...ouvriers.map((o) => ({ type: "OUVRIER_AFFECTE" as const, jour: o.affecteLe, nom: o.moyen.nom })),
    ...(machine ? [{ type: "MACHINE_AFFECTEE" as const, jour: machine.affecteeLe, nom: machine.moyen.nom }] : []),
  ];
  const debutDe = (r: { jour: Jour }) => axe.index(r.jour) * parJour;
  const affectations = [...ouvriers.map((o) => ({ moyen: o.moyen, jour: o.affecteLe })), ...(machine ? [{ moyen: machine.moyen, jour: machine.affecteeLe }] : [])];
  const plusTard = planchers.reduce((a, b) => (debutDe(b) > debutDe(a) ? b : a));
  const raisonPlancher: Raison = debutDe(plusTard) < contexte.debut || plusTard.jour < axe.jour(0) ? { type: "DEBUT_PLANIFICATION" } : plusTard;

  // Nobody assigned: planned as if one worker were free. The absence rate only
  // concerns work done by people, not heat treatment or drying.
  const faitParDesOuvriers = ouvriers.length > 0 || op.necessiteOuvrier;
  const heures = op.heuresRestantes / Math.max(1, ouvriers.length) / (faitParDesOuvriers ? 1 - donnees.tauxAbsence : 1);
  return {
    projet,
    op,
    moyens: affectations.map((a) => a.moyen),
    gardeDepuis: new Map(affectations.map((a) => [a.moyen, debutDe(a)])),
    duree: Math.max(0, Math.round(heures * UNITES_PAR_HEURE)),
    plancher: Math.max(contexte.debut, debutDe(plusTard)),
    jourPlancher: contexte.premierOuvre(plusTard.jour),
    raisonPlancher,
    blocages: [],
    debut: null,
    fin: null,
    troncons: [],
    marge: null,
  };
}

function comparer(a: Tache, b: Tache): number {
  const enCours = (t: Tache) => (t.op.statut === "EN_COURS" ? 0 : 1);
  const livraison = (t: Tache) => t.projet.livraisonPromise ?? "9999-12-31";
  return (
    enCours(a) - enCours(b) || // a worker always finishes the current operation
    RANG_PRIORITE[a.projet.priorite] - RANG_PRIORITE[b.projet.priorite] ||
    (livraison(a) < livraison(b) ? -1 : livraison(a) > livraison(b) ? 1 : 0) ||
    a.projet.id - b.projet.id ||
    a.op.ordre - b.op.ordre ||
    a.op.id - b.op.id
  );
}

const estAbsent = (moyen: Moyen, index: number) => moyen.absences.some(([debut, fin]) => index >= debut && index < fin);
const estOuvert = (tache: Tache, index: number) => !tache.moyens.some((m) => estAbsent(m, index));

/** Plans the unfinished operations of these projects together. */
function simuler(projets: ProjetAPlanifier[], contexte: Contexte): Tache[] {
  const { parJour } = contexte;
  const operations = new Map(projets.flatMap((p) => p.operations.map((o) => [o.id, o])));
  const taches = projets.flatMap((p) => p.operations.filter((o) => o.statut !== "TERMINEE").map((o) => creerTache(p, o, contexte)));
  const parOperation = new Map(taches.map((t) => [t.op.id, t]));
  const occupations = new Map<Moyen, Tache>(); // last operation started on each worker and machine
  const commencees: Tache[] = [];

  /** When the operations it waits for are finished; Infinity while one of them has no end. */
  const finDependance = (id: number): number => {
    const tache = parOperation.get(id);
    if (tache) return tache.fin ?? Infinity;
    const { finReelle } = operations.get(id)!;
    return finReelle ? contexte.indexApres(finReelle) * parJour : 0;
  };
  const pretA = (t: Tache) => (t.op.statut === "EN_COURS" ? t.plancher : Math.max(t.plancher, ...t.op.dependances.map(finDependance)));

  function blocages(tache: Tache, instant: number): { raisons: Raison[]; jusqua: number } {
    const raisons: Raison[] = [];
    let jusqua = Infinity;
    const index = Math.floor(instant / parJour);
    // An operation in progress keeps its worker and machine, even if one is absent this morning.
    const garde = tache.op.statut === "EN_COURS" && instant === contexte.debut;
    for (const moyen of tache.moyens) {
      const dernier = occupations.get(moyen);
      const occupe = dernier && dernier.fin! > instant ? dernier : undefined;
      // An operation in progress that cannot continue yet still keeps its worker: nothing new for them.
      const occupant = occupe ?? (tache.op.statut === "EN_COURS" ? undefined : enCours.find((t) => t.debut === null && t.gardeDepuis.get(moyen)! <= instant));
      const { type, nom } = moyen;
      if (occupant) {
        const sur = { nom, operationId: occupant.op.id, numero: occupant.op.numero, projet: occupant.projet.numero, memeProjet: occupant.projet.id === tache.projet.id };
        raisons.push(type === "OUVRIER" ? { type: "OUVRIER_OCCUPE", ...sur } : { type: "MACHINE_OCCUPEE", ...sur });
        jusqua = Math.min(jusqua, occupant.fin ?? Infinity); // without an end yet, its own start is the next event
      } else if (!garde && estAbsent(moyen, index)) {
        raisons.push({ type: type === "OUVRIER" ? "OUVRIER_ABSENT" : "MACHINE_INDISPONIBLE", nom });
        jusqua = Math.min(jusqua, (index + 1) * parJour);
      }
    }
    return { raisons, jusqua };
  }

  function commencer(tache: Tache, instant: number) {
    tache.debut = instant;
    tache.troncons = avancer(tache, instant, parJour);
    tache.fin = tache.troncons.at(-1)?.fin ?? instant;
    for (const moyen of tache.moyens) occupations.set(moyen, tache);
    commencees.push(tache);
  }

  let attente = taches.filter((t) => t.op.statut !== "BLOQUEE" && (t.projet.statut !== "EN_PAUSE" || t.op.statut === "EN_COURS")).sort(comparer);
  const enCours = attente.filter((t) => t.op.statut === "EN_COURS");
  let instant = contexte.debut;
  while (instant < Infinity) {
    let prochain = Infinity;
    for (let i = 0; i < attente.length; i++) {
      const tache = attente[i]!;
      const pret = pretA(tache);
      if (pret > instant) {
        prochain = Math.min(prochain, pret);
        continue;
      }
      const { raisons, jusqua } = blocages(tache, instant);
      if (raisons.length) {
        tache.blocages = raisons;
        prochain = Math.min(prochain, jusqua);
        continue;
      }
      commencer(tache, instant);
      attente = attente.filter((t) => t !== tache);
      // What it frees at once (no work left), or when it ends, can matter to any other: start again from the top.
      i = -1;
      prochain = Infinity;
    }
    instant = prochain;
  }

  calculerMarges(projets, commencees, contexte);
  for (const t of taches) if (t.debut !== null && !t.blocages.length) t.blocages = raisonsDebut(t);
  return taches;

  function raisonsDebut(t: Tache): Raison[] {
    if (t.op.statut === "EN_COURS") return [{ type: "DEJA_EN_COURS" }];
    const attendues = t.op.dependances.filter((id) => finDependance(id) === t.debut).map((id) => operations.get(id)!);
    if (!attendues.length) return [t.raisonPlancher];
    return attendues.sort((a, b) => a.numero - b.numero).map((o) => ({ type: "ATTEND_OPERATION", operationId: o.id, numero: o.numero }));
  }
}

/** The work of an operation from a moment, day by day, pausing when a worker or the machine is absent. */
function avancer(tache: Tache, depuis: number, parJour: number): Tache["troncons"] {
  const troncons: Tache["troncons"] = [];
  let reste = tache.duree;
  for (let index = Math.floor(depuis / parJour), debut = depuis; reste > 0; index++, debut = index * parJour) {
    if (!estOuvert(tache, index)) continue;
    const fin = Math.min(debut + reste, (index + 1) * parJour);
    troncons.push({ index, debut, fin });
    reste -= fin - debut;
  }
  return troncons;
}

// ---------------------------------------------------------------- Margin

/**
 * Backwards from the end of each project, through the dependencies and the
 * order of work on each worker and machine, across projects.
 */
function calculerMarges(projets: ProjetAPlanifier[], commencees: Tache[], { parJour }: Contexte) {
  const finProjet = new Map(projets.map((p) => [p.id, finDuProjet(p, commencees.filter((t) => t.projet === p))]));
  const finAuPlusTardOperation = new Map<number, number>(); // imposed by the operations that wait for it
  const finAuPlusTardMoyen = new Map<Moyen, number>(); // imposed by the next operation of the worker or machine

  // The reverse order of the starts: every operation comes after all those that follow it.
  for (const tache of commencees.toReversed()) {
    const fin = finProjet.get(tache.projet.id)!;
    const limite = Math.min(fin, finAuPlusTardOperation.get(tache.op.id) ?? Infinity, ...tache.moyens.map((m) => finAuPlusTardMoyen.get(m) ?? Infinity));

    // Hours the operation could still use between its end and that limit: days of absence are not a margin.
    if (fin < Infinity) {
      tache.marge = 0;
      for (let index = Math.floor(tache.fin! / parJour); index * parJour < limite; index++) {
        if (estOuvert(tache, index)) tache.marge += Math.min(limite, (index + 1) * parJour) - Math.max(tache.fin!, index * parJour);
      }
    }

    const debut = reculer(tache, limite, parJour);
    for (const id of tache.op.dependances) finAuPlusTardOperation.set(id, Math.min(debut, finAuPlusTardOperation.get(id) ?? Infinity));
    for (const m of tache.moyens) finAuPlusTardMoyen.set(m, debut);
  }
}

/** End of a project; Infinity when it is "à confirmer". */
function finDuProjet(projet: ProjetAPlanifier, commencees: Tache[]): number {
  const restantes = projet.operations.filter((o) => o.statut !== "TERMINEE").length;
  if (restantes > commencees.length || (restantes > 0 && projet.statut === "EN_PAUSE")) return Infinity;
  return Math.max(0, ...commencees.map((t) => t.fin!));
}

/** Latest start that still ends the operation at `limite`. */
function reculer(tache: Tache, limite: number, parJour: number): number {
  if (limite === Infinity) return Infinity;
  let instant = limite;
  let reste = tache.duree;
  for (let index = Math.ceil(limite / parJour) - 1, fin = limite; reste > 0; index--, fin = (index + 1) * parJour) {
    if (index >= 0 && !estOuvert(tache, index)) continue;
    instant = Math.max(fin - reste, index * parJour);
    reste -= fin - instant;
  }
  return instant;
}

// ---------------------------------------------------------------- Result

// Without work left, an operation is shown at the end of what comes before, but never before it may start.
const jourSansTravail = (t: Tache, { axe, parJour }: Contexte) => axe.jour(Math.max(Math.ceil(t.fin! / parJour) - 1, Math.floor(t.plancher / parJour)));
const jourDebut = (t: Tache, c: Contexte) => (t.troncons.length ? c.axe.jour(t.troncons[0]!.index) : jourSansTravail(t, c));
const jourFin = (t: Tache, c: Contexte) => (t.troncons.length ? c.axe.jour(t.troncons.at(-1)!.index) : jourSansTravail(t, c));

function assembler(projet: ProjetAPlanifier, taches: Tache[], contexte: Contexte, passeAValider: boolean): ProjetPlanifie {
  const { donnees, parJour, axe } = contexte;
  const enHeures = (unites: number) => unites / UNITES_PAR_HEURE;
  const parOperation = new Map(taches.map((t) => [t.op.id, t]));
  const planifiees = taches.filter((t) => t.debut !== null);
  const restantes = projet.operations.filter((o) => o.statut !== "TERMINEE");

  const sansDate = (op: OperationAPlanifier): Raison[] => {
    if (projet.statut === "LIVRE" || op.statut === "TERMINEE") return [];
    if (op.statut === "BLOQUEE") return [{ type: "OPERATION_BLOQUEE" }];
    if (projet.statut === "EN_PAUSE") return [{ type: "PROJET_EN_PAUSE" }];
    return projet.operations
      .filter((o) => op.dependances.includes(o.id) && parOperation.has(o.id) && parOperation.get(o.id)!.debut === null)
      .sort((a, b) => a.numero - b.numero)
      .map((o) => ({ type: "ATTEND_OPERATION", operationId: o.id, numero: o.numero }));
  };

  const jourPret = (t: Tache) =>
    max([
      t.jourPlancher,
      ...t.op.dependances.map((id) => {
        const avant = parOperation.get(id);
        // Work that ends in the evening frees the next one the following morning.
        if (avant) return axe.jour(Math.floor(avant.fin! / parJour));
        return contexte.suivant(projet.operations.find((o) => o.id === id)!.finReelle!);
      }),
    ]);

  const operations = projet.operations.map((op): OperationPlanifiee => {
    const t = parOperation.get(op.id);
    const commun = {
      operationId: op.id,
      numero: op.numero,
      nonAffectee: op.statut !== "TERMINEE" && op.necessiteOuvrier && op.ouvriers.length === 0,
    };
    if (!t || t.debut === null) {
      return { ...commun, debut: op.debutReel, fin: op.finReelle, heureDebut: null, heureFin: null, marge: null, troncons: [], pretDepuis: null, aValider: false, raisons: sansDate(op) };
    }
    return {
      ...commun,
      debut: op.debutReel ?? jourDebut(t, contexte),
      fin: jourFin(t, contexte),
      heureDebut: enHeures(t.debut),
      heureFin: enHeures(t.fin!),
      marge: t.marge === null ? null : enHeures(t.marge),
      troncons: t.troncons.map(({ index, debut, fin }) => ({ jour: axe.jour(index), debut: enHeures(debut - index * parJour), fin: enHeures(fin - index * parJour) })),
      pretDepuis: op.statut === "A_FAIRE" ? jourPret(t) : null,
      aValider: jourDebut(t, contexte) < donnees.aujourdhui,
      raisons: t.blocages,
    };
  });

  const aConfirmer = estActif(projet) && finDuProjet(projet, planifiees) === Infinity;
  const fins = operations.flatMap((o) => o.fin ?? []);
  return {
    projetId: projet.id,
    fin: aConfirmer || !fins.length ? null : max(fins),
    heureFin: aConfirmer || !planifiees.length ? null : enHeures(Math.max(...planifiees.map((t) => t.fin!))),
    aConfirmer,
    estimation: false,
    provisoire: passeAValider && restantes.length > 0 && projet.statut !== "LIVRE",
    nonFiable: projet.statut !== "LIVRE" && operations.some((o) => o.nonAffectee),
    operations,
  };
}
