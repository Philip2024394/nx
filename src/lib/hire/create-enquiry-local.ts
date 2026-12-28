/**
 * NEX Creator Hire — local-dev JSON fallback for create + read.
 *
 * Activation: `process.env.NEX_HIRE_LOCAL_FALLBACK === '1'`.
 *
 * Why this exists: the canonical Supabase project is not bound by this
 * workstream and we are explicitly forbidden from applying production
 * migrations. Launch-day Hire still needs to be end-to-end testable,
 * so we provide a parallel JSON store that mirrors the RPC's INSERT
 * and the admin SELECT used by `/my-hires/[id]`. In production the
 * flag is absent, this module is never consulted, and every hire call
 * falls through to the Supabase RPC path — so prod continues to fail
 * CLOSED until the owner applies 0015–0033.
 *
 * Serialisation: a mutex over the write path keeps concurrent POSTs
 * deterministic without needing a DB. Reads are lock-free.
 */
import "server-only";
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import type {
  CreateHireEnquiryInput,
  CreateHireEnquiryResult,
} from "./types";
import type { HireEnquiryScope } from "./rpc";

const DATA_FILE = path.join(process.cwd(), "data", "hire-enquiries.json");

export function hireLocalFallbackEnabled(): boolean {
  return process.env.NEX_HIRE_LOCAL_FALLBACK === "1";
}

export interface HireEnquiryRow {
  id: string;
  status: "open" | "agreed_in_chat" | "customer_withdrawn" | "creator_declined" | "abandoned";
  createdAt: string;
  updatedAt: string;
  customerUserId: string;
  creatorUserId: string;
  productId: string;
  variantId: string | null;
  clientRequestId: string;
  conversationId: string;
  openerMessageId: string;
  openerMessageBody: string;
  // Customer-agreed scope (0028 columns)
  customerScopeDescription: string;
  customerDeliverables: unknown | null;
  customerPriceMinor: number;
  customerCurrency: string;
  customerDeadlineAtISO: string;
  customerMilestones: unknown | null;
  // Snapshot of the advertised service at enquiry time
  serviceTitleSnapshot: string | null;
  serviceDescriptionSnapshot: string | null;
  variantLabelSnapshot: string | null;
  variantDescriptionSnapshot: string | null;
  indicativePriceMinorSnapshot: number | null;
  indicativePriceCurrencySnapshot: string | null;
  indicativeTurnaroundSnapshot: string | null;
  productKindSnapshot: string | null;
}

interface HireLocalStore {
  enquiries: Record<string, HireEnquiryRow>;
  // Idempotency: lookup by (customerUserId, clientRequestId). On repeat,
  // return the existing row and isNew=false — matches the RPC's fast path.
  byClientRequest: Record<string, string>;
  displayNames: Record<string, string>;
}

let mem: HireLocalStore | null = null;
let loadPromise: Promise<HireLocalStore> | null = null;
let persistChain: Promise<void> = Promise.resolve();
let writeLock: Promise<void> = Promise.resolve();

function emptyStore(): HireLocalStore {
  return { enquiries: {}, byClientRequest: {}, displayNames: {} };
}

async function load(): Promise<HireLocalStore> {
  if (mem) return mem;
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const raw = await fs.readFile(DATA_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<HireLocalStore>;
      mem = {
        enquiries: parsed.enquiries ?? {},
        byClientRequest: parsed.byClientRequest ?? {},
        displayNames: parsed.displayNames ?? {},
      };
    } catch {
      mem = emptyStore();
    }
    return mem;
  })();
  return loadPromise;
}

async function persist(): Promise<void> {
  if (!mem) return;
  persistChain = persistChain.then(async () => {
    try {
      await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
      const tmp = `${DATA_FILE}.tmp-${process.pid}`;
      await fs.writeFile(tmp, JSON.stringify(mem, null, 2), "utf8");
      await fs.rename(tmp, DATA_FILE);
    } catch (err) {
      // eslint-disable-next-line no-console
      console.warn("[hire/local] persist failed:", err);
    }
  });
  await persistChain;
}

/** Test-only reset. */
export function __resetHireLocalForTests(): void {
  mem = emptyStore();
  loadPromise = null;
}

async function withWriteLock<T>(fn: () => Promise<T>): Promise<T> {
  const previous = writeLock;
  let release: () => void = () => {};
  writeLock = new Promise<void>((r) => { release = r; });
  try {
    await previous;
    return await fn();
  } finally {
    release();
  }
}

export interface LocalCreateOutcome {
  ok: true;
  result: CreateHireEnquiryResult;
}
export interface LocalCreateFailure {
  ok: false;
  code: string;
  message: string;
}

export async function createHireEnquiryLocal(
  input: CreateHireEnquiryInput,
  opts?: {
    /** Snapshot fields the real RPC pulls off products / product_variants.
     *  Passed in by the caller because we have no local products table. */
    snapshot?: Partial<Pick<HireEnquiryRow,
      "serviceTitleSnapshot" | "serviceDescriptionSnapshot" |
      "variantLabelSnapshot" | "variantDescriptionSnapshot" |
      "indicativePriceMinorSnapshot" | "indicativePriceCurrencySnapshot" |
      "indicativeTurnaroundSnapshot" | "productKindSnapshot"
    >>;
  },
): Promise<LocalCreateOutcome | LocalCreateFailure> {
  if (input.customerUserId === input.creatorUserId) {
    return { ok: false, code: "self_enquiry_forbidden", message: "Cannot hire yourself." };
  }
  if (input.firstMessageBody.length === 0) {
    return { ok: false, code: "empty_first_message", message: "First message cannot be empty." };
  }
  const deadlineMs = Date.parse(input.scope.deadlineAtISO);
  if (!Number.isFinite(deadlineMs) || deadlineMs <= Date.now()) {
    return { ok: false, code: "deadline_must_be_future", message: "Project deadline must be a future date/time." };
  }

  return withWriteLock(async () => {
    const s = await load();

    // Idempotency on (customer, clientRequestId).
    const key = `${input.customerUserId}:${input.clientRequestId}`;
    const existingId = s.byClientRequest[key];
    if (existingId && s.enquiries[existingId]) {
      const row = s.enquiries[existingId];
      return {
        ok: true,
        result: {
          enquiryId: row.id,
          conversationId: row.conversationId,
          openerMessageId: row.openerMessageId,
          isNew: false,
        },
      };
    }

    const now = new Date().toISOString();
    const id = randomUUID();
    const conversationId = randomUUID();
    const openerMessageId = randomUUID();
    const snap = opts?.snapshot ?? {};
    const row: HireEnquiryRow = {
      id,
      status: "open",
      createdAt: now,
      updatedAt: now,
      customerUserId: input.customerUserId,
      creatorUserId: input.creatorUserId,
      productId: input.productId,
      variantId: input.variantId,
      clientRequestId: input.clientRequestId,
      conversationId,
      openerMessageId,
      openerMessageBody: input.firstMessageBody,
      customerScopeDescription: input.scope.scopeDescription,
      customerDeliverables: input.scope.deliverables ?? null,
      customerPriceMinor: input.scope.priceMinor,
      customerCurrency: input.scope.currency,
      customerDeadlineAtISO: input.scope.deadlineAtISO,
      customerMilestones: input.scope.milestones ?? null,
      serviceTitleSnapshot: snap.serviceTitleSnapshot ?? null,
      serviceDescriptionSnapshot: snap.serviceDescriptionSnapshot ?? null,
      variantLabelSnapshot: snap.variantLabelSnapshot ?? null,
      variantDescriptionSnapshot: snap.variantDescriptionSnapshot ?? null,
      indicativePriceMinorSnapshot: snap.indicativePriceMinorSnapshot ?? null,
      indicativePriceCurrencySnapshot: snap.indicativePriceCurrencySnapshot ?? null,
      indicativeTurnaroundSnapshot: snap.indicativeTurnaroundSnapshot ?? null,
      productKindSnapshot: snap.productKindSnapshot ?? "creator_service",
    };
    s.enquiries[id] = row;
    s.byClientRequest[key] = id;
    await persist();
    return {
      ok: true,
      result: {
        enquiryId: id,
        conversationId,
        openerMessageId,
        isNew: true,
      },
    };
  });
}

/**
 * Participant-gated read. Returns null if the row is absent, or a
 * `not_participant` failure if the actor is neither party.
 */
export async function readHireEnquiryForActorLocal(input: {
  hireEnquiryId: string;
  actorUserId: string;
}): Promise<
  | { ok: true; result: HireEnquiryScope | null }
  | { ok: false; code: string; message: string }
> {
  const s = await load();
  const row = s.enquiries[input.hireEnquiryId];
  if (!row) return { ok: true, result: null };
  if (
    input.actorUserId !== row.customerUserId &&
    input.actorUserId !== row.creatorUserId
  ) {
    return { ok: false, code: "not_participant", message: "Only the enquiry's customer or creator may read this enquiry." };
  }
  const scope: HireEnquiryScope = {
    id: row.id,
    status: row.status,
    createdAtISO: row.createdAt,
    updatedAtISO: row.updatedAt,
    customerUserId: row.customerUserId,
    creatorUserId: row.creatorUserId,
    productId: row.productId,
    variantId: row.variantId,
    conversationId: row.conversationId,
    openerMessageId: row.openerMessageId,
    customerScopeDescription: row.customerScopeDescription,
    customerDeliverables: row.customerDeliverables,
    customerPriceMinor: row.customerPriceMinor,
    customerCurrency: row.customerCurrency,
    customerDeadlineAtISO: row.customerDeadlineAtISO,
    customerMilestones: row.customerMilestones,
    serviceTitleSnapshot: row.serviceTitleSnapshot,
    serviceDescriptionSnapshot: row.serviceDescriptionSnapshot,
    variantLabelSnapshot: row.variantLabelSnapshot,
    variantDescriptionSnapshot: row.variantDescriptionSnapshot,
    indicativePriceMinorSnapshot: row.indicativePriceMinorSnapshot,
    indicativePriceCurrencySnapshot: row.indicativePriceCurrencySnapshot,
    indicativeTurnaroundSnapshot: row.indicativeTurnaroundSnapshot,
    productKindSnapshot: row.productKindSnapshot,
    customerDisplayName: s.displayNames[row.customerUserId] ?? null,
    creatorDisplayName: s.displayNames[row.creatorUserId] ?? null,
  };
  return { ok: true, result: scope };
}

/** Optional helper for callers / tests to pre-seed display names. */
export async function setLocalDisplayName(userId: string, name: string): Promise<void> {
  await withWriteLock(async () => {
    const s = await load();
    s.displayNames[userId] = name;
    await persist();
  });
}
