'use client';

import { useState } from 'react';
import type { ReactNode } from 'react';
import Link from 'next/link';
import ToolLogo from '@/components/ToolLogo';
import { AtAGlance, PriceCompare, PlanLadder, FeatureScore } from '@/components/blog/comparison-figures';

interface ToolComparisonProps {
    toolA: {
        slug?: string;
        name: string;
        logo: string;
        rating: number;
        cta: string;
        pros?: string[];
        cons?: string[];
        pricing?: string;
        priceAnchor?: { label: string; plan?: string };
        useCases?: string[];
        integrations?: string[];
        subscriptionDetails?: string;
    };
    toolB: {
        slug?: string;
        name: string;
        logo: string;
        rating: number;
        cta: string;
        pros?: string[];
        cons?: string[];
        pricing?: string;
        priceAnchor?: { label: string; plan?: string };
        useCases?: string[];
        integrations?: string[];
        subscriptionDetails?: string;
    };
    verdict: {
        winner: 'toolA' | 'toolB' | 'tie';
        summary: string;
        verifiedOn?: string;
        sources?: string[];
    };
    features: {
        name: string;
        toolAValue: string;
        toolBValue: string;
    }[];
}

type MatrixRow = {
    key: string;
    label: string;
    /** Rendering hint for the desktop table cell and the mobile card. */
    kind: 'price' | 'pros' | 'cons' | 'muted' | 'tags' | 'text';
    a: ReactNode;
    b: ReactNode;
};

export default function ComparisonPost({ toolA, toolB, verdict, features }: ToolComparisonProps) {
    const [copied, setCopied] = useState(false);

    const handleShare = () => {
        if (typeof window === 'undefined') return;
        navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const winner = verdict.winner === 'toolA' ? toolA : verdict.winner === 'toolB' ? toolB : null;

    // Caption under the verdict card: when the facts were last checked, and the one
    // method claim a reader is owed. Kept out of the summary, which is opinion.
    const verifiedLabel = (() => {
        if (!verdict.verifiedOn) return null;
        const d = new Date(`${verdict.verifiedOn}T00:00:00Z`);
        if (Number.isNaN(d.getTime())) return null;
        const day = d.getUTCDate();
        const month = d.toLocaleString('en-GB', { month: 'long', timeZone: 'UTC' });
        return `${day} ${month} ${d.getUTCFullYear()}`;
    })();

    const isValidUrl = (url: string) => {
        if (!url) return false;
        return url.startsWith('http') || url.startsWith('https') || url.startsWith('/');
    };

    const ComparisonToolLogo = ({ tool, color, size = 'large' }: { tool: { logo: string; name: string; slug?: string }, color: string, size?: 'small' | 'large' }) => {
        const dimensions = size === 'small' ? 'w-12 h-12' : 'w-20 h-20 md:w-24 md:h-24';
        const borderColor = color === 'cyan' ? 'border-cyan-400/30' : 'border-purple-400/30';

        return (
            <ToolLogo
                name={tool.name}
                logo={tool.logo}
                slug={tool.slug}
                className={`${dimensions} rounded-2xl border ${borderColor} shadow-2xl ring-1 ring-white/10`}
                iconClassName={size === 'small' ? 'text-lg' : 'text-3xl'}
            />
        );
    };

    /* ---------------------------------------------------------------- */
    /* Comparison matrix rows, built once and rendered two ways:         */
    /* a table from lg up, stacked cards below it. The old table had a   */
    /* 900px minimum width, which meant a phone scrolled sideways to read */
    /* a single row.                                                    */
    /* ---------------------------------------------------------------- */

    const bulletList = (items: string[] | undefined, tone: 'pro' | 'con'): ReactNode => {
        if (!items?.length) return <span className="text-xs text-slate-500">Not listed</span>;
        return (
            <ul className="space-y-1.5">
                {items.map((item, i) => (
                    <li key={i} className="flex gap-2 text-xs leading-relaxed text-slate-300">
                        <span className={`shrink-0 ${tone === 'pro' ? 'text-green-400' : 'text-red-400'}`}>
                            {tone === 'pro' ? '✓' : '×'}
                        </span>
                        <span>{item}</span>
                    </li>
                ))}
            </ul>
        );
    };

    const tagList = (items: string[] | undefined, tone: 'use' | 'integration'): ReactNode => {
        if (!items?.length) {
            return <span className="text-xs text-slate-500">Not listed</span>;
        }
        return (
            <div className="flex flex-wrap gap-1.5">
                {items.map((tag, i) => (
                    <span
                        key={i}
                        className={`rounded border px-1.5 py-0.5 text-[11px] ${
                            tone === 'use'
                                ? 'border-white/10 bg-slate-800 text-slate-300'
                                : 'border-pink-500/20 bg-pink-500/10 text-pink-300'
                        }`}
                    >
                        {tag}
                    </span>
                ))}
            </div>
        );
    };

    const rows: MatrixRow[] = [
        {
            key: 'price',
            label: 'Starting Price',
            kind: 'price',
            a: toolA.pricing || 'Contact Sales',
            b: toolB.pricing || 'Contact Sales',
        },
        {
            key: 'pros',
            label: 'Pros',
            kind: 'pros',
            a: bulletList(toolA.pros, 'pro'),
            b: bulletList(toolB.pros, 'pro'),
        },
        {
            key: 'cons',
            label: 'Cons',
            kind: 'cons',
            a: bulletList(toolA.cons, 'con'),
            b: bulletList(toolB.cons, 'con'),
        },
        {
            key: 'subscription',
            label: 'Subscription',
            kind: 'muted',
            a: toolA.subscriptionDetails || toolA.pricing || 'No details available',
            b: toolB.subscriptionDetails || toolB.pricing || 'No details available',
        },
        ...(toolA.useCases?.length || toolB.useCases?.length
            ? [
                  {
                      key: 'use-cases',
                      label: 'Best Use Cases',
                      kind: 'tags' as const,
                      a: tagList(toolA.useCases, 'use'),
                      b: tagList(toolB.useCases, 'use'),
                  },
              ]
            : []),
        ...(toolA.integrations?.length || toolB.integrations?.length ? [{
            key: 'integrations',
            label: 'Integrations',
            kind: 'tags' as const,
            a: tagList(toolA.integrations, 'integration'),
            b: tagList(toolB.integrations, 'integration'),
        }] : []),
        ...features.map((feature, idx) => ({
            key: `feature-${idx}`,
            label: feature.name,
            kind: 'text' as const,
            a: feature.toolAValue,
            b: feature.toolBValue,
        })),
    ];

    const cellClass = (row: MatrixRow, side: 'a' | 'b') => {
        const border = side === 'b' ? 'border-l border-white/5' : '';
        switch (row.kind) {
            case 'price':
                return `${border} px-4 py-3 font-bold text-base ${side === 'a' ? 'text-cyan-400' : 'text-purple-400'}`;
            case 'pros':
                return `${border} px-4 py-3 align-top bg-green-500/[0.02]`;
            case 'cons':
                return `${border} px-4 py-3 align-top bg-red-500/[0.02]`;
            case 'muted':
                return `${border} px-4 py-3 text-slate-300 text-xs`;
            default:
                return `${border} px-4 py-3 text-xs text-slate-300`;
        }
    };

    return (
        <div className="mx-auto space-y-6 md:space-y-10 mt-0 mb-8 md:mb-16 px-4">
            {/* Hero Battle Header */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border border-white/10 shadow-2xl">
                {/* Animated Background Pattern */}
                <div className="absolute inset-0 opacity-30">
                    <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/10 via-transparent to-purple-500/10" />
                    <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.05) 1px, transparent 0)', backgroundSize: '40px 40px' }} />
                </div>

                <div className="relative p-6 sm:p-8 md:p-12">
                    {/* Title Badge */}
                    <div className="flex justify-center mb-8">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-cyan-500/10 to-purple-500/10 border border-white/10">
                            <span className="text-xs font-bold text-cyan-400 uppercase tracking-wider">HEAD-TO-HEAD COMPARISON</span>
                        </div>
                    </div>

                    <div className="grid md:grid-cols-3 gap-8 items-center">
                        {/* Tool A */}
                        <div className="flex flex-col items-center text-center space-y-4">
                            <ComparisonToolLogo tool={toolA} color="cyan" />
                            <div className="space-y-2">
                                <h3 className="text-2xl md:text-3xl font-bold text-white tracking-tight">{toolA.name}</h3>
                            </div>
                            <Link
                                href={toolA.cta}
                                target="_blank"
                                className="w-full md:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-white text-sm font-bold uppercase tracking-wide transition-all shadow-lg shadow-cyan-500/20 hover:shadow-xl hover:shadow-cyan-500/30 hover:-translate-y-0.5"
                            >
                                Try {toolA.name}
                            </Link>
                        </div>

                        {/* VS Divider */}
                        <div className="flex flex-col items-center justify-center">
                            <div className="relative">
                                <div className="w-16 h-16 rounded-full bg-gradient-to-br from-cyan-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-2xl">
                                    <div className="w-14 h-14 rounded-full bg-slate-900 flex items-center justify-center">
                                        <span className="text-xl font-black text-white">VS</span>
                                    </div>
                                </div>
                                <div className="absolute -inset-2 bg-gradient-to-r from-cyan-500 to-purple-500 rounded-full blur-xl opacity-30 -z-10" />
                            </div>
                        </div>

                        {/* Tool B */}
                        <div className="flex flex-col items-center text-center space-y-4">
                            <ComparisonToolLogo tool={toolB} color="purple" />
                            <div className="space-y-2">
                                <h3 className="text-2xl md:text-3xl font-bold text-white tracking-tight">{toolB.name}</h3>
                            </div>
                            <Link
                                href={toolB.cta}
                                target="_blank"
                                className="w-full md:w-auto px-6 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400 text-white text-sm font-bold uppercase tracking-wide transition-all shadow-lg shadow-purple-500/20 hover:shadow-xl hover:shadow-purple-500/30 hover:-translate-y-0.5"
                            >
                                Try {toolB.name}
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            {/* The answer, and the two prices, before the detail */}
            <AtAGlance toolA={toolA} toolB={toolB} winner={verdict.winner} />

            <PriceCompare toolA={toolA} toolB={toolB} />

            {/* Unified Comparison Matrix — table from lg, stacked cards below */}
            <div className="rounded-2xl bg-slate-900/80 border border-white/10 overflow-hidden shadow-xl backdrop-blur ring-1 ring-white/5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
                    <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                        Side by side
                    </h2>
                    <span className="text-[11px] text-slate-500">
                        {rows.length} rows
                    </span>
                </div>

                {/* Desktop / tablet table */}
                <div className="hidden lg:block">
                    <table className="w-full table-fixed border-collapse">
                        <thead>
                            <tr className="bg-slate-950/50 border-b border-white/10">
                                <th className="w-1/4 px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">Feature</th>
                                <th className="w-[37.5%] px-4 py-3 text-left border-l border-white/5">
                                    <div className="flex items-center gap-2">
                                        <ComparisonToolLogo tool={toolA} color="cyan" size="small" />
                                        <span className="font-bold text-white text-base">{toolA.name}</span>
                                    </div>
                                </th>
                                <th className="w-[37.5%] px-4 py-3 text-left border-l border-white/5">
                                    <div className="flex items-center gap-2">
                                        <ComparisonToolLogo tool={toolB} color="purple" size="small" />
                                        <span className="font-bold text-white text-base">{toolB.name}</span>
                                    </div>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {rows.map((row) => (
                                <tr key={row.key} className="hover:bg-white/[0.02]">
                                    <td className="px-4 py-3 text-sm font-bold text-slate-300 bg-slate-800/20">{row.label}</td>
                                    <td className={cellClass(row, 'a')}>{row.a}</td>
                                    <td className={cellClass(row, 'b')}>{row.b}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* Phone: one card per row, both tools stacked inside it.
                    Pros and cons are the two long rows, so on a phone they open
                    on tap instead of pushing the verdict a dozen screens down. */}
                <div className="lg:hidden divide-y divide-white/5">
                    {rows.map((row) => {
                        const counts =
                            row.kind === 'pros'
                                ? [toolA.pros?.length || 0, toolB.pros?.length || 0]
                                : row.kind === 'cons'
                                  ? [toolA.cons?.length || 0, toolB.cons?.length || 0]
                                  : null;
                        if (counts) {
                            return (
                                <details key={row.key} className="px-3 py-3">
                                    <summary className="flex cursor-pointer items-center justify-between gap-2 rounded-lg bg-slate-950/40 px-2.5 py-2">
                                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                                            {row.label}
                                        </span>
                                        <span className="text-[11px] text-slate-500">
                                            {counts[0] === counts[1]
                                                ? `${counts[0]} each`
                                                : `${counts[0]} vs ${counts[1]}`}{' '}
                                            · tap to open
                                        </span>
                                    </summary>
                                    <div className="mt-2 space-y-2">
                                        <div className="rounded-lg bg-slate-950/40 p-2.5">
                                            <div className="mb-1 flex items-center gap-1.5">
                                                <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400" aria-hidden="true" />
                                                <span className="text-[11px] font-semibold text-cyan-300">{toolA.name}</span>
                                            </div>
                                            <div className="text-[13px] leading-relaxed text-slate-200">{row.a}</div>
                                        </div>
                                        <div className="rounded-lg bg-slate-950/40 p-2.5">
                                            <div className="mb-1 flex items-center gap-1.5">
                                                <span className="h-2 w-2 shrink-0 rounded-full bg-purple-400" aria-hidden="true" />
                                                <span className="text-[11px] font-semibold text-purple-300">{toolB.name}</span>
                                            </div>
                                            <div className="text-[13px] leading-relaxed text-slate-200">{row.b}</div>
                                        </div>
                                    </div>
                                </details>
                            );
                        }
                        return (
                        <div key={row.key} className="px-3 py-3">
                            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                {row.label}
                            </div>
                            <div className="mt-2 space-y-2">
                                <div className="rounded-lg bg-slate-950/40 p-2.5">
                                    <div className="mb-1 flex items-center gap-1.5">
                                        <span className="h-2 w-2 shrink-0 rounded-full bg-cyan-400" aria-hidden="true" />
                                        <span className="text-[11px] font-semibold text-cyan-300">{toolA.name}</span>
                                    </div>
                                    <div className="text-[13px] leading-relaxed text-slate-200">{row.a}</div>
                                </div>
                                <div className="rounded-lg bg-slate-950/40 p-2.5">
                                    <div className="mb-1 flex items-center gap-1.5">
                                        <span className="h-2 w-2 shrink-0 rounded-full bg-purple-400" aria-hidden="true" />
                                        <span className="text-[11px] font-semibold text-purple-300">{toolB.name}</span>
                                    </div>
                                    <div className="text-[13px] leading-relaxed text-slate-200">{row.b}</div>
                                </div>
                            </div>
                        </div>
                        );
                    })}
                </div>
            </div>

            <PlanLadder toolA={toolA} toolB={toolB} />

            <FeatureScore features={features} toolA={toolA} toolB={toolB} />

            {/* Verdict Section */}
            <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 border border-white/10 shadow-2xl">
                <div className="absolute inset-0 bg-gradient-to-r from-cyan-500/5 via-purple-500/5 to-pink-500/5" />
                <div className="relative p-6 sm:p-8 md:p-10">
                    <div className="flex flex-col items-center justify-center mb-6 gap-3">
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-yellow-500/20 to-orange-500/20 border border-yellow-500/30">
                            <span className="text-xs font-bold text-yellow-400 uppercase tracking-wider">🏆 Expert Verdict</span>
                        </div>

                        <button
                            onClick={handleShare}
                            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-[11px] font-black uppercase tracking-widest text-slate-400 hover:text-cyan-400 hover:border-cyan-500/50 transition-all active:scale-95"
                        >
                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                {copied ? (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                                ) : (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6L15.316 7.342m1.368 1.316a3 3 0 110-2.684m0 2.684l-6.632 3.316m6.632-6L8.684 10.658" />
                                )}
                            </svg>
                            {copied ? 'Copied Battle Link!' : 'Share this Battle'}
                        </button>
                    </div>

                    <div className="text-center space-y-4">
                        <h3 className="text-2xl md:text-3xl font-bold text-white">
                            {verdict.winner === 'tie' ? (
                                <span className="bg-gradient-to-r from-cyan-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                                    It's a Tie!
                                </span>
                            ) : (
                                <span className="bg-gradient-to-r from-yellow-400 to-orange-400 bg-clip-text text-transparent">
                                    Winner: {winner?.name}
                                </span>
                            )}
                        </h3>

                        <div className="max-w-3xl mx-auto">
                            <p className="text-base md:text-lg text-slate-300 leading-relaxed">
                                {verdict.summary}
                            </p>
                        </div>

                        {/* CTA Buttons */}
                        <div className="flex flex-col sm:flex-row gap-4 justify-center pt-6">
                            <Link
                                href={toolA.cta}
                                target="_blank"
                                className="px-8 py-3 rounded-xl bg-gradient-to-r from-cyan-600 to-cyan-500 hover:from-cyan-500 hover:to-cyan-400 text-white text-sm font-bold uppercase tracking-wide transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
                            >
                                Get {toolA.name}
                            </Link>
                            <Link
                                href={toolB.cta}
                                target="_blank"
                                className="px-8 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400 text-white text-sm font-bold uppercase tracking-wide transition-all shadow-lg hover:shadow-xl hover:-translate-y-0.5"
                            >
                                Get {toolB.name}
                            </Link>
                        </div>
                    </div>
                </div>
            </div>

            {/* Caption: provenance, deliberately quieter than the verdict */}
            <div className="text-center">
                <p className="text-xs text-slate-500">
                    {verifiedLabel ? `Verified ${verifiedLabel} · ` : ''}No hands-on testing was run for this page
                </p>
            </div>
        </div>
    );
}
