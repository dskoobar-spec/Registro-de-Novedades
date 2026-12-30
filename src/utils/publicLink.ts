export const PUBLIC_VIEW_PARAM = 'vista';
export const PUBLIC_VIEW_VALUE = 'publica';

const PUBLIC_QUERY_VALUES = new Set(['publica', 'public', 'lectura', 'solo-lectura']);
const PUBLIC_HASH_VALUES = new Set(['vista-publica', 'publica', 'public', 'solo-lectura']);

/**
 * Returns true when the current browser location requests the direct,
 * login-free public read-only view (e.g. ?vista=publica).
 */
export function isPublicViewLocation(search: string, hash = ''): boolean {
  try {
    const params = new URLSearchParams(search || '');
    const vista = (params.get(PUBLIC_VIEW_PARAM) || '').trim().toLowerCase();
    if (PUBLIC_QUERY_VALUES.has(vista)) return true;

    const pub = (params.get('public') || '').trim().toLowerCase();
    if (pub === '1' || pub === 'true' || pub === 'yes') return true;
  } catch {
    // Fallback to hash inspection below
  }

  const normalizedHash = (hash || '').replace(/^#\/?/, '').trim().toLowerCase();
  return PUBLIC_HASH_VALUES.has(normalizedHash);
}

/**
 * Builds the shareable direct public view URL from the current app URL,
 * preserving origin and pathname while setting ?vista=publica.
 */
export function buildPublicViewUrl(currentHref: string): string {
  try {
    const url = new URL(currentHref);
    url.search = '';
    url.hash = '';
    url.searchParams.set(PUBLIC_VIEW_PARAM, PUBLIC_VIEW_VALUE);
    return url.toString();
  } catch {
    return `?${PUBLIC_VIEW_PARAM}=${PUBLIC_VIEW_VALUE}`;
  }
}
