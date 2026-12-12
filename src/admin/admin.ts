/**
 * Admin unlock. Only the SHA-256 of the password is shipped, never the password itself.
 * This is a convenience gate for a local, single-player feature, not real security: anything
 * that runs in the browser can be changed by whoever controls that browser.
 */
const ADMIN_HASH = '3795f3e942f834093d3538cbf99f06a1cd8b20c28cc7374f60c23c7fda1c6b1c';

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function checkAdminPassword(password: string): Promise<boolean> {
  return (await sha256Hex(password)) === ADMIN_HASH;
}
