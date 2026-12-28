import type { DonneesPlanning, Indisponibilite, OperationAPlanifier, Planning, ProjetAPlanifier, StatutOperation } from "@/lib/planning/types";
import exemple from "../../../donnees-exemple/chaudiere-vapeur-2t.json";

// ---------------------------------------------------------------- The example file

const CREE_LE = "2026-12-28";
const idOuvrier = (nom: string) => rang(exemple.ouvriers.map((o) => o.nom), nom);
const idMachine = (nom: string) => rang(exemple.machines, nom);

function rang(noms: string[], nom: string): number {
  const index = noms.indexOf(nom);
  if (index < 0) throw new Error(`Unknown in the example: ${nom}`);
  return index + 1;
}

/** The project of the example file; `suivi` keeps its statuses and real hours. */
export function projetExemple(options: { suivi: boolean } & Partial<ProjetAPlanifier>): ProjetAPlanifier {
  const { suivi, ...projet } = options;
  const base = (projet.id ?? 1) * 1000;
  return {
    id: 1,
    numero: "P-2027-001",
    priorite: "NORMALE",
    statut: "EN_COURS",
    dateDebut: exemple.projet.dateDebut,
    livraisonPromise: exemple.projet.livraisonPromise,
    lanceLe: CREE_LE,
    operations: exemple.operations.map((o, ordre) => ({
      id: base + o.numero,
      numero: o.numero,
      ordre,
      necessiteOuvrier: o.metier !== "Machine seule",
      statut: suivi ? (o.statut as StatutOperation) : "A_FAIRE",
      heuresRestantes: suivi ? Math.max(0, o.heuresPrevues - o.heuresReelles) : o.heuresPrevues,
      debutReel: suivi ? o.debutReel : null,
      finReelle: suivi ? o.finReelle : null,
      creeeLe: CREE_LE,
      machine: o.machine ? { id: idMachine(o.machine), affecteeLe: CREE_LE } : null,
      ouvriers: o.ouvriers.map((nom) => ({ id: idOuvrier(nom), affecteLe: CREE_LE })),
      dependances: o.dependances.map((n) => base + n),
    })),
    ...projet,
  };
}

export function donneesExemple(
  projets: ProjetAPlanifier[],
  options: Partial<DonneesPlanning> & { absences?: Record<string, Indisponibilite[]> } = {},
): DonneesPlanning {
  const { absences = {}, ...reste } = options;
  return {
    aujourdhui: "2027-01-04",
    dernierJourValide: null,
    heuresParJour: 8,
    joursOuvres: [1, 2, 3, 4, 5],
    joursFermes: [],
    tauxAbsence: 0,
    ouvriers: exemple.ouvriers.map((o, i) => ({ id: i + 1, nom: o.nom, indisponibilites: absences[o.nom] ?? [] })),
    machines: exemple.machines.map((nom, i) => ({ id: i + 1, nom, indisponibilites: absences[nom] ?? [] })),
    projets,
    ...reste,
  };
}

// ---------------------------------------------------------------- Small workshops

export const OUVRIERS = ["Soudeur 1", "Soudeur 2", "Soudeur 3", "Chaudronnier 1"] as const;
export const MACHINES = ["Rouleuse", "Four"] as const;
type Nom = (typeof OUVRIERS)[number];

interface OptionsOperation extends Partial<Omit<OperationAPlanifier, "ouvriers" | "machine" | "dependances">> {
  ouvriers?: Nom[];
  machine?: (typeof MACHINES)[number];
  attend?: number[];
  affecteLe?: string;
  machineAffecteeLe?: string;
}

export function op(numero: number, heuresRestantes: number, options: OptionsOperation = {}) {
  const { ouvriers = [], machine, attend = [], affecteLe = CREE_LE, machineAffecteeLe = CREE_LE, ...reste } = options;
  return (idProjet: number): OperationAPlanifier => ({
    id: idProjet * 1000 + numero,
    numero,
    ordre: numero,
    necessiteOuvrier: true,
    statut: "A_FAIRE",
    heuresRestantes,
    debutReel: null,
    finReelle: null,
    creeeLe: CREE_LE,
    machine: machine ? { id: MACHINES.indexOf(machine) + 1, affecteeLe: machineAffecteeLe } : null,
    ouvriers: ouvriers.map((nom) => ({ id: OUVRIERS.indexOf(nom) + 1, affecteLe })),
    dependances: attend.map((n) => idProjet * 1000 + n),
    ...reste,
  });
}

/** Project n, numbered P-n, that starts on Monday 04/01/2027. */
export function projet(id: number, operations: ReturnType<typeof op>[], options: Partial<ProjetAPlanifier> = {}): ProjetAPlanifier {
  return {
    id,
    numero: `P-${id}`,
    priorite: "NORMALE",
    statut: "EN_COURS",
    dateDebut: "2027-01-04",
    livraisonPromise: null,
    lanceLe: CREE_LE,
    operations: operations.map((creer) => creer(id)),
    ...options,
  };
}

export function atelier(
  projets: ProjetAPlanifier[],
  options: Partial<DonneesPlanning> & { absences?: Partial<Record<string, Indisponibilite[]>> } = {},
): DonneesPlanning {
  const { absences = {}, ...reste } = options;
  const ressources = (noms: readonly string[]) => noms.map((nom, i) => ({ id: i + 1, nom, indisponibilites: absences[nom] ?? [] }));
  return { ...donneesExemple(projets), ouvriers: ressources(OUVRIERS), machines: ressources(MACHINES), ...reste };
}

export function leProjet(planning: Planning, id = 1) {
  const trouve = planning.projets.find((p) => p.projetId === id);
  if (!trouve) throw new Error(`No project ${id}`);
  return trouve;
}

export function lOperation(planning: Planning, numero: number, projetId = 1) {
  const trouvee = leProjet(planning, projetId).operations.find((o) => o.numero === numero);
  if (!trouvee) throw new Error(`No operation ${numero}`);
  return trouvee;
}

/** [start hour, end hour] of an operation. */
export function heures(planning: Planning, numero: number, projetId = 1) {
  const o = lOperation(planning, numero, projetId);
  return [o.heureDebut, o.heureFin];
}
