/** GETs a JSON resource; a non-2xx answer is an error, not an empty result. */
export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Request to ${url} failed: ${res.status}`);
  return (await res.json()) as T;
}
