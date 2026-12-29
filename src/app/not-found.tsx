import Link from "next/link";

export default function PageIntrouvable() {
  return (
    <main className="mx-auto max-w-lg p-10">
      <h1 className="text-4xl font-bold">Page introuvable</h1>
      <p className="mt-2 text-slate-600">Cette adresse ne correspond à aucune page.</p>
      <Link href="/" className="mt-4 inline-block font-bold underline">Revenir à l’accueil</Link>
    </main>
  );
}
