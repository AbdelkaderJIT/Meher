import { Navigation } from "@/components/navigation";
import { seDeconnecter } from "@/app/connexion/actions";
import { dateSimulee, formatJour } from "@/lib/dates";
import { exigerUtilisateur } from "@/lib/session";

export default async function LayoutApplication({ children }: { children: React.ReactNode }) {
  const utilisateur = await exigerUtilisateur();
  const simulee = dateSimulee();
  return (
    <div className="min-h-dvh">
      <header className="sombre flex flex-wrap items-center justify-between gap-x-3 bg-encre px-3 text-white xl:gap-x-8 xl:px-10">
        <p className="mr-auto py-4 text-base font-bold lg:text-xl">Production chaudières</p>
        <Navigation />
        <form action={seDeconnecter} className="flex items-center gap-3 py-2 text-sm">
          <span className="hidden max-w-60 truncate text-slate-300 2xl:inline" title={utilisateur.email}>{utilisateur.email}</span>
          <button className="min-h-11 font-semibold underline underline-offset-4 hover:no-underline">Se déconnecter</button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-[1360px] px-3 py-6 lg:px-10 lg:py-9">
        {simulee && (
          <p role="note" className="mb-5 rounded-md border-2 border-dashed border-orange bg-orange-pale px-4 py-2 text-sm">
            ⚠ Date simulée : {formatJour(simulee)}. Pour essayer l’exemple seulement : videz DATE_SIMULEE dans le fichier .env pour revenir à la vraie date.
          </p>
        )}
        {children}
      </main>
    </div>
  );
}
