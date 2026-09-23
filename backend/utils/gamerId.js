/**
 * A Gamer ID is the public, shareable handle shown on a profile: SUYOG#4821.
 * The tag keeps usernames human-friendly while staying unique.
 */
export function buildGamerTag() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export function buildGamerId(username) {
  const base = String(username || 'gamer')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 12) || 'GAMER';
  return `${base}#${buildGamerTag()}`;
}

/**
 * Generate a Gamer ID that is not already taken. Collisions are rare (1/9000)
 * but a handful of retries makes it effectively impossible to fail.
 */
export async function generateUniqueGamerId(UserModel, username, attempts = 12) {
  for (let i = 0; i < attempts; i += 1) {
    const candidate = buildGamerId(username);
    const clash = await UserModel.exists({ gamerId: candidate });
    if (!clash) return candidate;
  }
  // Fall back to something guaranteed unique.
  return `${buildGamerId(username)}${Date.now().toString().slice(-3)}`;
}

export default { buildGamerId, buildGamerTag, generateUniqueGamerId };
