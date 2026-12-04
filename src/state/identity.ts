import { load, save } from './storage';

const KEY = 'chessforge.guestId.v1';

function newId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return 'cf_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/** A random guest id kept in this browser: the RevenueCat app user id and the online player id. */
export function guestId(): string {
  let id = load<string>(KEY, '');
  if (!/^cf_[0-9a-f]{24}$/.test(id)) {
    id = newId();
    save(KEY, id);
  }
  return id;
}
