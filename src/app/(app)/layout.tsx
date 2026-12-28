import { Navigation } from "@/components/navigation";
import { seDeconnecter } from "@/app/connexion/actions";
import { dateSimulee, formatJour } from "@/lib/dates";
import { exigerUtilisateur } from "@/lib/session";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const utilisateur = await exigerUtilisateur();
  const simulee = dateSimulee();
  return (
    <div className="min-h-dvh lg:flex">
      <aside className="bg-marine-900 p-3 text-white lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0 lg:flex-col lg:p-4">
        <p className="mb-3 px-3 text-lg font-semibold leading-tight lg:mb-6">Planification des chaudières</p>
        <Navigation />
        <form action={seDeconnecter} className="mt-3 flex items-center justify-between gap-3 px-3 text-sm lg:mt-auto lg:block">
          <p className="truncate text-slate-300" title={utilisateur.email}>{utilisateur.email}</p>
          <button className="py-1 font-medium underline underline-offset-4 hover:no-underline">Se déconnecter</button>
        </form>
      </aside>
      <main className="min-w-0 flex-1 p-4 lg:p-8">
        {simulee && (
          <p role="note" className="mb-4 rounded-md border-2 border-dashed border-amber-600 bg-amber-100 px-3 py-2 text-sm font-medium">
            ⚠ Date simulée : {formatJour(simulee)}. Pour essayer l’exemple seulement : videz DATE_SIMULEE dans le fichier .env pour revenir à la vraie date.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
