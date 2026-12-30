/**
 * Sample 2 — owner-side auth state (dev-only mock).
 *
 * sample-2 is a dev-only route group with no real auth backend. This
 * module simulates sign-in with a localStorage flag so the demo
 * header can toggle between Sign In and Burger, and so owner surfaces
 * can gate behind "signed in". Real production auth lives elsewhere.
 */
'use client';

const STORAGE_KEY = 'nex.sample2.ownerAuth.v1';

export type OwnerAuthState =
  | { signedIn: false }
  | { signedIn: true; email: string; signedInAt: number };

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore listener errors */
    }
  });
}

export function loadOwnerAuth(): OwnerAuthState {
  if (typeof window === 'undefined') return { signedIn: false };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { signedIn: false };
    const parsed = JSON.parse(raw) as OwnerAuthState;
    if (
      parsed &&
      parsed.signedIn === true &&
      typeof parsed.email === 'string' &&
      typeof parsed.signedInAt === 'number'
    ) {
      return parsed;
    }
    return { signedIn: false };
  } catch {
    return { signedIn: false };
  }
}

export function signInOwner(email: string): OwnerAuthState {
  const next: OwnerAuthState = {
    signedIn: true,
    email,
    signedInAt: Date.now(),
  };
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage full or disabled — still return state */
    }
  }
  emit();
  return next;
}

export function signOutOwner(): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
  emit();
}

export function subscribeOwnerAuth(fn: () => void): () => void {
  listeners.add(fn);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) fn();
  };
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    listeners.delete(fn);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}
