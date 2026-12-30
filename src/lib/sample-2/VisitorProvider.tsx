/**
 * Sample 2 — visitor identity context for the chat demo.
 *
 * The visitor is this browser's "customer-side" identity. Captured once
 * by the welcome modal, then persisted in localStorage so returning
 * visitors skip the modal. Also mirrored into the contacts map so the
 * owner demo surfaces can list who has chatted.
 */
'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  generateId,
  loadVisitor,
  saveVisitor,
  subscribeChatChanges,
  type Sample2Visitor,
} from './chatStorage';

interface VisitorContextValue {
  visitor: Sample2Visitor | null;
  hydrated: boolean;
  register: (input: {
    name: string;
    country: string;
    contact: string;
  }) => Sample2Visitor;
}

const VisitorContext = createContext<VisitorContextValue | null>(null);

export function Sample2VisitorProvider({ children }: { children: ReactNode }) {
  const [visitor, setVisitor] = useState<Sample2Visitor | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setVisitor(loadVisitor());
    setHydrated(true);
    const unsub = subscribeChatChanges(() => {
      setVisitor(loadVisitor());
    });
    return unsub;
  }, []);

  const register = useCallback<VisitorContextValue['register']>(
    ({ name, country, contact }) => {
      const now = Date.now();
      const v: Sample2Visitor = {
        id: generateId('v'),
        name: name.trim(),
        country: country.trim(),
        contact: contact.trim(),
        firstSeenAt: now,
        lastSeenAt: now,
      };
      saveVisitor(v);
      setVisitor(v);
      return v;
    },
    [],
  );

  const value = useMemo<VisitorContextValue>(
    () => ({ visitor, hydrated, register }),
    [visitor, hydrated, register],
  );

  return (
    <VisitorContext.Provider value={value}>{children}</VisitorContext.Provider>
  );
}

export function useSample2Visitor(): VisitorContextValue {
  const ctx = useContext(VisitorContext);
  if (!ctx) {
    throw new Error(
      'useSample2Visitor must be used inside Sample2VisitorProvider',
    );
  }
  return ctx;
}
