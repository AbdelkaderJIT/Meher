import type ExcelJS from "exceljs";

/** Sends a file as a download. It is built in memory, never stored on disk. */
export function telechargerFichier(nom: string, type: string, contenu: BodyInit) {
  // The header only takes plain characters; filename* gives the real name.
  const simple = nom.replace(/[^\x20-\x7e]/g, "_");
  return new Response(contenu, {
    headers: {
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${simple}"; filename*=UTF-8''${encodeURIComponent(nom)}`,
      "Cache-Control": "no-store",
    },
  });
}

export async function telecharger({ nom, classeur }: { nom: string; classeur: ExcelJS.Workbook }) {
  return telechargerFichier(nom, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", await classeur.xlsx.writeBuffer());
}
