/**
 * Figures for comparison pages.
 *
 * Every number these render is parsed from the comparison data that the page
 * already carries (tool.pricing / tool.subscriptionDetails / features), at
 * render time. Nothing here is typed in by hand, so a price corrected in the
 * post data corrects the chart in the same build. That was the whole reason
 * the verdicts went stale twice: a copy of a fact that nobody updated.
 *
 * When a price cannot be read out of the data, the figure says so and shows the
 * page's own wording instead of guessing at a number.
 */

export type ComparisonTool = {
  name: string;
  pricing?: string;
  /** The plan this page's verdict argues about, when that is not the cheapest
   *  paid plan ("Plus" on a page arguing Plus against Pro). Set per page in the
   *  comparison data, so the price figure shows the tiers under discussion and
   *  never inherits whichever plan the directory happens to highlight. */
  priceAnchor?: { label: string; plan?: string };
  subscriptionDetails?: string;
  pros?: string[];
  cons?: string[];
  useCases?: string[];
  integrations?: string[];
};

export type ComparisonFeature = {
  name: string;
  toolAValue: string;
  toolBValue: string;
};

type Price = {
  amount: number;
  monthlyAlt: number | null;
  /** The page's own wording, minus a trailing "(9 Dec 2026)" style date. */
  label: string;
};

const formatMoney = (n: number) =>
  `$${n.toLocaleString('en-US', { minimumFractionDigits: n % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Drop a trailing parenthetical date: the card caption already carries the date. */
const stripDate = (s: string) =>
  s
    .replace(/\s*\((?:[^()]*\b(?:19|20)\d\d)\)\s*$/g, '')
    .replace(/\s*\((?:[^()]*\b(?:19|20)\d\d)\s*$/g, '')
    .trim();

export function parsePrice(label?: string): Price | null {
  if (!label) return null;
  const first = label.match(/\$\s?([\d,]+(?:\.\d+)?)/);
  if (!first) return null;
  const amount = Number(first[1].replace(/,/g, ''));
  if (!Number.isFinite(amount) || amount <= 0) return null;

  // A second figure for the same plan billed month-to-month, when the page
  // states one: "($24 month-to-month)" or "or $16/mo month-to-month".
  let monthlyAlt: number | null = null;
  const alt = label.match(/\$\s?([\d,]+(?:\.\d+)?)\s*(?:\/\s*(?:mo|month|user\/month))?\s*(?:month-to-month|monthly)/i);
  if (alt && Number(alt[1].replace(/,/g, '')) !== amount) {
    monthlyAlt = Number(alt[1].replace(/,/g, ''));
  }

  return { amount, monthlyAlt, label: stripDate(label) };
}

/** Price from the entry-plan label, falling back to the plan line when the
 *  entry-plan cell is prose ("Per month — shared across unlimited users"). */
export function priceFor(
  tool: ComparisonTool
): { price: Price; fromFallback: boolean; anchored: boolean } | null {
  const anchor = parsePrice(tool.priceAnchor?.label);
  if (anchor) return { price: anchor, fromFallback: false, anchored: true };
  const direct = parsePrice(tool.pricing);
  if (direct) return { price: direct, fromFallback: false, anchored: false };
  const fallback = parsePrice(tool.subscriptionDetails);
  if (fallback) return { price: fallback, fromFallback: true, anchored: false };
  return null;
}

const accent = {
  a: {
    text: 'text-cyan-300',
    bar: 'from-cyan-600 to-cyan-400',
    dot: 'bg-cyan-400',
    chip: 'border-cyan-400/30 bg-cyan-500/10 text-cyan-200',
  },
  b: {
    text: 'text-purple-300',
    bar: 'from-purple-600 to-purple-400',
    dot: 'bg-purple-400',
    chip: 'border-purple-400/30 bg-purple-500/10 text-purple-200',
  },
} as const;

/* ------------------------------------------------------------------ */
/* At a glance: the answer, before anything else                       */
/* ------------------------------------------------------------------ */

export function AtAGlance({
  toolA,
  toolB,
  winner,
}: {
  toolA: ComparisonTool;
  toolB: ComparisonTool;
  winner: 'toolA' | 'toolB' | 'tie';
}) {
  const a = priceFor(toolA);
  const b = priceFor(toolB);
  const winnerName = winner === 'toolA' ? toolA.name : winner === 'toolB' ? toolB.name : null;

  const priceLine = (tool: ComparisonTool, p: ReturnType<typeof priceFor>) => {
    if (!p) return tool.pricing || 'See the plan page';
    const { price, fromFallback } = p;
    return (
      <>
        <span className={`text-base font-bold ${p === a ? accent.a.text : accent.b.text}`}>
          {formatMoney(price.amount)}
          <span className="text-xs font-medium text-slate-400">/mo</span>
        </span>
        {p.anchored && tool.priceAnchor?.plan && (
          <span className="ml-1 text-[11px] font-semibold text-slate-400">{tool.priceAnchor.plan}</span>
        )}
        {price.monthlyAlt !== null && (
          <span className="ml-1 text-[11px] text-slate-500">
            or {formatMoney(price.monthlyAlt)} monthly
          </span>
        )}
        {fromFallback && <span className="ml-1 text-[11px] text-slate-500">from its plan line</span>}
      </>
    );
  };

  return (
    <section
      aria-label="At a glance"
      className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 shadow-lg sm:p-5"
    >
      <h2 className="mb-3 text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">
        At a glance
      </h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:gap-4">
        <div className="order-first col-span-2 sm:order-2 sm:col-span-1">
          <div
            className={`flex items-center gap-2 rounded-xl border px-3 py-2 ${
              winnerName ? 'border-yellow-500/30 bg-yellow-500/10' : 'border-white/10 bg-white/5'
            }`}
          >
            <span className="text-lg leading-none" aria-hidden="true">
              {winnerName ? '🏆' : '⚖️'}
            </span>
            <span className="text-sm font-semibold text-white">
              {winnerName ? `Winner: ${winnerName}` : "It's a tie"}
            </span>
          </div>
        </div>

        <div className="order-2 rounded-xl border border-white/10 bg-slate-950/50 p-3 sm:order-1">
          <div className="flex items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${accent.a.dot}`} aria-hidden="true" />
            <span className="truncate text-[13px] font-semibold text-white">{toolA.name}</span>
          </div>
          <div className="mt-1 leading-tight">{priceLine(toolA, a)}</div>
          <div className="mt-1 text-[11px] leading-snug text-slate-400">
            {a ? a.price.label : 'Price not stated in the data'}
          </div>
        </div>

        <div className="order-3 rounded-xl border border-white/10 bg-slate-950/50 p-3 sm:order-3">
          <div className="flex items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${accent.b.dot}`} aria-hidden="true" />
            <span className="truncate text-[13px] font-semibold text-white">{toolB.name}</span>
          </div>
          <div className="mt-1 leading-tight">{priceLine(toolB, b)}</div>
          <div className="mt-1 text-[11px] leading-snug text-slate-400">
            {b ? b.price.label : 'Price not stated in the data'}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Price comparison: the gap between the two entry plans, drawn        */
/* ------------------------------------------------------------------ */

export function PriceCompare({ toolA, toolB }: { toolA: ComparisonTool; toolB: ComparisonTool }) {
  const a = priceFor(toolA);
  const b = priceFor(toolB);

  if (!a || !b) {
    return (
      <section
        aria-label="Starting prices"
        className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 sm:p-6"
      >
        <h2 className="text-lg font-bold text-white">What each one costs</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
          One side of this comparison states its entry price in prose rather than as a figure, so
          there is nothing to scale a bar against. As published:
        </p>
        <dl className="mt-3 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {toolA.name}
            </dt>
            <dd className="mt-1 text-[13px] text-slate-200">{toolA.pricing || 'Not stated'}</dd>
          </div>
          <div className="rounded-xl border border-white/10 bg-slate-950/50 p-3">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              {toolB.name}
            </dt>
            <dd className="mt-1 text-[13px] text-slate-200">{toolB.pricing || 'Not stated'}</dd>
          </div>
        </dl>
      </section>
    );
  }

  const anchored = a.anchored || b.anchored;
  const withPlan = (tool: ComparisonTool) =>
    tool.priceAnchor?.plan ? `${tool.name} ${tool.priceAnchor.plan}` : tool.name;
  const caption = anchored
    ? `${withPlan(toolA)} against ${withPlan(toolB)}, per month, in US dollars. The line under each bar is the price wording on the page.`
    : 'Cheapest paid plan on each side, per month, in US dollars. The line under each bar is the price wording on the page.';

  const max = Math.max(a.price.amount, b.price.amount);
  const min = Math.min(a.price.amount, b.price.amount);
  const cheaper = a.price.amount === b.price.amount ? null : a.price.amount < b.price.amount ? toolA : toolB;
  const gap = max - min;

  const summary =
    !cheaper
      ? `Both entry plans cost ${formatMoney(min)} a month.`
      : gap < 0.5
        ? `The two entry plans are within a few cents of each other, at ${formatMoney(min)} and ${formatMoney(max)} a month.`
        : `${cheaper.name} starts ${formatMoney(gap)} a month cheaper: ${formatMoney(min)} against ${formatMoney(max)}.`;

  const bar = (
    tool: ComparisonTool,
    p: ReturnType<typeof priceFor>,
    tone: keyof typeof accent
  ) => {
    if (!p) return null;
    const pct = Math.max((p.price.amount / max) * 100, 6);
    return (
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${accent[tone].dot}`} aria-hidden="true" />
            <span className="truncate text-[13px] font-semibold text-white">{tool.name}</span>
          </span>
          <span className={`shrink-0 text-sm font-bold ${accent[tone].text}`}>
            {formatMoney(p.price.amount)}
            <span className="text-[11px] font-medium text-slate-400">/mo</span>
          </span>
        </div>
        <div className="mt-1.5 h-3 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${accent[tone].bar}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-1 text-[11px] leading-snug text-slate-400">
          {p.price.label}
          {p.price.monthlyAlt !== null && ` · ${formatMoney(p.price.monthlyAlt)} month-to-month`}
        </div>
      </div>
    );
  };

  return (
    <section
      aria-labelledby="price-compare-heading"
      className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 shadow-lg sm:p-6"
    >
      <h2 id="price-compare-heading" className="text-lg font-bold text-white">
        What each one costs
      </h2>
      <p className="mt-1 text-[12px] leading-relaxed text-slate-400">{caption}</p>
      <div
        role="img"
        aria-label={`Bar chart of monthly ${anchored ? 'prices for the plans this comparison argues about' : 'entry prices'}. ${toolA.name} ${formatMoney(a.price.amount)} a month, ${toolB.name} ${formatMoney(b.price.amount)} a month. ${summary}`}
        className="mt-4 space-y-4"
      >
        {bar(toolA, a, 'a')}
        {bar(toolB, b, 'b')}
      </div>
      <p className="mt-4 border-t border-white/5 pt-3 text-[13px] font-semibold text-slate-200">
        {summary}
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Plan ladder: every published tier on one scale                      */
/* ------------------------------------------------------------------ */

type Tier = { name: string; price: number | null };

/**
 * Read the tier ladder out of the page's own subscription line:
 * "Free · Pro $10/mo ($15 credits) · Max $100/user/mo" becomes three tiers.
 * A tier with no figure ("Enterprise custom") keeps its place with no bar, so
 * the ladder never invents a price for it.
 */
export function parseTiers(line?: string): Tier[] {
  if (!line) return [];
  return line
    .split('·')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const money = part.match(/\$\s?([\d,]+(?:\.\d+)?)/);
      const name = part
        .split(/\$|\(|,/)[0]
        .replace(/\b(billed|annual|annually|monthly|month-to-month|self-hosted)\b/gi, '')
        .replace(/\s+/g, ' ')
        .replace(/\s+(from|custom)$/i, '')
        .trim();
      if (money) {
        const price = Number(money[1].replace(/,/g, ''));
        return { name: name || 'Plan', price: Number.isFinite(price) ? price : null };
      }
      const isFree = /^free/i.test(part);
      return { name: name || part, price: isFree ? 0 : null };
    })
    .slice(0, 6);
}

export function PlanLadder({ toolA, toolB }: { toolA: ComparisonTool; toolB: ComparisonTool }) {
  const a = parseTiers(toolA.subscriptionDetails || toolA.pricing);
  const b = parseTiers(toolB.subscriptionDetails || toolB.pricing);
  const prices = [...a, ...b].map((t) => t.price).filter((p): p is number => typeof p === 'number');
  if (a.length < 2 || b.length < 2 || prices.length < 3) return null;

  const paidA = a.filter((t) => typeof t.price === 'number' && t.price > 0);
  const paidB = b.filter((t) => typeof t.price === 'number' && t.price > 0);
  const topA = paidA.length ? Math.max(...paidA.map((t) => t.price as number)) : 0;
  const topB = paidB.length ? Math.max(...paidB.map((t) => t.price as number)) : 0;

  // Each column is scaled to that tool's own top tier: one shared scale turned
  // every honest bar into a sliver wherever a vendor sells a $800 plan beside a
  // $20 one. Every row prints its own price, and the line under each column
  // carries the cross-tool comparison.
  const column = (tool: ComparisonTool, tiers: Tier[], tone: keyof typeof accent, top: number) => {
    const max = top || 1;
    return (
    <div>
      <div className="flex items-center gap-1.5">
        <span className={`h-2 w-2 shrink-0 rounded-full ${accent[tone].dot}`} aria-hidden="true" />
        <span className="truncate text-[12px] font-semibold text-white">{tool.name}</span>
      </div>
      <ul className="mt-2 space-y-2">
        {tiers.map((tier, i) => (
          <li key={`${tier.name}-${i}`}>
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[11px] text-slate-300">{tier.name}</span>
              <span className={`shrink-0 text-[11px] font-bold ${accent[tone].text}`}>
                {tier.price === null ? 'custom' : tier.price === 0 ? 'free' : `${formatMoney(tier.price)}/mo`}
              </span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              {/* A free tier draws no bar: an empty track reads as zero, while a
                  1% hairline reads as a rendering bug on a phone. */}
              {tier.price !== null && tier.price > 0 && (
                <div
                  className={`h-full rounded-full bg-gradient-to-r ${accent[tone].bar}`}
                  style={{ width: `${Math.max((tier.price / max) * 100, 2)}%` }}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-slate-500">
        {top > 0 ? `Top tier on this page: ${formatMoney(top)} a month` : 'No published ceiling'}
      </p>
    </div>
    );
  };

  return (
    <section
      aria-labelledby="plan-ladder-heading"
      className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 shadow-lg sm:p-6"
    >
      <h2 id="plan-ladder-heading" className="text-lg font-bold text-white">
        How each plan ladder climbs
      </h2>
      <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
        Every tier the page lists, in its own order. Each column is scaled to that tool&apos;s own top
        tier, so read the price on the row, not the bar length. The tiers are not like-for-like.
      </p>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 sm:gap-6">
        {column(toolA, a, 'a', topA)}
        {column(toolB, b, 'b', topB)}
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Feature scorecard: which side the page flags more often             */
/* ------------------------------------------------------------------ */

const STAR = '⭐';

export function FeatureScore({
  features,
  toolA,
  toolB,
}: {
  features: ComparisonFeature[];
  toolA: ComparisonTool;
  toolB: ComparisonTool;
}) {
  const scored = features
    .map((f) => ({
      name: f.name,
      a: (f.toolAValue || '').includes(STAR),
      b: (f.toolBValue || '').includes(STAR),
    }))
    .filter((r) => r.a || r.b);

  if (scored.length < 2) return null;

  const aWins = scored.filter((r) => r.a).length;
  const bWins = scored.filter((r) => r.b).length;
  const ties = scored.filter((r) => r.a && r.b).length;
  const total = scored.length;
  const aPct = ((aWins / total) * 100).toFixed(1);
  const bPct = ((bWins / total) * 100).toFixed(1);
  const lead =
    aWins === bWins
      ? 'Both sides are flagged on the same number of rows.'
      : `${(aWins > bWins ? toolA : toolB).name} is flagged on ${Math.abs(aWins - bWins)} more ${
          Math.abs(aWins - bWins) === 1 ? 'row' : 'rows'
        } than ${(aWins > bWins ? toolB : toolA).name}.`;

  const aOnly = scored.filter((r) => r.a && !r.b).map((r) => r.name);
  const bOnly = scored.filter((r) => r.b && !r.a).map((r) => r.name);

  return (
    <section
      aria-labelledby="feature-score-heading"
      className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 shadow-lg sm:p-6"
    >
      <h2 id="feature-score-heading" className="text-lg font-bold text-white">
        Where the stronger value sits
      </h2>
      <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
        Counted from the {features.length} feature rows on this page. A row counts when the
        comparison marks that side as the better value in it.
      </p>

      <div
        role="img"
        aria-label={`Scorecard across ${total} flagged feature rows. ${toolA.name} is flagged on ${aWins}, ${toolB.name} on ${bWins}. ${lead}`}
        className="mt-4"
      >
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full bg-gradient-to-r ${accent.a.bar}`}
            style={{ width: `${aPct}%` }}
          />
          <div
            className={`h-full bg-gradient-to-r ${accent.b.bar}`}
            style={{ width: `${bPct}%` }}
          />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${accent.a.dot}`} aria-hidden="true" />
              <span className="truncate text-[12px] font-semibold text-white">{toolA.name}</span>
            </div>
            <div className={`text-xl font-bold ${accent.a.text}`}>
              {aWins}
              <span className="ml-1 text-[11px] font-medium text-slate-400">
                of {total} rows
              </span>
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${accent.b.dot}`} aria-hidden="true" />
              <span className="truncate text-[12px] font-semibold text-white">{toolB.name}</span>
            </div>
            <div className={`text-xl font-bold ${accent.b.text}`}>
              {bWins}
              <span className="ml-1 text-[11px] font-medium text-slate-400">
                of {total} rows
              </span>
            </div>
          </div>
        </div>
      </div>

      <p className="mt-3 text-[13px] font-semibold text-slate-200">{lead}</p>
      {ties > 0 && (
        <p className="mt-1 text-[11px] text-slate-500">
          {ties === 1 ? 'One row is flagged for both sides.' : `${ties} rows are flagged for both sides.`}
        </p>
      )}
      {(aOnly.length > 0 || bOnly.length > 0) && (
        <div className="mt-3 space-y-1.5 border-t border-white/5 pt-3">
          {aOnly.length > 0 && (
            <p className="text-[11px] leading-snug text-slate-400">
              <span className={`font-semibold ${accent.a.text}`}>{toolA.name}:</span>{' '}
              {aOnly.join(' · ')}
            </p>
          )}
          {bOnly.length > 0 && (
            <p className="text-[11px] leading-snug text-slate-400">
              <span className={`font-semibold ${accent.b.text}`}>{toolB.name}:</span>{' '}
              {bOnly.join(' · ')}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
