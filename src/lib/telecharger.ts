import type ExcelJS from "exceljs";

/** Sends the workbook as a download. It is built in memory, never stored on disk. */
export async function telecharger({ nom, classeur }: { nom: string; classeur: ExcelJS.Workbook }) {
  // The header only takes plain characters; filename* gives the real name.
  const simple = nom.replace(/[^\x20-\x7e]/g, "_");
  return new Response(await classeur.xlsx.writeBuffer(), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${simple}"; filename*=UTF-8''${encodeURIComponent(nom)}`,
      "Cache-Control": "no-store",
    },
  });
}
