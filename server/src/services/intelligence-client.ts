import { INTELLIGENCE_SERVICE_URL } from '@/config';
import { HttpError } from '@/lib/http-error';

/** POSTs JSON to the Python intelligence service and returns the raw response. */
export async function callIntelligence(
  path: string,
  body: unknown,
  signal?: AbortSignal,
): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${INTELLIGENCE_SERVICE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ?? AbortSignal.timeout(60_000),
    });
  } catch (err) {
    if (signal?.aborted) throw err;
    console.error(`Intelligence service unreachable (${path}):`, err);
    throw new HttpError(503, 'The AI service is unavailable. Please try again later.');
  }
  if (!res.ok) {
    console.error(`Intelligence service ${path} returned ${res.status}: ${await res.text()}`);
    throw new HttpError(
      res.status === 503 ? 503 : 502,
      'The AI service could not process the request.',
    );
  }
  return res;
}

export async function intelligenceJson<T>(path: string, body: unknown): Promise<T> {
  return (await callIntelligence(path, body)).json() as Promise<T>;
}
