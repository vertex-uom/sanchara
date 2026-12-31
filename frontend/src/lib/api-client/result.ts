import { toApiError, type ApiError } from "./errors";

// What a Server Function returns. Errors are returned, not thrown, because
// Next.js hides the details of thrown errors in production.
export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };

// Server side: runs the work and wraps its outcome.
export async function toResult<T>(work: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (error) {
    return { ok: false, error: toApiError(error) };
  }
}

// Browser side: the data, or rejects with the ApiError.
export async function fromResult<T>(result: Promise<ActionResult<T>>): Promise<T> {
  const outcome = await result;
  if (outcome.ok) return outcome.data;
  throw outcome.error;
}
