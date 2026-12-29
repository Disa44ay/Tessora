// D80: bar widths for the Money Snapshot card, as percentages. One currency at a time (D38): the larger of income and expense is 100.
export function barPercents({ income, expense }) {
  const top = Math.max(income, expense)
  if (top === 0) return { income: 0, expense: 0 }
  return { income: (income / top) * 100, expense: (expense / top) * 100 }
}
