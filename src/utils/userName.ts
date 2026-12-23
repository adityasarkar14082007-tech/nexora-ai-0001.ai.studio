/**
 * Resolves a clean, readable display name for the signed-in user:
 * 1. Custom username saved in the app database
 * 2. Name returned by their Google account
 * 3. Clean formatted name derived from their email prefix
 */
export function resolveDisplayName(
  savedName?: string | null,
  googleName?: string | null,
  email?: string | null,
): string {
  const custom = savedName?.trim();
  if (custom) return custom;

  const fromGoogle = googleName?.trim();
  if (fromGoogle) return fromGoogle;

  if (!email) return '';
  const local = email.split('@')[0] ?? '';
  if (!local) return '';

  const words = local
    .split(/[._\-+]+/)
    .map((part) => part.replace(/\d+$/g, '').trim())
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1));

  if (words.length > 0) {
    return words.join(' ').slice(0, 48);
  }
  return local.charAt(0).toUpperCase() + local.slice(1, 48);
}
