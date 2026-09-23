/**
 * Gamer level is derived from reputation, never stored as the source of truth.
 * Curve: each level costs a bit more than the last, so level 27 (the mockup)
 * lands around 8-9k reputation - which matches "Reputation 8,420 / Level 27".
 *
 *   reputationForLevel(L) = 12 * (L - 1) ^ 2
 */
const K = 12;

export function reputationForLevel(level) {
  if (level <= 1) return 0;
  return K * Math.pow(level - 1, 2);
}

export function levelFromReputation(reputation = 0) {
  const rep = Math.max(0, Number(reputation) || 0);
  return Math.floor(Math.sqrt(rep / K)) + 1;
}

/**
 * Everything the UI needs to draw a level progress bar.
 */
export function levelProgress(reputation = 0) {
  const rep = Math.max(0, Number(reputation) || 0);
  const level = levelFromReputation(rep);
  const currentFloor = reputationForLevel(level);
  const nextFloor = reputationForLevel(level + 1);
  const span = nextFloor - currentFloor;
  const into = rep - currentFloor;
  return {
    level,
    reputation: rep,
    currentLevelAt: currentFloor,
    nextLevelAt: nextFloor,
    toNextLevel: Math.max(0, nextFloor - rep),
    percent: span > 0 ? Math.min(100, Math.round((into / span) * 100)) : 0,
  };
}

export default { reputationForLevel, levelFromReputation, levelProgress };
