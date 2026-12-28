import { depuisBase, versBase, type Jour } from "@/lib/dates";

export interface ReglagesCalendrier {
  joursOuvres: number[]; // ISO: 1 = lundi ... 7 = dimanche
  joursFermes: Jour[];
}

/** Working days numbered from an origin: 0 is the first one. */
export interface Axe {
  jour(index: number): Jour;
  /** Number of the first working day on or after `jour`; 0 before the origin. */
  index(jour: Jour): number;
}

export interface Calendrier {
  estOuvre(jour: Jour): boolean;
  /** First working day on or after `jour`. */
  premierOuvre(jour: Jour): Jour;
  /** First working day strictly after `jour`. */
  suivant(jour: Jour): Jour;
  /** Working days from `de` to `a`: positive when `a` is later. */
  ecart(de: Jour, a: Jour): number;
  axe(origine: Jour): Axe;
}

function lendemain(jour: Jour): Jour {
  const date = versBase(jour);
  date.setUTCDate(date.getUTCDate() + 1);
  return depuisBase(date);
}

function jourSemaine(jour: Jour): number {
  return versBase(jour).getUTCDay() || 7;
}

export function creerCalendrier({ joursOuvres, joursFermes }: ReglagesCalendrier): Calendrier {
  const ouvres = new Set(joursOuvres.filter((j) => Number.isInteger(j) && j >= 1 && j <= 7));
  if (ouvres.size === 0) throw new Error("Les paramètres doivent contenir au moins un jour ouvré.");
  const fermes = new Set(joursFermes);

  const estOuvre = (jour: Jour) => ouvres.has(jourSemaine(jour)) && !fermes.has(jour);
  const premierOuvre = (jour: Jour) => {
    let j = jour;
    while (!estOuvre(j)) j = lendemain(j);
    return j;
  };
  const suivant = (jour: Jour) => premierOuvre(lendemain(jour));

  function ecart(de: Jour, a: Jour): number {
    if (a < de) return -ecart(a, de);
    let nombre = 0;
    for (let j = suivant(de); j <= a; j = suivant(j)) nombre++;
    return nombre;
  }

  function axe(origine: Jour): Axe {
    const jours = [premierOuvre(origine)];
    const numeros = new Map([[jours[0]!, 0]]);
    const dernier = () => jours[jours.length - 1]!;
    const prolonger = () => {
      const j = suivant(dernier());
      numeros.set(j, jours.length);
      jours.push(j);
    };
    return {
      jour(index) {
        while (jours.length <= index) prolonger();
        return jours[index]!;
      },
      index(jour) {
        if (jour <= jours[0]!) return 0;
        const ouvre = premierOuvre(jour);
        while (dernier() < ouvre) prolonger();
        return numeros.get(ouvre)!;
      },
    };
  }

  return { estOuvre, premierOuvre, suivant, ecart, axe };
}
