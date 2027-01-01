// NFR-08: month arithmetic the first screen needs, without the Pulse Check module.
// Pulse Check → Last month: the month before the one picked in the header, compared with it.
// Anything but a month (YYYY-MM) gives ''.
export function previousMonth(month: string) {
  if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month)) return ''
  const [year, number] = month.split('-').map(Number)
  return number === 1 ? `${year - 1}-12` : `${year}-${String(number - 1).padStart(2, '0')}`
}
