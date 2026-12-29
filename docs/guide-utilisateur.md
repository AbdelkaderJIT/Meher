# Guide d’utilisation

Vous affectez les ouvriers. L’application calcule les dates. Elle ne choisit et ne change jamais un ouvrier elle-même.

## 1. Préparer l’atelier (menu « Paramètres »)

| Rubrique | À saisir |
|---|---|
| Général | Nom de l’entreprise, heures par jour, jours ouvrés, taux d’absences imprévues (0 = sans effet) |
| Métiers | La liste des métiers. « Nécessite un ouvrier » : non pour un traitement thermique ou un séchage |
| Ouvriers | Nom, métier principal, autres métiers |
| Machines | Nom. Une machine fait une opération à la fois |
| Congés et absences | Absences **connues d’avance** et entretiens de machines |
| Jours fermés | Jours où tout l’atelier est fermé |
| Causes de temps perdu | La liste proposée dans le suivi du jour |
| Modèles | Vos chaudières types : ensembles, pièces, opérations, heures, enchaînement |

Un ouvrier, une machine ou un modèle déjà utilisé ne se supprime pas : utilisez « Désactiver ». S’il reste affecté à du travail non terminé, le tableau de bord le signale : l’application ne le retire jamais elle-même.

## 2. Créer et lancer un projet (menu « Projets »)

1. « Nouveau projet » : choisissez un modèle (ou partez de zéro), la priorité, la date de début et la livraison promise, puis « Créer ».
2. Onglet « Opérations » : affectez les ouvriers et les machines. Vous pouvez ajouter, modifier, déplacer ou bloquer une opération. Cliquez sur son nom pour voir **pourquoi elle commence à ce moment**.
3. « Lancer » : l’application montre d’abord l’effet sur les autres projets. « Confirmer » ou « Annuler ».

Tant qu’un projet est « Planifié », ses dates sont une **estimation** et il n’occupe personne. Changer la priorité ou mettre en pause montre aussi l’effet avant de confirmer.

**Supprimer un projet :** le bouton « Supprimer » de la fiche n’existe que si **aucun travail** n’a été enregistré (un essai, une erreur). La suppression est définitive.

**Terminer un projet :** quand toutes les opérations sont terminées, « Marquer livré », puis « Archiver » pour le retirer de la liste. Les projets livrés alimentent le « Temps réel moyen » des opérations de chaque modèle : le temps prévu ne change que si vous cliquez sur « Utiliser ». Les opérations d’un projet livré ou archivé ne se modifient plus ; la fiche (client, commande, remarques) reste corrigeable.

## 3. Chaque jour (menu « Suivi du jour »)

La journée est déjà remplie comme prévu. Corrigez seulement les exceptions, puis **« Valider la journée »** :

- heures travaillées différentes ;
- heures perdues, avec leur **cause** ;
- case « Terminée », ou « Nouveau reste (h) » s’il reste plus ou moins de travail que prévu ;
- « Travail non prévu » pour ajouter une ligne ;
- une remarque, même sur une ligne sans heures.

La validation est facultative et ne bloque jamais rien. Les jours se valident dans l’ordre. Pour corriger un jour validé, ouvrez-le puis « Enregistrer les corrections ». Tant que des jours passés ne sont pas validés, les dates sont **provisoires**.

## 4. Suivre l’atelier

- **Tableau de bord :** avancement, fin prévue, retard, travail du jour et alertes. Une alerte avertit, elle ne bloque jamais.
- **Gantt** (dans un projet) : ✓ fait, ! sans marge, ~ avec de la marge, ■ bloquée.
- **Charge :** heures occupées et disponibles par semaine. « Qui fait quoi » par jour, semaine ou mois.
- **Exporter en Excel :** sur la fiche d’un projet, et sur l’écran Charge pour tous les projets.

## 5. Ne pas confondre

| Situation | Où la noter |
|---|---|
| Absence connue d’avance | Paramètres → Congés et absences |
| Absence, panne ou matière manquante découverte le jour même | Suivi du jour : heures perdues et cause |
| Travail plus long que prévu, sans arrêt | Suivi du jour : « Nouveau reste (h) » (c’est un écart) |
| Un projet devient plus urgent | Fiche du projet : « Priorité » |

## 6. Sauvegarder (Paramètres → Sauvegarde)

- **« Télécharger la sauvegarde »** au moins une fois par semaine. Gardez le fichier ailleurs que sur l’ordinateur de travail (clé USB, autre disque).
- Pour revenir à une sauvegarde : choisissez le fichier, « Vérifier le fichier », puis « Remplacer toutes les données ». **Tout ce qui a été saisi depuis est perdu.**
- Le fichier ne contient ni le compte ni le mot de passe. Il contient les noms des ouvriers, leurs absences et vos clients : ne le partagez pas.
- Après une mise à jour de l’application, faites une nouvelle sauvegarde : une ancienne peut être refusée.

## Mot de passe oublié

Il se change depuis l’ordinateur d’installation, avec la commande de création du compte (voir `docs/deployment.md`, étape 4).
