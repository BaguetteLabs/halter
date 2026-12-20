// CSV and TSV as a table (story 5.7). A small parser for RFC 4180: quoted fields, doubled quotes,
// commas or tabs inside quotes, and line breaks inside quotes.
export function delimiterFor(path: string): "," | "\t" | null {
  const ext = path.split(".").pop()?.toLowerCase();
  return ext === "csv" ? "," : ext === "tsv" || ext === "tab" ? "\t" : null;
}

export function parseCsv(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const t = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"') { if (t[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
      else field += c;
    } else if (c === '"' && field === "") quoted = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(field); field = ""; rows.push(row); row = [];
    } else field += c;
  }
  if (field !== "" || row.length > 0) { row.push(field); rows.push(row); }
  return rows;
}

export const MAX_ROWS = 5000;
