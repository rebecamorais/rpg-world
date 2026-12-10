/**
 * The Battle lab (/dev/battle) is a design exploration with simulated data. It exists in
 * development, and in a production build only when BATTLE_LAB=1 is set on purpose (the local
 * measurements do that). Vercel never sets it, so the deployed site answers 404.
 */
export function isBattleLabEnabled(env: Record<string, string | undefined> = process.env) {
  return env.NODE_ENV !== 'production' || env.BATTLE_LAB === '1';
}
