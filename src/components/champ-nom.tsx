import { champ, etiquette } from "./styles";

export function ChampNom({ valeur }: { valeur?: string }) {
  return (
    <label className={etiquette}>
      Nom
      <input name="nom" required maxLength={100} defaultValue={valeur} className={champ} />
    </label>
  );
}
