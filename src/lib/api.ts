/** A message from the backend. `field` is the box it belongs under. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly field: string | null = null) {
    super(message);
  }
}

const OFFLINE = "Can't reach the backend. Check that it's running, then try again.";

/** Asks the backend. The login travels in a cookie that this page can't read. */
export async function api<T = void>(path: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers: body === undefined ? headers : { "Content-Type": "application/json", ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(OFFLINE, 0);
  }
  if (response.ok) return (response.status === 204 ? undefined : await response.json().catch(() => undefined)) as T;
  // The backend always answers with a message. Anything else means it isn't running.
  const problem = await response.json().catch(() => null);
  throw new ApiError(problem?.message ?? OFFLINE, problem?.message ? response.status : 0, problem?.field ?? null);
}

export const messageOf = (error: unknown) => (error instanceof Error ? error.message : "Something went wrong.");
