// Workers, machines, absences, closed days, métiers, causes and settings.
// No "server-only" here: the command line scripts use this code too.
import type { PrismaClient } from "@/generated/prisma/client";
import { versBase } from "@/lib/dates";
import { ErreurMetier } from "./erreur";
import type * as S from "./schemas";
import type { z } from "zod";

type Base = PrismaClient;

export async function enregistrerParametres(base: Base, donnees: z.output<typeof S.Parametres>) {
  await base.parametres.update({ where: { id: 1 }, data: { ...donnees, joursOuvres: [...donnees.joursOuvres].sort((a, b) => a - b) } });
}

export async function enregistrerOuvrier(base: Base, id: number | null, { nom, metierId, secondaires }: z.output<typeof S.Ouvrier>) {
  return base.$transaction(async (tx) => {
    const metier = await tx.metier.findUnique({ where: { id: metierId } });
    if (!metier?.necessiteOuvrier) throw new ErreurMetier("Choisissez un métier principal qui nécessite un ouvrier.");
    const autres = [...new Set(secondaires)].filter((m) => m !== metierId).map((m) => ({ metierId: m }));
    const ouvrier = id
      ? await tx.ouvrier.update({ where: { id }, data: { nom, metierId, metiersSecondaires: { deleteMany: {}, create: autres } } })
      : await tx.ouvrier.create({ data: { nom, metierId, metiersSecondaires: { create: autres } } });
    return ouvrier.id;
  });
}

export async function enregistrerMachine(base: Base, id: number | null, nom: string) {
  const machine = id ? await base.machine.update({ where: { id }, data: { nom } }) : await base.machine.create({ data: { nom } });
  return machine.id;
}

export async function activerOuvrier(base: Base, id: number, actif: boolean) {
  await base.ouvrier.update({ where: { id }, data: { actif } });
}
export async function activerMachine(base: Base, id: number, actif: boolean) {
  await base.machine.update({ where: { id }, data: { actif } });
}
export async function activerMetier(base: Base, id: number, actif: boolean) {
  await base.metier.update({ where: { id }, data: { actif } });
}
export async function activerCause(base: Base, id: number, actif: boolean) {
  await base.causeTempsPerdu.update({ where: { id }, data: { actif } });
}

export async function supprimerOuvrier(base: Base, id: number) {
  await base.$transaction(async (tx) => {
    const utilise = (await tx.operationOuvrier.count({ where: { ouvrierId: id } })) + (await tx.saisie.count({ where: { ouvrierId: id } }));
    if (utilise) throw new ErreurMetier("Cet ouvrier est déjà utilisé dans un projet. Désactivez-le.");
    await tx.indisponibilite.deleteMany({ where: { ouvrierId: id } });
    await tx.ouvrier.delete({ where: { id } });
  });
}

export async function supprimerMachine(base: Base, id: number) {
  await base.$transaction(async (tx) => {
    const utilisee =
      (await tx.operation.count({ where: { machineId: id } })) +
      (await tx.modeleOperation.count({ where: { machineId: id } })) +
      (await tx.saisie.count({ where: { machineId: id } }));
    if (utilisee) throw new ErreurMetier("Cette machine est déjà utilisée. Désactivez-la.");
    await tx.indisponibilite.deleteMany({ where: { machineId: id } });
    await tx.machine.delete({ where: { id } });
  });
}

export async function ajouterIndisponibilite(base: Base, { debut, fin, ...reste }: z.output<typeof S.Indisponibilite>) {
  await base.indisponibilite.create({ data: { ...reste, debut: versBase(debut), fin: versBase(fin) } });
}
export async function supprimerIndisponibilite(base: Base, id: number) {
  await base.indisponibilite.delete({ where: { id } });
}

export async function ajouterJourFerme(base: Base, { date, motif }: z.output<typeof S.JourFerme>) {
  if (await base.jourFerme.findUnique({ where: { date: versBase(date) } })) throw new ErreurMetier("Ce jour est déjà fermé.");
  await base.jourFerme.create({ data: { date: versBase(date), motif } });
}
export async function supprimerJourFerme(base: Base, date: string) {
  await base.jourFerme.delete({ where: { date: versBase(date) } });
}

export async function enregistrerMetier(base: Base, id: number | null, donnees: z.output<typeof S.Metier>) {
  const sesOuvriers = { OR: [{ metierId: id ?? 0 }, { metiersSecondaires: { some: { metierId: id ?? 0 } } }] };
  if (id && !donnees.necessiteOuvrier && (await base.ouvrier.count({ where: sesOuvriers }))) {
    throw new ErreurMetier("Des ouvriers ont ce métier : il nécessite un ouvrier.");
  }
  if (id) await base.metier.update({ where: { id }, data: donnees });
  else await base.metier.create({ data: { ...donnees, ordre: await suivant(base.metier.aggregate({ _max: { ordre: true } })) } });
}

export async function enregistrerCause(base: Base, id: number | null, nom: string) {
  if (id) await base.causeTempsPerdu.update({ where: { id }, data: { nom } });
  else await base.causeTempsPerdu.create({ data: { nom, ordre: await suivant(base.causeTempsPerdu.aggregate({ _max: { ordre: true } })) } });
}

async function suivant(agregat: PromiseLike<{ _max: { ordre: number | null } }>) {
  return ((await agregat)._max.ordre ?? 0) + 1;
}

export async function supprimerMetier(base: Base, id: number) {
  await base.$transaction(async (tx) => {
    const where = { metierId: id };
    const utilise =
      (await tx.ouvrier.count({ where })) + (await tx.ouvrierMetier.count({ where })) + (await tx.operation.count({ where })) + (await tx.modeleOperation.count({ where }));
    if (utilise) throw new ErreurMetier("Ce métier est déjà utilisé. Désactivez-le.");
    await tx.metier.delete({ where: { id } });
  });
}

export async function supprimerCause(base: Base, id: number) {
  if (await base.saisie.count({ where: { causeId: id } })) throw new ErreurMetier("Cette cause est déjà utilisée. Désactivez-la.");
  await base.causeTempsPerdu.delete({ where: { id } });
}
