import "server-only";
import { apiError, isApiError } from "./errors";

// Where the Next.js server reaches the NestJS API: http://api:3000 inside
// Docker, or the published port when Next.js runs directly on your computer.
const API_URL = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:3000";

const TIMEOUT_MS = 10_000;

type ApiRequest = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown };

// Calls the API and returns its JSON. Every failure rejects with an ApiError.
export async function apiFetch<T>(path: string, { method = "GET", body }: ApiRequest = {}): Promise<T> {
  let response: Response;
  let data: unknown;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    data = response.status === 204 ? undefined : await response.json();
  } catch (error) {
    console.error(`API request failed: ${method} ${path}`, error);
    throw apiError(503, "api_unavailable", "The server can't be reached. Try again.");
  }
  if (response.ok) return data as T;
  throw isApiError(data) ? data : apiError(response.status, "server_error", "Something went wrong. Try again.");
}

// An id as one safe part of an API path ("../" and "/" never get through).
export function pathId(id: string): string {
  if (typeof id !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw apiError(404, "not_found", "This item doesn't exist.");
  return id;
}
