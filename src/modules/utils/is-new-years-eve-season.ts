/** From 26 December until the end of New Year's Day, in the player's own time zone */
export default function isNewYearsEveSeason(now = new Date()) {
  const month = now.getMonth();
  const day = now.getDate();

  return (month === 11 && day >= 26) || (month === 0 && day === 1);
}
