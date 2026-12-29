import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { versBase } from "@/lib/dates";
import { ErreurMetier } from "@/lib/gestion/erreur";
import * as exemple from "@/lib/gestion/exemple";
import * as projets from "@/lib/gestion/projets";
import { resumer, restaurer, sauvegarder, TABLES, TABLES_EXCLUES } from "@/lib/gestion/sauvegarde";
import { baseDeTest, vider } from "../base";

const base = baseDeTest();
afterAll(async () => {
  await vider(base);
  await base.utilisateur.deleteMany({ where: { email: "sauvegarde@exemple.local" } });
  await base.$disconnect();
});

/** The example, plus one row at least in every table that it leaves empty. */
async function remplir() {
  await exemple.charger(base);
  const [ouvrier, autre] = await base.ouvrier.findMany({ orderBy: { id: "asc" }, take: 2 });
  const machine = await base.machine.findFirstOrThrow();
  const projet = await base.projet.findUniqueOrThrow({ where: { numero: "P-2027-001" } });
  await base.ouvrierMetier.create({ data: { ouvrierId: ouvrier!.id, metierId: autre!.metierId === ouvrier!.metierId ? 8 : autre!.metierId } });
  await base.indisponibilite.create({ data: { ouvrierId: ouvrier!.id, debut: versBase("2027-02-01"), fin: versBase("2027-02-03"), motif: "Congé « annuel » ; été" } });
  await base.indisponibilite.create({ data: { machineId: machine.id, debut: versBase("2027-02-08"), fin: versBase("2027-02-08") } });
  await base.jourFerme.create({ data: { date: versBase("2027-03-20"), motif: "Fête de l’Indépendance" } });
  await base.changementPriorite.create({ data: { projetId: projet.id, ancienne: "NORMALE", nouvelle: "URGENTE" } });
  await base.parametres.update({ where: { id: 1 }, data: { nomEntreprise: "Atelier d’essai", heuresParJour: 7.5, joursOuvres: [1, 2, 3, 4, 6], tauxAbsence: 0.0525 } });
  return projet;
}

/** Every row of every saved table, read straight from the database. */
async function tout() {
  const contenu: Record<string, string[]> = {};
  for (const table of TABLES) {
    const lignes = await base.$queryRawUnsafe<{ ligne: string }[]>(`SELECT t::text AS ligne FROM "${table}" t ORDER BY 1`);
    contenu[table] = lignes.map((l) => l.ligne);
  }
  return contenu;
}

const lire = (fichier: Uint8Array) => JSON.parse(gunzipSync(fichier).toString("utf8"));
const ecrire = (objet: unknown) => gzipSync(JSON.stringify(objet));
const refuse = async (fichier: Uint8Array, message: RegExp) => {
  const avant = await tout();
  const promesse = restaurer(base, fichier);
  await expect(promesse).rejects.toThrow(message);
  await expect(promesse).rejects.toBeInstanceOf(ErreurMetier);
  expect(await tout()).toEqual(avant);
};

beforeEach(async () => vider(base));

describe("backup", () => {
  it("covers every table of the database, except the account and its logins", async () => {
    const lignes = await base.$queryRaw<{ nom: string }[]>`SELECT table_name::text AS nom FROM information_schema.tables WHERE table_schema = current_schema()`;
    expect(lignes.map((l) => l.nom).sort()).toEqual([...TABLES, ...TABLES_EXCLUES].sort());
  });

  it("holds no account, password or session", async () => {
    await base.utilisateur.create({ data: { email: "sauvegarde@exemple.local", motDePasseHash: "empreinte-secrete" } });
    await remplir();
    const texte = gunzipSync(await sauvegarder(base)).toString("utf8");
    expect(texte).not.toContain("empreinte-secrete");
    expect(texte).not.toContain("sauvegarde@exemple.local");
    expect(Object.keys(JSON.parse(texte).tables)).toEqual([...TABLES]);
    await base.utilisateur.deleteMany({ where: { email: "sauvegarde@exemple.local" } });
  });
});

describe("restore", () => {
  it("gives back every table after the database is emptied, and new items can be created", async () => {
    await remplir();
    const avant = await tout();
    expect(TABLES.filter((t) => avant[t]!.length === 0)).toEqual([]);
    const fichier = await sauvegarder(base);

    await vider(base);
    expect((await tout()).Projet).toEqual([]);
    await restaurer(base, fichier);
    expect(await tout()).toEqual(avant);

    // The id sequences continue after the restored rows.
    const modele = await base.modele.findFirstOrThrow();
    await projets.creer(
      base,
      { numero: "P-2027-002", client: "Client", numeroCommande: "", modeleId: modele.id, priorite: "NORMALE", dateDebut: "2027-03-01", livraisonPromise: null, remarques: "" },
      "2027-01-11",
    );
    expect(await base.operation.count()).toBe(90);
    await base.ouvrier.create({ data: { nom: "Nouvel ouvrier", metierId: 1 } });
    await base.metier.create({ data: { nom: "Nouveau métier" } });
    await base.causeTempsPerdu.create({ data: { nom: "Nouvelle cause" } });
    await base.machine.create({ data: { nom: "Nouvelle machine" } });
  });

  it("replaces what was added after the backup, and keeps the account and its session", async () => {
    await remplir();
    const fichier = await sauvegarder(base);
    const avant = await tout();
    const compte = await base.utilisateur.create({
      data: { email: "sauvegarde@exemple.local", motDePasseHash: "x", sessions: { create: { jetonHash: "jeton-sauvegarde", expireLe: new Date("2028-01-01") } } },
    });
    await base.ouvrier.create({ data: { nom: "Ajouté après", metierId: 1 } });
    await restaurer(base, fichier);
    expect(await tout()).toEqual(avant);
    expect(await base.session.count({ where: { utilisateurId: compte.id } })).toBe(1);
    await base.utilisateur.delete({ where: { id: compte.id } });
  });

  it("restores an empty workshop, and ids start at 1 again", async () => {
    const fichier = await sauvegarder(base);
    await remplir();
    await restaurer(base, fichier);
    expect(await base.ouvrier.count()).toBe(0);
    expect((await base.ouvrier.create({ data: { nom: "Premier", metierId: 1 } })).id).toBe(1);
  });

  it("accepts a file that the browser has already decompressed", async () => {
    await remplir();
    const fichier = await sauvegarder(base);
    const avant = await tout();
    await vider(base);
    await restaurer(base, gunzipSync(fichier));
    expect(await tout()).toEqual(avant);
  });

  it("summarises the file without changing anything", async () => {
    await remplir();
    const fichier = await sauvegarder(base);
    await vider(base);
    expect(await resumer(base, fichier)).toMatchObject({ projets: 1, operations: 45, ouvriers: 12, modeles: 1, joursValides: 5 });
    expect(await base.projet.count()).toBe(0);
  });

  it("refuses files that are not a complete backup of this version, and changes nothing", async () => {
    await remplir();
    const fichier = await sauvegarder(base);
    await refuse(Buffer.from("bonjour"), /n’est pas une sauvegarde/);
    await refuse(Buffer.from([0x1f, 0x8b, 1, 2, 3]), /n’est pas une sauvegarde/);
    await refuse(ecrire({ application: "autre", version: 1 }), /n’est pas une sauvegarde/);
    await refuse(ecrire({ ...lire(fichier), version: 2 }), /autre version/);
    await refuse(ecrire({ ...lire(fichier), schema: "20300101000000_futur" }), /autre version/);

    const sansTable = lire(fichier);
    delete sansTable.tables.Saisie;
    await refuse(ecrire(sansTable), /incomplète ou abîmée/);
    const colonneEnMoins = lire(fichier);
    delete colonneEnMoins.tables.Ouvrier[3].actif;
    await refuse(ecrire(colonneEnMoins), /incomplète ou abîmée/);
    const colonneEnPlus = lire(fichier);
    colonneEnPlus.tables.Ouvrier[0].salaire = 1000;
    await refuse(ecrire(colonneEnPlus), /incomplète ou abîmée/);
    const sansParametres = lire(fichier);
    sansParametres.tables.Parametres = [];
    await refuse(ecrire(sansParametres), /incomplète ou abîmée/);
  });

  it("changes nothing when the database refuses a line in the middle", async () => {
    await remplir();
    const abime = lire(await sauvegarder(base));
    abime.tables.Saisie[0].operationId = 999_999;
    await base.ouvrier.create({ data: { nom: "Toujours là", metierId: 1 } });
    await refuse(ecrire(abime), /Aucune donnée n’a été modifiée/);
    await base.ouvrier.create({ data: { nom: "Après l’échec", metierId: 1 } });
  });
});
