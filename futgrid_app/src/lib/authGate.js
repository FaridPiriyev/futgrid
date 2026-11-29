// Online play (friend rooms, random opponents) needs an account. Guests are sent to the
// sign-up page and brought back to the game they wanted once they are signed in.
const KEY = "fg:after-login";

export const ACCOUNT_FOR_ONLINE = "/hesab?qeydiyyat=1&sebeb=onlayn";

export function sendToAccount(navigate, returnTo) {
  try {
    sessionStorage.setItem(KEY, returnTo);
  } catch {
    // private mode: they just won't be brought back automatically
  }
  navigate(ACCOUNT_FOR_ONLINE, { replace: true });
}

/** The page to go back to after signing in (only same-site paths), read once. */
export function takeReturnPath() {
  try {
    const path = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    return path && path.startsWith("/") && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}
