export interface ParsedCsvTable {
  headers: string[];
  rows: string[][];
  columnCount: number;
  delimiter: "," | "\t" | ";";
}

function detectDelimiter(text: string): "," | "\t" | ";" {
  const firstLineEnd = text.indexOf("\n");
  const sample = firstLineEnd >= 0 ? text.slice(0, firstLineEnd) : text.slice(0, 2048);
  let inQuotes = false;
  let commas = 0;
  let tabs = 0;
  let semicolons = 0;

  for (let i = 0; i < sample.length; i += 1) {
    const ch = sample[i];
    if (ch === '"') {
      if (inQuotes && sample[i + 1] === '"') {
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
      continue;
    }
    if (inQuotes) continue;
    if (ch === ",") commas += 1;
    else if (ch === "\t") tabs += 1;
    else if (ch === ";") semicolons += 1;
  }

  if (tabs > commas && tabs >= semicolons) return "\t";
  if (semicolons > commas && semicolons > tabs) return ";";
  return ",";
}

export function parseCsvTable(rawText: string): ParsedCsvTable {
  const delimiter = detectDelimiter(rawText);
  const records: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < rawText.length; i += 1) {
    const ch = rawText[i];
    if (inQuotes) {
      if (ch === '"') {
        if (rawText[i + 1] === '"') {
          currentCell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell);
      currentCell = "";
    } else if (ch === "\n") {
      currentRow.push(currentCell);
      currentCell = "";
      if (currentRow.length > 1 || currentRow[0] !== "") {
        records.push(currentRow);
      }
      currentRow = [];
    } else if (ch !== "\r") {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell);
    if (currentRow.length > 1 || currentRow[0] !== "") {
      records.push(currentRow);
    }
  }

  const columnCount = records.reduce((max, row) => Math.max(max, row.length), 0);
  if (records.length === 0 || columnCount === 0) {
    return { headers: [], rows: [], columnCount: 0, delimiter };
  }

  const normalizeRow = (row: string[]): string[] => {
    if (row.length === columnCount) return row;
    return [...row, ...Array.from({ length: columnCount - row.length }, () => "")];
  };

  const headers = normalizeRow(records[0] ?? []);
  const rows = records.slice(1).map(normalizeRow);
  return { headers, rows, columnCount, delimiter };
}
