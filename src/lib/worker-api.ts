// Helper to call CF Worker API from Next.js server components / API routes

const WORKER_API_URL = process.env.WORKER_API_URL || "https://email-worker.YOUR_SUBDOMAIN.workers.dev";
const API_KEY = process.env.API_KEY || "";

interface FetchOptions {
  method?: string;
  params?: Record<string, string>;
}

export async function workerFetch<T>(
  path: string,
  options: FetchOptions = {}
): Promise<T> {
  const url = new URL(path, WORKER_API_URL);
  if (options.params) {
    for (const [key, value] of Object.entries(options.params)) {
      url.searchParams.set(key, value);
    }
  }

  const res = await fetch(url.toString(), {
    method: options.method || "GET",
    headers: {
      "x-api-key": API_KEY,
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Worker API error: ${res.status} ${res.statusText}`);
  }

  return res.json() as Promise<T>;
}
