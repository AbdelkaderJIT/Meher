export const champ = "mt-1 block min-h-13 w-full rounded-md border-2 border-bord bg-white px-3 py-2 text-base font-semibold";
export const etiquette = "block text-sm font-semibold";
export const carte = "rounded-lg border border-trait bg-white p-5";
export const boutonPrincipal = "min-h-15 rounded-md bg-bleu px-7 text-lg font-bold text-white hover:bg-bleu-fonce disabled:opacity-60";
// One class per property in each button: adding a second one to a finished class string does not override it.
const contour = "inline-flex items-center justify-center rounded-md border-2 border-encre px-5 font-bold disabled:opacity-40";
const clair = "bg-white text-encre hover:bg-slate-200 hover:text-encre";
export const bouton = `${contour} min-h-13 text-sm ${clair}`;
/** The main action in the heading of a screen. */
export const boutonGrand = `${contour} min-h-15 text-lg ${clair}`;
/** One choice among a few: the current one is filled. */
export const boutonChoix = (actif: boolean) => (actif ? `${contour} min-h-13 text-sm bg-encre text-white hover:text-white` : bouton);
/** The buttons that switch between the views of one screen. */
export const onglet = (actif: boolean) =>
  `inline-flex min-h-14 items-center rounded-md border-2 border-bleu px-6 text-lg font-bold ${
    actif ? "bg-bleu text-white hover:text-white" : "bg-white text-bleu hover:bg-bleu-pale"
  }`;
/** A table as in the design: a white card, a dark line under the headings. */
export const cadre = "relative overflow-x-auto rounded-lg border border-trait bg-white";
export const colonne = "border-b-2 border-encre px-4 py-3 text-left align-bottom text-sm font-semibold text-doux";
export const titreSection = "text-2xl font-bold";
