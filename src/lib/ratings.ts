// One place decides when a star average is real enough to show.
//
// The site also keeps a hand-set rating and review_count on ai_tools, and those
// numbers were never tied to an actual review. Everything here is computed from
// approved tool_comments rows instead, and nothing is shown until there are
// enough of them to mean something.

export const MIN_RATINGS_FOR_AVERAGE = 3

export interface RatingSummary {
  average: number
  count: number
}

export function summarizeRatings(
  ratings: (number | null | undefined)[]
): RatingSummary | null {
  const valid = ratings.filter(
    (rating): rating is number =>
      typeof rating === 'number' && Number.isFinite(rating) && rating >= 1 && rating <= 5
  )

  if (valid.length < MIN_RATINGS_FOR_AVERAGE) return null

  const total = valid.reduce((sum, rating) => sum + rating, 0)
  return {
    average: Math.round((total / valid.length) * 10) / 10,
    count: valid.length,
  }
}

export function formatAverage(average: number): string {
  return average.toFixed(1)
}
