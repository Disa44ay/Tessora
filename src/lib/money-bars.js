// D80: bar widths for the Money Snapshot card, as percentages. One currency at a time (D38): the larger of income and expense is 100.
export function barPercents({ income, expense }) {
  const top = Math.max(income, expense)
  if (top === 0) return { income: 0, expense: 0 }
  return { income: (income / top) * 100, expense: (expense / top) * 100 }
}

// Category Baseline (user, 2026-12-30): one currency's spending, largest first as categoryTotals gives it, each bar against the largest.
// With no spending it shows these three at zero.
const EMPTY_BASELINE = ['food', 'transport', 'bill']
export function baselineRows(categories, currency) {
  const spent = categories.filter((c) => c.currency === currency)
  if (spent.length === 0) return EMPTY_BASELINE.map((category) => ({ category, expense: 0, percent: 0 }))
  return spent.map(({ category, expense }) => ({ category, expense, percent: (expense / spent[0].expense) * 100 }))
}
