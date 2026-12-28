export function EnTete({ titre, sousTitre }: { titre: string; sousTitre?: string }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold">{titre}</h1>
      {sousTitre && <p className="mt-1 text-slate-600">{sousTitre}</p>}
    </header>
  );
}

export function EtatVide({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-dashed border-slate-400 bg-white p-8">
      <h2 className="font-semibold">{titre}</h2>
      <div className="mt-1 max-w-prose text-slate-600">{children}</div>
    </section>
  );
}
