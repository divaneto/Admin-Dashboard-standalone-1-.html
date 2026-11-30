// Mocks for the Next.js server-only modules that lib/auth.ts and
// lib/actions.ts depend on (cookies, redirect, revalidatePath). These let
// the integration suite exercise the REAL business logic in lib/*.ts
// against a REAL (local, disposable) Postgres database, without needing a
// running Next.js server or request context.
import { vi } from "vitest";

export interface CookieRecord {
  value: string;
}

// A simple in-memory stand-in for the request-scoped cookie jar that
// next/headers' cookies() normally reads/writes. Tests reset this between
// cases (see resetCookieJar) to simulate separate browser sessions.
export const cookieJar = new Map<string, CookieRecord>();

export function resetCookieJar(): void {
  cookieJar.clear();
}

// next/navigation's real redirect() throws a special NEXT_REDIRECT error
// that the framework's rendering layer catches. Outside of that context it
// would just be an uncaught throw — which is exactly what we want in tests:
// every action that redirects is expected to throw this, and tests assert
// on `.url`.
export class RedirectSignal extends Error {
  constructor(public url: string) {
    super(`NEXT_REDIRECT:${url}`);
  }
}

export class NotFoundSignal extends Error {
  constructor() {
    super("NEXT_NOT_FOUND");
  }
}

export const revalidatePathCalls: string[] = [];

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get(name: string) {
      const rec = cookieJar.get(name);
      return rec ? { name, value: rec.value } : undefined;
    },
    set(name: string, value: string, _opts?: unknown) {
      cookieJar.set(name, { value });
    },
    delete(name: string) {
      cookieJar.delete(name);
    },
  }),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
  notFound: () => {
    throw new NotFoundSignal();
  },
}));

vi.mock("next/cache", () => ({
  revalidatePath: (path: string) => {
    revalidatePathCalls.push(path);
  },
}));
