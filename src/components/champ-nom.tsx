import { champ, etiquette } from "./styles";

export function ChampNom({ valeur, aide }: { valeur?: string; aide: string }) {
  return (
    <label className={etiquette}>
      Nom
      <input name="nom" placeholder={aide} required maxLength={100} defaultValue={valeur} className={champ} />
    </label>
  );
}
