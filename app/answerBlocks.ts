type Block = string | { headers: string[]; rows: string[][] };

function cells(line: string) {
  const row = line.trim().replace(/^\\\|/, "|");
  if (!row.startsWith("|") || !row.endsWith("|")) return [];
  return row
    .slice(1, -1)
    .split(/(?<!\\)\|/)
    .map((cell) =>
      cell.trim().replaceAll("\\|", "|").replaceAll("&#124;", "|"),
    );
}

// Only recognize complete pipe tables. All cell content remains React text.
export function answerBlocks(text: string) {
  const lines = text.split("\n");
  const blocks: Block[] = [];
  let start = 0;
  for (let i = 0; i + 1 < lines.length; i++) {
    const headers = cells(lines[i]);
    if (headers.length < 2) continue;
    const divider = cells(lines[i + 1]);
    if (
      divider.length !== headers.length ||
      !divider.every((cell) => /^:?-{3,}:?$/.test(cell))
    )
      continue;
    const before = lines.slice(start, i).join("\n").trim();
    if (before) blocks.push(before);
    const rows = [];
    i++;
    while (i + 1 < lines.length) {
      const row = cells(lines[i + 1]);
      if (row.length !== headers.length) break;
      rows.push(row);
      i++;
    }
    blocks.push({ headers, rows });
    start = i + 1;
  }
  const rest = lines.slice(start).join("\n").trim();
  if (rest) blocks.push(rest);
  return blocks;
}
