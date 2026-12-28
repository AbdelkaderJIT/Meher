import { EtatVide } from "./page";
import { carte } from "./styles";

export function Rubrique({ titre, aide, ajout, vide, nombre, children }: {
  titre: string; aide: string; ajout: React.ReactNode; vide: string; nombre: number; children: React.ReactNode;
}) {
  return (
    <>
      <h2 className="text-xl font-semibold">{titre}</h2>
      <p className="mb-4 max-w-prose text-slate-600">{aide}</p>
      <div className={`${carte} mb-4`}>{ajout}</div>
      {nombre ? <ul className="space-y-2">{children}</ul> : <EtatVide titre={vide}>Utilisez le formulaire ci-dessus.</EtatVide>}
    </>
  );
}
