// Carries the address of a just-created account from the signup form to the
// "enter your code" page. Kept in the tab's own storage rather than the URL,
// so the address does not end up in browser history or server logs.
const KEY = "iwan.verifyEmail";

export function rememberEmailToVerify(email: string): void {
  try {
    sessionStorage.setItem(KEY, email);
  } catch {
    // Storage can be blocked; the page then simply asks for the address.
  }
}

export function emailToVerify(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}
