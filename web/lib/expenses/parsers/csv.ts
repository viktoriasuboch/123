const DELIMITERS = [",", ";", "\t", "|"] as const;

function detectDelimiter(text: string): string {
  const sample = text.split(/\r?\n/).slice(0, 20);
  let best: string = ",";
  let bestScore = -1;
  for (const d of DELIMITERS) {
    const counts = sample
      .filter((l) => l.trim())
      .map((l) => l.split(d).length - 1);
    if (counts.length === 0) continue;
    const min = Math.min(...counts);
    const score = min > 0 ? min * 100 - (Math.max(...counts) - min) : 0;
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

/** RFC 4180 parser: quoted fields, doubled quotes, CRLF, auto delimiter. */
export function parseCsv(raw: string): string[][] {
  const text = raw.replace(/^﻿/, "");
  const delimiter = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      field = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else {
      field += ch;
    }
  }
  row.push(field);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}
