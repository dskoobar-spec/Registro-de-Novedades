const ACCESS_NAMESPACE = 'iss_marine_op_v1';

export function normalizeOperatorUsername(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 64);
}

export function isValidOperatorUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,64}$/.test(username);
}

export async function computeOperatorAccessKey(
  username: string,
  passcode: string
): Promise<string> {
  const normalizedUser = normalizeOperatorUsername(username);
  const cleanCode = (passcode || '').trim();
  const payload = `${ACCESS_NAMESPACE}:${normalizedUser}:${cleanCode}`;
  const bytes = new TextEncoder().encode(payload);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
