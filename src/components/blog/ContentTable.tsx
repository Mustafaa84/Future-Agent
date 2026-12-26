/**
 * A table that survives a phone.
 *
 * Comparison posts keep their feature matrix inside the article HTML. At 390px
 * that table was 600px wide inside a 358px column, so the right-hand column was
 * cut off by the article's overflow:hidden: the reader lost a tool entirely.
 *
 * This renders the same rows twice: a real table from lg up, and one card per
 * row below it, with each cell labelled by its column heading so the reader
 * always knows which tool a value belongs to. The rows are parsed from the
 * post's own HTML at render time, so the words and numbers are still the
 * article's, not a copy that can drift.
 */

export type ContentTableData = {
  header: string[];
  body: string[][];
};

export function parseTables(html: string): { raw: string; data: ContentTableData }[] {
  const matches = [...html.matchAll(/<table[\s\S]*?<\/table>/gi)];
  if (!matches.length) return [];
  return matches.map((m) => parseTable(m[0])).filter((t): t is { raw: string; data: ContentTableData } => t !== null);
}

function parseTable(raw: string): { raw: string; data: ContentTableData } | null {
  const match = [raw];
  if (!match[0]) return null;

  const decode = (s: string) =>
    s
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/&times;/g, '\u00d7')
      .replace(/&mdash;/g, '\u2014')
      .replace(/&ndash;/g, '\u2013')
      .replace(/&rarr;/g, '\u2192')
      .replace(/&hellip;/g, '\u2026')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#x27;/g, "'")
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/\s+/g, ' ')
      .trim();

  // A cell that spans two columns is still one value under two headings, and a
  // table containing one used to fail the width test below and fall through to the
  // raw HTML - which is how the n8n hosting pricing table shipped with rows
  // hundreds of pixels tall and its last column clipped at 390. The merged cell is
  // expanded into its own column and the columns it covers are left blank, so the
  // row keeps the header's width and the labels stay aligned.
  const rows = [...match[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) => {
    const cells: string[] = []
    for (const cell of row[1].matchAll(/<t([dh])([^>]*)>([\s\S]*?)<\/t\1>/gi)) {
      const span = /colspan\s*=\s*"?\s*(\d+)/i.exec(cell[2] || '')
      const spanWidth = span ? Math.max(1, Math.min(Number(span[1]), 12)) : 1
      cells.push(decode(cell[3]))
      for (let i = 1; i < spanWidth; i++) cells.push('')
    }
    return cells
  });

  const cleaned = rows.filter((r) => r.length > 1);
  if (cleaned.length < 3) return null;

  // Pad rather than reject: a row short by one cell is a blank cell, not a reason
  // to hand the reader a table that cannot be read on a phone. A rowspan cannot be
  // turned into cards honestly, so such a table stays raw and the renderer puts it
  // in a scroll container instead.
  if (/rowspan\s*=/i.test(match[0])) return null;
  const width = Math.max(...cleaned.map((r) => r.length));
  for (const row of cleaned) while (row.length < width) row.push('');

  return {
    raw: match[0],
    data: { header: cleaned[0], body: cleaned.slice(1) },
  };
}

export default function ContentTable({ header, body }: ContentTableData) {
  const [first, ...rest] = header;

  // One table in the DOM. Below lg, globals.css turns it into labelled cards
  // with data-label, so the phone view no longer needs a second copy of every
  // row and every cell.
  return (
    <div className="mb-6 overflow-hidden rounded-xl border border-slate-800">
      <table className="reflow-table w-full table-fixed border-collapse bg-slate-900/40">
        <thead className="bg-slate-800/80">
          <tr>
            {header.map((cell, i) => (
              <th
                key={i}
                className={`border-b border-slate-700 p-3 text-left text-xs font-black uppercase tracking-widest text-slate-400 ${
                  i === 0 ? 'w-[22%]' : ''
                }`}
              >
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((row, ri) => (
            <tr key={ri} className="transition-colors hover:bg-white/[0.02]">
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  data-label={ci === 0 ? undefined : rest[ci - 1] || first}
                  className={`border-b border-slate-800/50 p-3 text-sm align-top ${
                    ci === 0 ? 'font-semibold text-slate-200' : 'text-slate-300'
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
