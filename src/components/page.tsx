export function EnTete({ titre, surtitre, sousTitre, actions }: { titre: string; surtitre?: React.ReactNode; sousTitre?: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-5">
      <div>
        {surtitre && <p className="text-lg text-doux first-letter:uppercase">{surtitre}</p>}
        <h1 className="text-4xl font-bold">{titre}</h1>
        {sousTitre && <p className="mt-1 text-doux">{sousTitre}</p>}
      </div>
      {actions}
    </header>
  );
}

export function EtatVide({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-dashed border-bord bg-white p-8">
      <h2 className="text-xl font-bold">{titre}</h2>
      <div className="mt-1 max-w-prose text-doux">{children}</div>
    </section>
  );
}
