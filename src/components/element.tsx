// One line of a list in Paramètres: description, "Modifier", deactivate, delete.
import type { Resultat } from "@/lib/resultat";
import { BoutonAction } from "./formulaire";
import { carte } from "./styles";

interface Props {
  nom: string;
  details?: React.ReactNode;
  /** Undefined when the item cannot be deactivated. */
  actif?: boolean;
  activer?: () => Promise<Resultat>;
  supprimer: () => Promise<Resultat>;
  confirmation?: string;
  children?: React.ReactNode; // the edit form
}

export function Element({ nom, details, actif, activer, supprimer, confirmation, children }: Props) {
  return (
    <li className={`${carte} flex flex-wrap items-start gap-x-4 gap-y-2`}>
      <div className="min-w-48 flex-1">
        <p className="text-lg font-bold">
          {nom}
          {actif === false && <span className="ml-2 rounded border border-slate-500 bg-slate-200 px-2 py-0.5 text-xs font-medium">Désactivé</span>}
        </p>
        {details && <div className="text-sm text-slate-600">{details}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {activer && <BoutonAction action={activer}>{actif ? "Désactiver" : "Réactiver"}</BoutonAction>}
        <BoutonAction action={supprimer} confirmation={confirmation ?? `Supprimer « ${nom} » ?`}>Supprimer</BoutonAction>
      </div>
      {children && (
        <details className="w-full">
          <summary className="cursor-pointer text-sm font-medium underline underline-offset-4">Modifier</summary>
          <div className="mt-3">{children}</div>
        </details>
      )}
    </li>
  );
}
