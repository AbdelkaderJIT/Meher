-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Priorite" AS ENUM ('URGENTE', 'HAUTE', 'NORMALE');

-- CreateEnum
CREATE TYPE "StatutProjet" AS ENUM ('PLANIFIE', 'EN_COURS', 'EN_PAUSE', 'LIVRE');

-- CreateEnum
CREATE TYPE "StatutOperation" AS ENUM ('A_FAIRE', 'EN_COURS', 'TERMINEE', 'BLOQUEE');

-- CreateTable
CREATE TABLE "Utilisateur" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "motDePasseHash" TEXT NOT NULL,
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "Utilisateur_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" SERIAL NOT NULL,
    "jetonHash" TEXT NOT NULL,
    "utilisateurId" INTEGER NOT NULL,
    "expireLe" TIMESTAMPTZ(3) NOT NULL,
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EchecConnexion" (
    "id" SERIAL NOT NULL,
    "email" TEXT NOT NULL,
    "ip" TEXT NOT NULL,
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EchecConnexion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Parametres" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "nomEntreprise" TEXT NOT NULL DEFAULT '',
    "heuresParJour" DECIMAL(4,2) NOT NULL DEFAULT 8,
    "joursOuvres" INTEGER[] DEFAULT ARRAY[1, 2, 3, 4, 5]::INTEGER[],
    "tauxAbsence" DECIMAL(5,4) NOT NULL DEFAULT 0,

    CONSTRAINT "Parametres_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Metier" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "necessiteOuvrier" BOOLEAN NOT NULL DEFAULT true,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Metier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CauseTempsPerdu" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CauseTempsPerdu_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ouvrier" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "metierId" INTEGER NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "exemple" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Ouvrier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OuvrierMetier" (
    "ouvrierId" INTEGER NOT NULL,
    "metierId" INTEGER NOT NULL,

    CONSTRAINT "OuvrierMetier_pkey" PRIMARY KEY ("ouvrierId","metierId")
);

-- CreateTable
CREATE TABLE "Machine" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "exemple" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Machine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Indisponibilite" (
    "id" SERIAL NOT NULL,
    "ouvrierId" INTEGER,
    "machineId" INTEGER,
    "debut" DATE NOT NULL,
    "fin" DATE NOT NULL,
    "motif" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Indisponibilite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JourFerme" (
    "date" DATE NOT NULL,
    "motif" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "JourFerme_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "JourValide" (
    "date" DATE NOT NULL,
    "valideLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "exemple" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "JourValide_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "Modele" (
    "id" SERIAL NOT NULL,
    "nom" TEXT NOT NULL,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "exemple" BOOLEAN NOT NULL DEFAULT false,
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Modele_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModeleCaracteristique" (
    "id" SERIAL NOT NULL,
    "modeleId" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,
    "valeur" TEXT NOT NULL,

    CONSTRAINT "ModeleCaracteristique_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModeleEnsemble" (
    "id" SERIAL NOT NULL,
    "modeleId" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,

    CONSTRAINT "ModeleEnsemble_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModelePiece" (
    "id" SERIAL NOT NULL,
    "ensembleId" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,

    CONSTRAINT "ModelePiece_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModeleOperation" (
    "id" SERIAL NOT NULL,
    "modeleId" INTEGER NOT NULL,
    "pieceId" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,
    "metierId" INTEGER NOT NULL,
    "heuresPrevues" DECIMAL(8,2) NOT NULL,
    "machineId" INTEGER,
    "matiere" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "ModeleOperation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModeleOperationDependance" (
    "operationId" INTEGER NOT NULL,
    "dependDeId" INTEGER NOT NULL,

    CONSTRAINT "ModeleOperationDependance_pkey" PRIMARY KEY ("operationId","dependDeId")
);

-- CreateTable
CREATE TABLE "Projet" (
    "id" SERIAL NOT NULL,
    "numero" TEXT NOT NULL,
    "client" TEXT NOT NULL DEFAULT '',
    "numeroCommande" TEXT NOT NULL DEFAULT '',
    "modeleId" INTEGER,
    "priorite" "Priorite" NOT NULL DEFAULT 'NORMALE',
    "statut" "StatutProjet" NOT NULL DEFAULT 'PLANIFIE',
    "dateDebut" DATE NOT NULL,
    "livraisonPromise" DATE,
    "lanceLe" DATE,
    "finPrevueDepart" DATE,
    "livreLe" DATE,
    "archiveLe" TIMESTAMPTZ(3),
    "remarques" TEXT NOT NULL DEFAULT '',
    "exemple" BOOLEAN NOT NULL DEFAULT false,
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Projet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChangementPriorite" (
    "id" SERIAL NOT NULL,
    "projetId" INTEGER NOT NULL,
    "ancienne" "Priorite" NOT NULL,
    "nouvelle" "Priorite" NOT NULL,
    "creeLe" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChangementPriorite_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjetCaracteristique" (
    "id" SERIAL NOT NULL,
    "projetId" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,
    "valeur" TEXT NOT NULL,

    CONSTRAINT "ProjetCaracteristique_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ensemble" (
    "id" SERIAL NOT NULL,
    "projetId" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,

    CONSTRAINT "Ensemble_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Piece" (
    "id" SERIAL NOT NULL,
    "ensembleId" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,

    CONSTRAINT "Piece_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Operation" (
    "id" SERIAL NOT NULL,
    "projetId" INTEGER NOT NULL,
    "pieceId" INTEGER NOT NULL,
    "modeleOperationId" INTEGER,
    "numero" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL,
    "nom" TEXT NOT NULL,
    "metierId" INTEGER NOT NULL,
    "heuresPrevues" DECIMAL(8,2) NOT NULL,
    "statut" "StatutOperation" NOT NULL DEFAULT 'A_FAIRE',
    "heuresRestantes" DECIMAL(8,2),
    "heuresRestantesAu" DATE,
    "debutReel" DATE,
    "finReelle" DATE,
    "machineId" INTEGER,
    "creeeLe" DATE NOT NULL,
    "machineAffecteeLe" DATE,
    "numeroPlan" TEXT NOT NULL DEFAULT '',
    "matiere" TEXT NOT NULL DEFAULT '',
    "remarques" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Operation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "OperationDependance" (
    "operationId" INTEGER NOT NULL,
    "dependDeId" INTEGER NOT NULL,

    CONSTRAINT "OperationDependance_pkey" PRIMARY KEY ("operationId","dependDeId")
);

-- CreateTable
CREATE TABLE "OperationOuvrier" (
    "operationId" INTEGER NOT NULL,
    "ouvrierId" INTEGER NOT NULL,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "affecteLe" DATE NOT NULL,

    CONSTRAINT "OperationOuvrier_pkey" PRIMARY KEY ("operationId","ouvrierId")
);

-- CreateTable
CREATE TABLE "Saisie" (
    "id" SERIAL NOT NULL,
    "date" DATE NOT NULL,
    "operationId" INTEGER NOT NULL,
    "ouvrierId" INTEGER,
    "heuresTravaillees" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "heuresPerdues" DECIMAL(6,2) NOT NULL DEFAULT 0,
    "causeId" INTEGER,
    "remarque" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Saisie_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Utilisateur_email_key" ON "Utilisateur"("email");

-- CreateIndex
CREATE UNIQUE INDEX "Session_jetonHash_key" ON "Session"("jetonHash");

-- CreateIndex
CREATE INDEX "Session_utilisateurId_idx" ON "Session"("utilisateurId");

-- CreateIndex
CREATE INDEX "EchecConnexion_creeLe_idx" ON "EchecConnexion"("creeLe");

-- CreateIndex
CREATE UNIQUE INDEX "Metier_nom_key" ON "Metier"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "CauseTempsPerdu_nom_key" ON "CauseTempsPerdu"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "Ouvrier_nom_key" ON "Ouvrier"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "Machine_nom_key" ON "Machine"("nom");

-- CreateIndex
CREATE INDEX "Indisponibilite_ouvrierId_idx" ON "Indisponibilite"("ouvrierId");

-- CreateIndex
CREATE INDEX "Indisponibilite_machineId_idx" ON "Indisponibilite"("machineId");

-- CreateIndex
CREATE UNIQUE INDEX "Modele_nom_key" ON "Modele"("nom");

-- CreateIndex
CREATE INDEX "ModeleCaracteristique_modeleId_idx" ON "ModeleCaracteristique"("modeleId");

-- CreateIndex
CREATE UNIQUE INDEX "ModeleEnsemble_modeleId_nom_key" ON "ModeleEnsemble"("modeleId", "nom");

-- CreateIndex
CREATE UNIQUE INDEX "ModelePiece_ensembleId_nom_key" ON "ModelePiece"("ensembleId", "nom");

-- CreateIndex
CREATE INDEX "ModeleOperation_pieceId_idx" ON "ModeleOperation"("pieceId");

-- CreateIndex
CREATE UNIQUE INDEX "ModeleOperation_modeleId_numero_key" ON "ModeleOperation"("modeleId", "numero");

-- CreateIndex
CREATE INDEX "ModeleOperationDependance_dependDeId_idx" ON "ModeleOperationDependance"("dependDeId");

-- CreateIndex
CREATE UNIQUE INDEX "Projet_numero_key" ON "Projet"("numero");

-- CreateIndex
CREATE INDEX "ChangementPriorite_projetId_idx" ON "ChangementPriorite"("projetId");

-- CreateIndex
CREATE INDEX "ProjetCaracteristique_projetId_idx" ON "ProjetCaracteristique"("projetId");

-- CreateIndex
CREATE UNIQUE INDEX "Ensemble_projetId_nom_key" ON "Ensemble"("projetId", "nom");

-- CreateIndex
CREATE UNIQUE INDEX "Piece_ensembleId_nom_key" ON "Piece"("ensembleId", "nom");

-- CreateIndex
CREATE INDEX "Operation_pieceId_idx" ON "Operation"("pieceId");

-- CreateIndex
CREATE INDEX "Operation_machineId_idx" ON "Operation"("machineId");

-- CreateIndex
CREATE UNIQUE INDEX "Operation_projetId_numero_key" ON "Operation"("projetId", "numero");

-- CreateIndex
CREATE INDEX "OperationDependance_dependDeId_idx" ON "OperationDependance"("dependDeId");

-- CreateIndex
CREATE INDEX "OperationOuvrier_ouvrierId_idx" ON "OperationOuvrier"("ouvrierId");

-- CreateIndex
CREATE INDEX "Saisie_date_idx" ON "Saisie"("date");

-- CreateIndex
CREATE INDEX "Saisie_operationId_idx" ON "Saisie"("operationId");

-- CreateIndex
CREATE INDEX "Saisie_ouvrierId_date_idx" ON "Saisie"("ouvrierId", "date");

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_utilisateurId_fkey" FOREIGN KEY ("utilisateurId") REFERENCES "Utilisateur"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ouvrier" ADD CONSTRAINT "Ouvrier_metierId_fkey" FOREIGN KEY ("metierId") REFERENCES "Metier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OuvrierMetier" ADD CONSTRAINT "OuvrierMetier_ouvrierId_fkey" FOREIGN KEY ("ouvrierId") REFERENCES "Ouvrier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OuvrierMetier" ADD CONSTRAINT "OuvrierMetier_metierId_fkey" FOREIGN KEY ("metierId") REFERENCES "Metier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Indisponibilite" ADD CONSTRAINT "Indisponibilite_ouvrierId_fkey" FOREIGN KEY ("ouvrierId") REFERENCES "Ouvrier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Indisponibilite" ADD CONSTRAINT "Indisponibilite_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleCaracteristique" ADD CONSTRAINT "ModeleCaracteristique_modeleId_fkey" FOREIGN KEY ("modeleId") REFERENCES "Modele"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleEnsemble" ADD CONSTRAINT "ModeleEnsemble_modeleId_fkey" FOREIGN KEY ("modeleId") REFERENCES "Modele"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModelePiece" ADD CONSTRAINT "ModelePiece_ensembleId_fkey" FOREIGN KEY ("ensembleId") REFERENCES "ModeleEnsemble"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleOperation" ADD CONSTRAINT "ModeleOperation_modeleId_fkey" FOREIGN KEY ("modeleId") REFERENCES "Modele"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleOperation" ADD CONSTRAINT "ModeleOperation_pieceId_fkey" FOREIGN KEY ("pieceId") REFERENCES "ModelePiece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleOperation" ADD CONSTRAINT "ModeleOperation_metierId_fkey" FOREIGN KEY ("metierId") REFERENCES "Metier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleOperation" ADD CONSTRAINT "ModeleOperation_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleOperationDependance" ADD CONSTRAINT "ModeleOperationDependance_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "ModeleOperation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModeleOperationDependance" ADD CONSTRAINT "ModeleOperationDependance_dependDeId_fkey" FOREIGN KEY ("dependDeId") REFERENCES "ModeleOperation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Projet" ADD CONSTRAINT "Projet_modeleId_fkey" FOREIGN KEY ("modeleId") REFERENCES "Modele"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChangementPriorite" ADD CONSTRAINT "ChangementPriorite_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjetCaracteristique" ADD CONSTRAINT "ProjetCaracteristique_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ensemble" ADD CONSTRAINT "Ensemble_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Piece" ADD CONSTRAINT "Piece_ensembleId_fkey" FOREIGN KEY ("ensembleId") REFERENCES "Ensemble"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_projetId_fkey" FOREIGN KEY ("projetId") REFERENCES "Projet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_pieceId_fkey" FOREIGN KEY ("pieceId") REFERENCES "Piece"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_metierId_fkey" FOREIGN KEY ("metierId") REFERENCES "Metier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_machineId_fkey" FOREIGN KEY ("machineId") REFERENCES "Machine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Operation" ADD CONSTRAINT "Operation_modeleOperationId_fkey" FOREIGN KEY ("modeleOperationId") REFERENCES "ModeleOperation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationDependance" ADD CONSTRAINT "OperationDependance_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationDependance" ADD CONSTRAINT "OperationDependance_dependDeId_fkey" FOREIGN KEY ("dependDeId") REFERENCES "Operation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationOuvrier" ADD CONSTRAINT "OperationOuvrier_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OperationOuvrier" ADD CONSTRAINT "OperationOuvrier_ouvrierId_fkey" FOREIGN KEY ("ouvrierId") REFERENCES "Ouvrier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Saisie" ADD CONSTRAINT "Saisie_operationId_fkey" FOREIGN KEY ("operationId") REFERENCES "Operation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Saisie" ADD CONSTRAINT "Saisie_ouvrierId_fkey" FOREIGN KEY ("ouvrierId") REFERENCES "Ouvrier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Saisie" ADD CONSTRAINT "Saisie_causeId_fkey" FOREIGN KEY ("causeId") REFERENCES "CauseTempsPerdu"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Rules that the Prisma schema cannot express
ALTER TABLE "Parametres"
  ADD CONSTRAINT "Parametres_ligne_unique" CHECK ("id" = 1),
  ADD CONSTRAINT "Parametres_heures" CHECK ("heuresParJour" > 0 AND "heuresParJour" <= 24),
  ADD CONSTRAINT "Parametres_jours" CHECK (cardinality("joursOuvres") > 0 AND "joursOuvres" <@ ARRAY[1, 2, 3, 4, 5, 6, 7]),
  ADD CONSTRAINT "Parametres_taux" CHECK ("tauxAbsence" >= 0 AND "tauxAbsence" < 1);
ALTER TABLE "Indisponibilite"
  ADD CONSTRAINT "Indisponibilite_cible" CHECK (num_nonnulls("ouvrierId", "machineId") = 1),
  ADD CONSTRAINT "Indisponibilite_dates" CHECK ("fin" >= "debut");
ALTER TABLE "ModeleOperation" ADD CONSTRAINT "ModeleOperation_heures" CHECK ("heuresPrevues" >= 0);
ALTER TABLE "ModeleOperationDependance" ADD CONSTRAINT "ModeleOperationDependance_autre" CHECK ("operationId" <> "dependDeId");
ALTER TABLE "Operation"
  ADD CONSTRAINT "Operation_heures" CHECK ("heuresPrevues" >= 0),
  ADD CONSTRAINT "Operation_restantes" CHECK ("heuresRestantes" >= 0 AND ("heuresRestantes" IS NULL) = ("heuresRestantesAu" IS NULL)),
  ADD CONSTRAINT "Operation_terminee" CHECK (("statut" = 'TERMINEE') = ("finReelle" IS NOT NULL)),
  ADD CONSTRAINT "Operation_dates" CHECK ("finReelle" >= "debutReel");
ALTER TABLE "OperationDependance" ADD CONSTRAINT "OperationDependance_autre" CHECK ("operationId" <> "dependDeId");
ALTER TABLE "Saisie"
  ADD CONSTRAINT "Saisie_heures" CHECK ("heuresTravaillees" >= 0 AND "heuresPerdues" >= 0),
  ADD CONSTRAINT "Saisie_cause" CHECK (("heuresPerdues" > 0) = ("causeId" IS NOT NULL));

-- Default settings
INSERT INTO "Parametres" ("id") VALUES (1);
INSERT INTO "Metier" ("nom", "ordre", "necessiteOuvrier") VALUES
  ('Découpeur', 1, true), ('Chaudronnier', 2, true), ('Soudeur', 3, true), ('Perceur', 4, true),
  ('Contrôleur', 5, true), ('Peintre-calorifugeur', 6, true), ('Tuyauteur', 7, true), ('Électricien', 8, true),
  ('Machine seule', 9, false);
INSERT INTO "CauseTempsPerdu" ("nom", "ordre") VALUES
  ('Absence', 1), ('Maladie', 2), ('Panne machine', 3), ('Matière manquante', 4), ('Reprise', 5), ('Autre', 6);
