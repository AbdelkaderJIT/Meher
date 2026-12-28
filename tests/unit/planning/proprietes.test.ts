import { describe, expect, it } from "vitest";
import { planifier } from "@/lib/planning/moteur";
import type { DonneesPlanning, Priorite } from "@/lib/planning/types";
import { atelier, MACHINES, op, OUVRIERS, projet } from "./aides";

// Random workshops, always the same ones. The rules are checked on the result
// only, without using the code of the engine.

function hasard(graine: number) {
  let etat = graine;
  return (n: number) => {
    etat = (Math.imul(etat, 1_103_515_245) + 12_345) >>> 0;
    return (etat >>> 8) % n;
  };
}

const JOURS = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15"];
const PRIORITES: Priorite[] = ["URGENTE", "HAUTE", "NORMALE"];

function atelierAuHasard(graine: number): DonneesPlanning {
  const n = hasard(graine);
  const projets = Array.from({ length: 2 + n(3) }, (_, i) => {
    const operations = Array.from({ length: 4 + n(8) }, (_, k) =>
      op((k + 1) * 10, 1 + n(12), {
        ouvriers: OUVRIERS.filter(() => n(3) === 0),
        machine: n(3) === 0 ? MACHINES[n(2)] : undefined,
        attend: Array.from({ length: k }, (_, j) => (j + 1) * 10).filter(() => n(4) === 0),
        necessiteOuvrier: false,
      }),
    ).map((creer) => (idProjet: number) => {
      const o = creer(idProjet);
      return o.dependances.length === 0 && n(3) === 0 ? { ...o, statut: "EN_COURS" as const } : o;
    });
    return projet(i + 1, operations, { priorite: PRIORITES[n(3)], dateDebut: JOURS[n(4)], livraisonPromise: n(2) ? `2027-0${2 + n(3)}-01` : null });
  });
  const absences = Object.fromEntries(
    [...OUVRIERS, ...MACHINES].filter(() => n(2) === 0).map((nom) => {
      const debut = n(JOURS.length);
      return [nom, [{ debut: JOURS[debut]!, fin: JOURS[Math.min(JOURS.length - 1, debut + n(3))]! }]];
    }),
  );
  return atelier(projets, { absences });
}

function releve(donnees: DonneesPlanning) {
  const planning = planifier(donnees);
  const indexJour = (jour: string) => {
    const jours = Math.round((Date.parse(jour) - Date.parse(planning.origine)) / 86_400_000);
    const depuisLundi = (new Date(planning.origine).getUTCDay() + 6) % 7;
    return jours - 2 * Math.floor((jours + depuisLundi) / 7);
  };
  const lignes = donnees.projets.flatMap((p) =>
    p.operations.map((o) => {
      const r = planning.projets.find((x) => x.projetId === p.id)!.operations.find((x) => x.operationId === o.id)!;
      return {
        p, o, r,
        debut: r.heureDebut!,
        fin: r.heureFin!,
        moyens: [...o.ouvriers.map((x) => donnees.ouvriers.find((y) => y.id === x.id)!), ...(o.machine ? [donnees.machines.find((m) => m.id === o.machine!.id)!] : [])],
      };
    }),
  );
  return { planning, lignes, indexJour };
}

const GRAINES = Array.from({ length: 300 }, (_, i) => i + 1);
const presque = (a: number, b: number) => Math.abs(a - b) < 1e-4;

describe("300 random workshops", () => {
  const cas = GRAINES.map((g) => releve(atelierAuHasard(g)));

  it("never give two operations at once to a worker or a machine", () => {
    for (const { lignes } of cas) {
      for (const a of lignes) for (const b of lignes) {
        if (a !== b && a.moyens.some((m) => b.moyens.includes(m))) expect(a.fin <= b.debut + 1e-9 || b.fin <= a.debut + 1e-9).toBe(true);
      }
    }
  });

  it("respect the dependencies, the start of the project and the hours to do", () => {
    for (const { lignes, indexJour } of cas) {
      for (const l of lignes) {
        for (const id of l.o.dependances) expect(lignes.find((x) => x.o.id === id)!.fin).toBeLessThanOrEqual(l.debut + 1e-9);
        expect(l.debut).toBeGreaterThanOrEqual(8 * Math.max(0, indexJour(l.p.dateDebut)));
        const heures = l.r.troncons.reduce((t, x) => t + x.fin - x.debut, 0);
        expect(presque(heures, l.o.heuresRestantes / Math.max(1, l.o.ouvriers.length))).toBe(true);
      }
    }
  });

  it("never work during an absence", () => {
    for (const { lignes } of cas)
      for (const l of lignes)
        for (const t of l.r.troncons) expect(l.moyens.some((m) => m.indisponibilites.some((i) => t.jour >= i.debut && t.jour <= i.fin))).toBe(false);
  });

  it("finish the operations in progress before giving their workers and machines anything new", () => {
    let paires = 0;
    for (const { lignes } of cas)
      for (const a of lignes.filter((l) => l.o.statut === "EN_COURS"))
        for (const b of lignes.filter((l) => l.o.statut !== "EN_COURS" && l.moyens.some((m) => a.moyens.includes(m)))) {
          paires++;
          expect(b.debut).toBeGreaterThanOrEqual(a.fin - 1e-9);
        }
    expect(paires).toBeGreaterThan(500);
  });

  it("make an operation wait only for a good reason, and never behind a less urgent one", () => {
    const rang = (l: (typeof cas)[number]["lignes"][number]) =>
      [l.o.statut === "EN_COURS" ? 0 : 1, PRIORITES.indexOf(l.p.priorite), l.p.livraisonPromise ?? "9999", String(l.p.id).padStart(4, "0"), String(l.o.ordre).padStart(6, "0")].join("|");
    let attentes = 0;
    for (const { lignes, indexJour } of cas) {
      const moments = [...new Set(lignes.flatMap((l) => [l.debut, l.fin]))];
      for (const l of lignes) {
        const pret = Math.max(8 * Math.max(0, indexJour(l.p.dateDebut)), ...l.o.dependances.map((id) => lignes.find((x) => x.o.id === id)!.fin));
        for (const t of [pret, ...moments].filter((m) => m >= pret && m < l.debut - 1e-9)) {
          attentes++;
          // At this moment it is ready but does not start: someone is absent, still working, or taken by a better-placed operation.
          const absent = l.moyens.some((m) => m.indisponibilites.some((i) => Math.floor(t / 8 + 1e-9) >= indexJour(i.debut) && Math.floor(t / 8 + 1e-9) <= indexJour(i.fin)));
          const prises = lignes.filter((x) => x !== l && x.debut <= t && x.fin > t + 1e-9 && x.moyens.some((m) => l.moyens.includes(m)));
          const retenu = l.o.statut !== "EN_COURS" && lignes.some((x) => x.o.statut === "EN_COURS" && x.fin > t && x.moyens.some((m) => l.moyens.includes(m)));
          expect(absent || retenu || prises.some((x) => x.debut < t || rang(x) < rang(l))).toBe(true);
        }
      }
    }
    expect(attentes).toBeGreaterThan(1000);
  });

  it("have a critical operation at the end of each project, and no negative margin", () => {
    for (const { planning } of cas)
      for (const p of planning.projets) {
        expect(p.operations.every((o) => o.marge! >= 0)).toBe(true);
        expect(p.operations.filter((o) => o.heureFin === p.heureFin).every((o) => o.marge === 0)).toBe(true);
      }
  });

  it("give the exact margin: that many more hours move no project, a little more moves one", () => {
    let testees = 0;
    for (const { lignes, indexJour } of cas) {
      const ordre = lignes.toSorted((a, b) => a.debut - b.debut);
      const fins = new Map(lignes.map((l) => [l.p.id, Math.max(...lignes.filter((x) => x.p === l.p).map((x) => x.fin))]));

      // Same order of work on every worker and machine, with one operation made longer.
      const retarde = (longue: (typeof lignes)[number], heures: number) => {
        const nouvelles = new Map<(typeof lignes)[number], number>();
        for (const l of ordre) {
          const avant = ordre.slice(0, ordre.indexOf(l)).filter((x) => l.o.dependances.includes(x.o.id) || x.moyens.some((m) => l.moyens.includes(m)));
          let t = Math.max(l.debut, ...avant.map((x) => nouvelles.get(x)!));
          let reste = l.o.heuresRestantes / Math.max(1, l.o.ouvriers.length) + (l === longue ? heures : 0);
          while (reste > 1e-7) {
            const j = Math.floor(t / 8 + 1e-9);
            const absent = l.moyens.some((m) => m.indisponibilites.some((i) => j >= indexJour(i.debut) && j <= indexJour(i.fin)));
            const travail = absent ? 0 : Math.min(reste, (j + 1) * 8 - t);
            reste -= travail;
            t = travail && reste <= 1e-7 ? t + travail : (j + 1) * 8;
          }
          nouvelles.set(l, t);
        }
        return ordre.some((l) => nouvelles.get(l)! > fins.get(l.p.id)! + 1e-5);
      };
      for (const l of lignes) {
        testees++;
        expect(retarde(l, l.r.marge!)).toBe(false);
        expect(retarde(l, l.r.marge! + 0.01)).toBe(true);
      }
    }
    expect(testees).toBeGreaterThan(5000);
  }, 60_000);

  it("explain every start", () => {
    for (const { lignes } of cas) for (const l of lignes) expect(l.r.raisons.length).toBeGreaterThan(0);
  });
});
