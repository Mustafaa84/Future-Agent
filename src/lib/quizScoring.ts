// Scoring for the /quiz tool finder.
//
// Every rule here reads tool attributes (category, tags, pricing model, price,
// free trial) rather than a hardcoded list of slugs, so a tool published in the
// admin enters the quiz with no code change.
//
// The point weights are unchanged from the original hand-written table:
// goal up to 50, budget up to 25, experience up to 15, priority up to 10.
// The score orders the results; it is never shown as a percentage.

export type QuizTool = {
  id: string
  slug: string
  name: string
  logo?: string | null
  tagline?: string | null
  category: string | null
  tags?: string[]
  pricing_model?: string | null
  starting_price?: string | number | null
  free_trial?: boolean | null
  website_url?: string | null
  affiliate_slug?: string | null
}

export type Answers = {
  goal: string
  budget: string
  experience: string
  priority: string
}

export type Recommendation = {
  tool: QuizTool
  score: number
  reasons: string[]
}

// Rank labels by position in the scored order. No measured percentage is shown,
// because the score is a points table, not a probability.
export const FIT_LABELS = ['Best fit', 'Strong fit', 'Good fit'] as const

export const fitLabel = (index: number) => FIT_LABELS[index] ?? 'Also a fit'

export type QuizComparison = {
  postSlug: string
  title: string
  toolSlug: string
  otherSlug: string
  otherName: string
}

export const GOAL_LABELS: Record<string, string> = {
  research: 'Research & Analysis',
  content: 'Writing & Content',
  coding: 'Software Development',
  automation: 'Workflow Automation',
  marketing: 'Marketing & Growth',
  productivity: 'General Productivity',
}

// Goals the directory can answer with a purpose-built category. The other three
// resolve to the nearest category we do review, and the reason text says so.
const DIRECT_GOALS = ['research', 'automation', 'coding']

// Points by goal -> category. Weights as before.
const GOAL_CATEGORY_POINTS: Record<string, Record<string, number>> = {
  research: { 'research agents': 50, 'automation agents': 10, 'code agents': 5 },
  content: { 'research agents': 50, 'automation agents': 10, 'code agents': 5 },
  coding: { 'code agents': 50, 'research agents': 20, 'automation agents': 5 },
  automation: { 'automation agents': 50, 'research agents': 10, 'code agents': 10 },
  marketing: { 'research agents': 40, 'automation agents': 30, 'code agents': 10 },
  productivity: { 'automation agents': 50, 'research agents': 30, 'code agents': 10 },
}

// Fallback so a category we have never seen still scores on the goal question.
const GOAL_CATEGORY_KEYWORDS: Record<string, string[]> = {
  research: ['research', 'search', 'knowledge', 'answer'],
  content: ['writing', 'content', 'copy', 'text'],
  coding: ['code', 'coding', 'developer', 'engineering'],
  automation: ['automation', 'workflow', 'integration'],
  marketing: ['marketing', 'growth', 'ads', 'social'],
  productivity: ['productivity', 'assistant', 'workspace'],
}

const categoryKey = (tool: QuizTool) => String(tool.category || '').toLowerCase().trim()
const tags = (tool: QuizTool) => (tool.tags || []).map((t) => String(t).toLowerCase())
const hasTag = (tool: QuizTool, needles: string[]) =>
  tags(tool).some((tag) => needles.some((needle) => tag.includes(needle)))
const pricingText = (tool: QuizTool) => String(tool.pricing_model || '').toLowerCase()

const priceNumber = (tool: QuizTool) => {
  const match = String(tool.starting_price ?? '').match(/\d+(?:\.\d+)?/)
  return match ? parseFloat(match[0]) : 0
}

const startsFree = (tool: QuizTool) => {
  const raw = String(tool.starting_price ?? '').toLowerCase()
  return raw.includes('free') || priceNumber(tool) === 0
}

const hasFreeTier = (tool: QuizTool) =>
  Boolean(tool.free_trial) || startsFree(tool) || pricingText(tool).includes('free')

const isTechnical = (tool: QuizTool) =>
  categoryKey(tool) === 'code agents' ||
  hasTag(tool, ['self-hosted', 'open-source', 'developer-tools', 'api'])

const isBeginnerFriendly = (tool: QuizTool) =>
  !isTechnical(tool) &&
  (categoryKey(tool) === 'research agents' || hasTag(tool, ['no-code', 'no code']) || pricingText(tool).includes('freemium'))

const technicalReason = (tool: QuizTool) => {
  if (hasTag(tool, ['self-hosted'])) return 'self-hosted'
  if (hasTag(tool, ['open-source'])) return 'open source'
  if (categoryKey(tool) === 'code agents') return 'developer tool'
  return 'technical setup'
}

const priceLabel = (tool: QuizTool) => {
  const raw = tool.starting_price
  if (raw === null || raw === undefined || raw === '') return null
  return String(raw)
}

const categoryLabel = (tool: QuizTool) => String(tool.category || 'our directory')

function goalPoints(tool: QuizTool, goal: string) {
  const table = GOAL_CATEGORY_POINTS[goal] || {}
  const direct = table[categoryKey(tool)]
  if (typeof direct === 'number') return direct
  // A category named after the goal (for example a future "Writing Agents")
  // scores as a top match even though the table above predates it.
  const keywords = GOAL_CATEGORY_KEYWORDS[goal] || []
  const cat = categoryKey(tool)
  if (cat && keywords.some((keyword) => cat.includes(keyword))) return 50
  return 0
}

function priorityPoints(tool: QuizTool, priority: string) {
  switch (priority) {
    case 'ease':
      return isTechnical(tool) ? 0 : hasFreeTier(tool) ? 10 : 6
    case 'power':
      return isTechnical(tool) ? 10 : categoryKey(tool) === 'research agents' ? 8 : 6
    case 'free':
      return hasFreeTier(tool) ? (startsFree(tool) ? 10 : 7) : 0
    case 'integrations':
      if (hasTag(tool, ['integration'])) return 10
      if (categoryKey(tool) === 'automation agents') return 9
      if (categoryKey(tool) === 'research agents') return 5
      return 0
    default:
      return 0
  }
}

type Reason = { points: number; text: string }

function goalReason(tool: QuizTool, goal: string, points: number): Reason | null {
  if (points <= 0) return null
  const label = GOAL_LABELS[goal] || goal
  if (DIRECT_GOALS.includes(goal) && points >= 40) {
    return { points, text: `Matches your goal: ${label}` }
  }
  if (points >= 40) {
    return { points, text: `Closest fit for ${label} in our directory (${categoryLabel(tool)})` }
  }
  return { points, text: `Partly fits ${label}` }
}

function budgetReason(tool: QuizTool, budget: string, points: number): Reason | null {
  if (points <= 0) return null
  const price = priceLabel(tool)
  if (budget === 'free') {
    return hasFreeTier(tool) ? { points, text: 'Has a free tier to start' } : null
  }
  if (budget === 'low') {
    if (startsFree(tool) && hasFreeTier(tool)) return { points, text: 'Free tier, paid plans above it' }
    return price && priceNumber(tool) <= 30 ? { points, text: `Starts at ${price}, under $30/mo` } : null
  }
  if (budget === 'medium') {
    if (startsFree(tool)) return { points, text: 'Free tier, paid plans above it' }
    return price ? { points, text: `Starts at ${price}` } : null
  }
  if (budget === 'high') {
    if (startsFree(tool)) return { points, text: 'Free tier, paid plans above it' }
    return price ? { points, text: `Starts at ${price}` } : null
  }
  return null
}

function experienceReason(tool: QuizTool, experience: string, points: number): Reason | null {
  if (points <= 0) return null
  if (experience === 'beginner') {
    if (hasFreeTier(tool)) return { points, text: 'Beginner-friendly, with a free tier to try' }
    return { points, text: 'Easier starting point for beginners' }
  }
  if (experience === 'advanced') {
    if (isTechnical(tool)) return { points, text: `Built for technical users (${technicalReason(tool)})` }
    return { points, text: 'Comfortable step up for advanced users' }
  }
  return null
}

function priorityReason(tool: QuizTool, priority: string, points: number): Reason | null {
  if (points <= 0) return null
  switch (priority) {
    case 'ease':
      return { points, text: 'Strong on ease of use' }
    case 'power':
      return isTechnical(tool)
        ? { points, text: `Strong on power and flexibility (${technicalReason(tool)})` }
        : { points, text: 'Strong on power and flexibility' }
    case 'free':
      return startsFree(tool) ? { points, text: 'Starts free' } : { points, text: 'Free tier available' }
    case 'integrations':
      return hasTag(tool, ['integration'])
        ? { points, text: 'Connects to your existing apps' }
        : { points, text: 'Automation platform with app integrations' }
    default:
      return null
  }
}

export function scoreTools(tools: QuizTool[], answers: Answers): Recommendation[] {
  return tools
    .map((tool) => {
      let score = 0
      const reasons: Reason[] = []

      const goal = goalPoints(tool, answers.goal)
      score += goal
      const goalText = goalReason(tool, answers.goal, goal)
      if (goalText) reasons.push(goalText)

      let budgetPoints = 0
      if (answers.budget === 'free') {
        budgetPoints = hasFreeTier(tool) ? 25 : -15
      } else if (answers.budget === 'low') {
        const price = priceNumber(tool)
        if (hasFreeTier(tool) || price <= 30) budgetPoints = 25
        else if (price <= 60) budgetPoints = 10
      } else if (answers.budget === 'medium') {
        budgetPoints = 20
      } else if (answers.budget === 'high') {
        budgetPoints = 15
        if (categoryKey(tool).includes('automation') || categoryKey(tool).includes('code')) budgetPoints += 10
      }
      score += budgetPoints
      const budgetText = budgetReason(tool, answers.budget, budgetPoints)
      if (budgetText) reasons.push(budgetText)

      let experiencePoints = 0
      if (answers.experience === 'beginner') {
        if (isBeginnerFriendly(tool)) experiencePoints = 15
        else if (isTechnical(tool)) experiencePoints = -5
      } else if (answers.experience === 'intermediate') {
        experiencePoints = 10
      } else if (answers.experience === 'advanced') {
        experiencePoints = isTechnical(tool) ? 15 : 5
      }
      score += experiencePoints
      const experienceText = experienceReason(tool, answers.experience, experiencePoints)
      if (experienceText) reasons.push(experienceText)

      const priority = priorityPoints(tool, answers.priority)
      score += priority
      const priorityText = priorityReason(tool, answers.priority, priority)
      if (priorityText) reasons.push(priorityText)

      return {
        tool,
        score,
        reasons: reasons
          .sort((a, b) => b.points - a.points)
          .map((reason) => reason.text)
          .slice(0, 3),
      }
    })
    .filter((rec) => rec.score > 0)
    // Equal scores are listed alphabetically, so the order is reproducible and a
    // newly published tool with the same fit is not pushed out by insertion order.
    .sort((a, b) => b.score - a.score || a.tool.name.localeCompare(b.tool.name))
    .slice(0, 3)
}
