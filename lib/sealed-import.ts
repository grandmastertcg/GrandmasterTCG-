import { readSealedDraft, sealedIdentityKey, type SealedIdentity } from "@/lib/sealed";

export type SealedImportStatus = "ready" | "duplicate" | "invalid" | "skipped";

export type SealedImportRow = {
  line: number;
  status: SealedImportStatus;
  message: string;
  draft: SealedIdentity | null;
  identity: string;
  photographFile: string;
  photographRights: string;
};

const COLUMNS = ["name", "game", "set_name", "language", "edition", "product_kind", "release_date", "barcode", "manufacturer", "length_mm", "width_mm", "height_mm", "weight_g", "stackable", "photograph_file", "photograph_rights", "source_note"] as const;

function parseCsv(text: string) {
  const rows: string[][] = [];
  let cell = "";
  let row: string[] = [];
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < source.length; index += 1) {
    const character = source[index];
    if (quoted) {
      if (character === "\"" && source[index + 1] === "\"") {
        cell += "\"";
        index += 1;
      } else if (character === "\"") quoted = false;
      else cell += character;
      continue;
    }
    if (character === "\"") quoted = true;
    else if (character === ",") {
      row.push(cell);
      cell = "";
    } else if (character === "\n") {
      row.push(cell.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      cell = "";
    } else cell += character;
  }
  if (cell.length || row.length) {
    row.push(cell.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((value) => value.trim()));
}

function rightsError(fileName: string, rights: string) {
  if (!fileName || !rights) return "Name the authorised photograph and who gave permission to store it.";
  if (/^https?:\/\//i.test(fileName) || /^https?:\/\//i.test(rights)) return "Do not paste a photograph address. Name the file the shop is allowed to store.";
  if (fileName.length > 180 || rights.length > 240) return "The photograph note is too long.";
  return "";
}

/** Preview only. Nothing is written, fetched, or purchased. */
export function previewSealedCsv(text: string, existing: { identity: string; barcode: string | null }[]): SealedImportRow[] {
  const table = parseCsv(text);
  if (!table.length) return [];
  const header = table[0].map((column) => column.trim().toLowerCase());
  const missing = COLUMNS.filter((column) => !header.includes(column));
  if (missing.length) {
    return [{ line: 1, status: "invalid", message: `The heading is missing ${missing[0]}.`, draft: null, identity: "", photographFile: "", photographRights: "" }];
  }
  const index = new Map(header.map((column, position) => [column, position]));
  const seen = new Set(existing.map((row) => row.identity));
  const barcodes = new Set(existing.flatMap((row) => row.barcode ? [row.barcode] : []));
  const rows: SealedImportRow[] = [];
  for (let line = 1; line < table.length; line += 1) {
    const values = table[line];
    const cell = (name: string) => (values[index.get(name) ?? -1] ?? "").trim();
    const name = cell("name");
    if (!name || name.startsWith("Enter the name") || name === "SYNTHETIC SEALED Example only") {
      rows.push({ line: line + 1, status: "skipped", message: "Template note. It is not imported.", draft: null, identity: "", photographFile: "", photographRights: "" });
      continue;
    }
    const photographFile = cell("photograph_file");
    const photographRights = cell("photograph_rights");
    const rights = rightsError(photographFile, photographRights);
    const read = readSealedDraft({
      name,
      game: cell("game"),
      set_name: cell("set_name"),
      language: cell("language"),
      edition: cell("edition"),
      product_kind: cell("product_kind"),
      release_date: cell("release_date"),
      barcode: cell("barcode"),
      manufacturer: cell("manufacturer"),
      length_mm: cell("length_mm"),
      width_mm: cell("width_mm"),
      height_mm: cell("height_mm"),
      weight_g: cell("weight_g"),
      stackable: cell("stackable")
    });
    if ("error" in read || rights) {
      rows.push({ line: line + 1, status: "invalid", message: rights || ("error" in read ? read.error : "This row could not be read."), draft: null, identity: "", photographFile, photographRights });
      continue;
    }
    const identity = sealedIdentityKey(read.draft);
    const barcode = read.draft.barcode;
    if (seen.has(identity) || (barcode != null && barcodes.has(barcode))) {
      rows.push({ line: line + 1, status: "duplicate", message: "This product or barcode is already in the catalogue or earlier in this file.", draft: read.draft, identity, photographFile, photographRights });
      continue;
    }
    if (cell("source_note").length < 8) {
      rows.push({ line: line + 1, status: "invalid", message: "Say where the facts were checked.", draft: null, identity, photographFile, photographRights });
      continue;
    }
    seen.add(identity);
    if (barcode) barcodes.add(barcode);
    rows.push({ line: line + 1, status: "ready", message: "Ready to add. The photograph file is not downloaded.", draft: read.draft, identity, photographFile, photographRights });
  }
  return rows;
}
