import { readFileSync } from 'node:fs'
import { costFor, N8N_CLOUD, type Plan } from '../src/app/tools/automation-cost-calculator/rates.ts'

const month = JSON.parse(readFileSync(new URL('../data/price-index/2026-12.json', import.meta.url), 'utf8'))
function plansFromIndex(vendor: string): Plan[] {
  return month.rows
    .filter((r: any) => r.vendor === vendor && r.unit !== 'seats' && r.unit !== 'bots')
    .flatMap((r: any) => { const row: Plan = {
      vendor: r.vendor,
      plan: r.plan,
      currency: 'USD',
      monthly: r.headlinePrice,
      billing: r.billingPeriod === 'monthly' ? 'monthly' : 'annual',
      allowance: r.unitSize,
      unit: r.unit === 'tasks' ? 'tasks' : 'credits',
      sourceUrl: r.sourceUrl,
      readOn: r.readOn,
    }
      return r.headlinePrice === 0 ? [{ ...row, billing: 'annual' as const }, { ...row, billing: 'monthly' as const }] : [row]
    })
}
const make = plansFromIndex('Make')
const zapier = plansFromIndex('Zapier')

function run(label: string, runs: number, steps: number, billing: 'annual' | 'monthly') {
  const r = [
    costFor(make, runs * steps, billing, []),
    costFor(zapier, runs * steps, billing, []),
    costFor(N8N_CLOUD, runs, billing, []),
  ]
  console.log(label, JSON.stringify(r.map((x) => ({ v: x.vendor, u: x.units, plan: x.plan, price: x.price, cur: x.currency, covers: x.covers }))))
  return r
}

const a = run('A 1000x3 annual', 1000, 3, 'annual')
const b = run('B 200x2 annual', 200, 2, 'annual')
const c = run('C 5000x5 annual', 5000, 5, 'annual')
const d = run('D 1000x3 monthly', 1000, 3, 'monthly')

const fails: string[] = []
const eq = (got: any, want: any, label: string) => { if (got !== want) fails.push(`${label}: got ${got} want ${want}`) }
eq(a[0].plan, 'Core', 'A make plan'); eq(a[0].price, 12, 'A make price')
eq(a[1].plan, 'Professional, 10,000 tasks', 'A zapier plan'); eq(a[1].price, 129, 'A zapier price')
eq(a[2].plan, 'Starter', 'A n8n plan'); eq(a[2].price, 20, 'A n8n price'); eq(a[2].currency, 'EUR', 'A n8n currency')
eq(b[0].plan, 'Free', 'B make plan'); eq(b[0].price, 0, 'B make price')
eq(b[1].plan, 'Professional, 750 tasks', 'B zapier plan'); eq(b[1].price, 19.99, 'B zapier price')
eq(b[2].plan, 'Starter', 'B n8n plan')
eq(c[0].covers, false, 'C make over plan'); eq(c[0].price, null, 'C make no price')
eq(c[1].plan, 'Professional, 50,000 tasks', 'C zapier plan'); eq(c[1].price, 289, 'C zapier price')
eq(c[2].plan, 'Pro', 'C n8n plan'); eq(c[2].price, 50, 'C n8n price')
eq(d[0].plan, 'Core', 'D make plan'); eq(d[0].price, 16, 'D make monthly price')
eq(d[1].price, 193.5, 'D zapier monthly price')
eq(d[2].price, null, 'D n8n monthly no rate'); eq(d[2].covers, false, 'D n8n monthly covers'); eq(d[2].currency, 'EUR', 'D n8n currency')

console.log(fails.length ? 'FAILURES:\n' + fails.join('\n') : 'ALL CHECKS PASS')
