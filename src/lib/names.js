// D67 (user, 2026-12-13): two names are the same when they differ only in capitals or in spaces at the ends.
// Also the same (user, 2026-12-24): ß or ẞ and ss, and the Greek final sigma ς and σ. Nothing else is folded.
export const nameKey = (name) => name.trim().toLowerCase().replaceAll('ß', 'ss').replaceAll('ς', 'σ')
