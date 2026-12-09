#!/usr/bin/env node
// Fails the build when an internal link points at a route that does not exist.
//
// This is the guard for the /compare failure: the route was deleted, callers
// kept linking to it, and nothing noticed until a person clicked it. It runs
// before `next build`, so a broken internal link cannot be deployed.
//
// What it checks: every href="/..." (and router.push / redirect) in src,
// against the set of routes that src/app actually defines.
// What it does not check: links built at runtime from data (database slugs),
// external URLs, or whether a dynamic page returns 404 for a real slug.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const APP_DIR = 'src/app'
const SRC_DIR = 'src'

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) walk(full, out)
    else out.push(full)
  }
  return out
}

// Routes defined by the app directory: page.tsx, route.ts, and the special
// files that answer a path themselves.
const ROUTE_FILES = /(^|\/)(page|route)\.tsx?$/
const SPECIAL = new Set(['not-found', 'error', 'loading', 'template'])

function toPattern(file) {
  let rel = relative(APP_DIR, file).replace(/\\/g, '/')
  rel = rel.replace(/\/(page|route)\.tsx?$/, '')
  if (rel === 'page.tsx' || rel === 'route.tsx' || rel === 'page.ts' || rel === 'route.ts') return '/'
  if (rel === '' || rel === 'page' || rel === 'route') return '/'
  const segs = rel.split('/').filter((s) => !/^\(.*\)$/.test(s) && !SPECIAL.has(s))
  return '/' + segs.join('/')
}

const routes = walk(APP_DIR)
  .filter((f) => ROUTE_FILES.test(f))
  .map(toPattern)

function matchesRoute(href) {
  const target = href.split('?')[0].split('#')[0]
  if (target === '') return true
  const tSegs = target.split('/').filter(Boolean)
  for (const route of routes) {
    const rSegs = route.split('/').filter(Boolean)
    let i = 0
    let ok = true
    for (; i < rSegs.length; i++) {
      const r = rSegs[i]
      if (r.startsWith('[...') || r.startsWith('[[...')) {
        return ok
      }
      if (r.startsWith('[')) {
        if (tSegs[i] === undefined) { ok = false; break }
        continue
      }
      if (r !== tSegs[i]) { ok = false; break }
    }
    if (ok && i === tSegs.length) return true
  }
  return false
}

// Every internal href written in source. Template literals become patterns:
// `/tools/${tool.slug}` -> `/tools/*`, which matches a dynamic route.
const HREF_PATTERNS = [
  /href=["'](\/[^"'`]*)["']/g,
  /href=\{`(\/[^`]*)`\}/g,
  /router\.push\(["'](\/[^"']*)["']\)/g,
  /redirect\(["'](\/[^"']*)["']\)/g,
]

const problems = []
let checked = 0

for (const file of walk(SRC_DIR)) {
  if (!/\.(tsx?|jsx?)$/.test(file)) continue
  const src = readFileSync(file, 'utf8')
  for (const pattern of HREF_PATTERNS) {
    for (const m of src.matchAll(pattern)) {
      let href = m[1]
      if (!href.startsWith('/')) continue
      if (href.startsWith('//')) continue
      // A template literal's interpolation can only be a dynamic segment.
      href = href.replace(/\$\{[^}]*\}/g, 'x')
      const line = src.slice(0, m.index).split('\n').length
      checked++
      if (!matchesRoute(href)) {
        problems.push(`${file}:${line}  ${href}`)
      }
    }
  }
}

if (problems.length) {
  console.error(`\n${problems.length} internal link(s) point at routes that do not exist:\n`)
  for (const p of problems) console.error('  ' + p)
  console.error(`\nRoutes defined: ${routes.length}. Fix the link or add the route.\n`)
  process.exit(1)
}

console.log(`route check: ${checked} internal links, ${routes.length} routes, no dead links`)
