const TEINTES = {
  rouge: "bg-rouge text-white",
  orange: "bg-orange-clair text-encre",
  vert: "bg-vert-pale text-vert-fonce",
  bleu: "bg-bleu-pale text-bleu-fonce",
  gris: "bg-slate-200 text-slate-700",
};

/** A status in words, the color only helps. */
export function Pastille({ teinte, children }: { teinte: keyof typeof TEINTES; children: React.ReactNode }) {
  return <span className={`inline-block rounded-md px-3 py-1 text-sm font-bold ${TEINTES[teinte]}`}>{children}</span>;
}
