// D67 (user, 2026-12-13): two names are the same when they differ only in capitals or in spaces at the ends.
export const nameKey = (name) => name.trim().toLowerCase()
