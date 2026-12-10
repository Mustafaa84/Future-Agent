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

  const rows = [...match[0].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((row) =>
    [...row[1].matchAll(/<t([dh])[^>]*>([\s\S]*?)<\/t\1>/gi)].map((cell) => decode(cell[2]))
  );

  const cleaned = rows.filter((r) => r.length > 1);
  if (cleaned.length < 3) return null;

  const width = cleaned[0].length;
  if (cleaned.some((r) => r.length !== width)) return null;

  return {
    raw: match[0],
    data: { header: cleaned[0], body: cleaned.slice(1) },
  };
}

export default function ContentTable({ header, body }: ContentTableData) {
  const [first, ...rest] = header;

  return (
    <>
      {/* Wide screens: the table, with columns that fit the container */}
      <div className="mb-6 hidden overflow-hidden rounded-xl border border-slate-800 lg:block">
        <table className="w-full table-fixed border-collapse bg-slate-900/40">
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

      {/* Phone: one card per row, each value labelled with its column */}
      <div className="mb-6 space-y-2 lg:hidden">
        {body.map((row, ri) => (
          <div key={ri} className="rounded-xl border border-slate-800 bg-slate-900/50 p-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {row[0]}
            </div>
            <dl className="mt-2 space-y-2">
              {row.slice(1).map((cell, ci) => (
                <div key={ci} className="rounded-lg bg-slate-950/40 p-2.5">
                  <dt className="text-[11px] font-semibold text-cyan-300">{rest[ci] || first}</dt>
                  <dd className="mt-0.5 text-[13px] leading-relaxed text-slate-200">{cell}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </>
  );
}
