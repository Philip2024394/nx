/**
 * Unit tests for the unified conversation descriptor model used by the
 * shared NEX chat. Covers:
 *
 *   • `buildPersonalConversation` — pure builder for a non-Hire chat.
 *   • `buildHireConversation`     — pure wrapper around a HireIntake.
 *   • `conversationStorageKey`    — key namespacing.
 *   • `saveConversation` / `loadConversation` — sessionStorage round-trip.
 *   • Legacy fallback — the loader reads the old `hireIntakeStorageKey`
 *     when no unified descriptor is present and wraps it into a 'hire'
 *     descriptor.
 *
 * Node's test runner has no browser sessionStorage; we install a
 * minimal in-memory polyfill on `globalThis` for the storage round-trip
 * cases. Pure-builder cases don't touch storage at all.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

const { DEMO_CREATOR_SERVICES } = await import('./creator-services.ts');
const { buildAdvertisedIntakeFromService } = await import(
  './hire-intake-builder.ts'
);
const {
  buildPersonalConversation,
  buildHireConversation,
  conversationStorageKey,
  saveConversation,
  loadConversation,
  acceptHireProject,
  cancelHireProject,
} = await import('./conversation-types.ts');
const { hireIntakeStorageKey } = await import('./hire-types.ts');
const { isProjectCodeShape } = await import('./project-code.ts');

function installMemoryStorage(): void {
  const store = new Map<string, string>();
  const api = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => store.clear(),
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
  (globalThis as unknown as { sessionStorage: typeof api }).sessionStorage =
    api;
}

function uninstallMemoryStorage(): void {
  delete (globalThis as unknown as { sessionStorage?: unknown })
    .sessionStorage;
}

test('conversationStorageKey namespaces by conversation id', () => {
  assert.strictEqual(
    conversationStorageKey('abc123'),
    'nex:demo:conversation:abc123',
  );
});

test('buildPersonalConversation is pure and complete', () => {
  const desc = buildPersonalConversation({
    id: 'u_1',
    displayName: 'Alex Rivera',
    handle: '@alex',
    profileImage: 'https://example.test/alex.jpg',
  });
  assert.strictEqual(desc.kind, 'personal');
  assert.match(desc.conversationId, /^demo_conv_/);
  assert.strictEqual(desc.participantId, 'u_1');
  assert.strictEqual(desc.participantDisplayName, 'Alex Rivera');
  assert.strictEqual(desc.participantHandle, '@alex');
  assert.strictEqual(desc.participantProfileImage, 'https://example.test/alex.jpg');
  assert.ok(desc.createdAtISO);
});

test('buildHireConversation wraps an intake under a given id', () => {
  const svc = DEMO_CREATOR_SERVICES[0]!;
  const intake = buildAdvertisedIntakeFromService(svc, svc.packages[0]!.id);
  const desc = buildHireConversation('demo_conv_xyz', intake);
  assert.strictEqual(desc.kind, 'hire');
  assert.strictEqual(desc.conversationId, 'demo_conv_xyz');
  assert.strictEqual(desc.intake, intake);
  assert.strictEqual(desc.project.status, 'pending');
  assert.strictEqual(desc.project.projectCode, undefined);
  assert.ok(desc.project.createdAtISO);
});

test('acceptHireProject transitions pending → active with a code', () => {
  const svc = DEMO_CREATOR_SERVICES[0]!;
  const intake = buildAdvertisedIntakeFromService(svc, svc.packages[0]!.id);
  const desc = buildHireConversation('demo_conv_accept', intake);
  const accepted = acceptHireProject(desc);
  assert.strictEqual(accepted.project.status, 'active');
  assert.ok(accepted.project.projectCode);
  assert.ok(isProjectCodeShape(accepted.project.projectCode!));
  assert.ok(accepted.project.acceptedAtISO);
});

test('acceptHireProject is idempotent — does not re-mint a code', () => {
  const svc = DEMO_CREATOR_SERVICES[0]!;
  const intake = buildAdvertisedIntakeFromService(svc, svc.packages[0]!.id);
  const desc = buildHireConversation('demo_conv_double', intake);
  const once = acceptHireProject(desc);
  const twice = acceptHireProject(once);
  assert.strictEqual(twice, once);
  assert.strictEqual(twice.project.projectCode, once.project.projectCode);
});

test('cancelHireProject transitions pending → cancelled with an actor', () => {
  const svc = DEMO_CREATOR_SERVICES[0]!;
  const intake = buildAdvertisedIntakeFromService(svc, svc.packages[0]!.id);
  const desc = buildHireConversation('demo_conv_cancel', intake);
  const cancelled = cancelHireProject(desc, 'creator');
  assert.strictEqual(cancelled.project.status, 'cancelled');
  assert.strictEqual(cancelled.project.cancelledBy, 'creator');
  assert.strictEqual(cancelled.project.projectCode, undefined);
  assert.ok(cancelled.project.cancelledAtISO);
});

test('cancelHireProject refuses to cancel an already-active project', () => {
  const svc = DEMO_CREATOR_SERVICES[0]!;
  const intake = buildAdvertisedIntakeFromService(svc, svc.packages[0]!.id);
  const desc = buildHireConversation('demo_conv_active_cancel', intake);
  const accepted = acceptHireProject(desc);
  const result = cancelHireProject(accepted, 'creator');
  assert.strictEqual(result, accepted);
  assert.strictEqual(result.project.status, 'active');
});

test('saveConversation → loadConversation round-trip for personal', () => {
  installMemoryStorage();
  try {
    const desc = buildPersonalConversation({
      id: 'u_7',
      displayName: 'Nina Osei',
    });
    saveConversation(desc);
    const loaded = loadConversation(desc.conversationId);
    assert.ok(loaded);
    assert.strictEqual(loaded!.kind, 'personal');
    assert.strictEqual(loaded!.conversationId, desc.conversationId);
    if (loaded!.kind === 'personal') {
      assert.strictEqual(loaded!.participantDisplayName, 'Nina Osei');
    }
  } finally {
    uninstallMemoryStorage();
  }
});

test('saveConversation → loadConversation round-trip for hire', () => {
  installMemoryStorage();
  try {
    const svc = DEMO_CREATOR_SERVICES[0]!;
    const intake = buildAdvertisedIntakeFromService(svc, svc.packages[0]!.id);
    const desc = buildHireConversation('demo_conv_hire1', intake);
    saveConversation(desc);
    const loaded = loadConversation('demo_conv_hire1');
    assert.ok(loaded);
    assert.strictEqual(loaded!.kind, 'hire');
    if (loaded!.kind === 'hire') {
      assert.strictEqual(loaded!.intake.serviceId, intake.serviceId);
      assert.strictEqual(loaded!.intake.brief.route, 'advertised');
    }
  } finally {
    uninstallMemoryStorage();
  }
});

test('loadConversation falls back to legacy hireIntakeStorageKey', () => {
  installMemoryStorage();
  try {
    const svc = DEMO_CREATOR_SERVICES[0]!;
    const intake = buildAdvertisedIntakeFromService(svc, svc.packages[0]!.id);
    const legacyId = 'demo_conv_legacy';
    // Write ONLY the legacy key — not the unified descriptor key.
    sessionStorage.setItem(hireIntakeStorageKey(legacyId), JSON.stringify(intake));
    const loaded = loadConversation(legacyId);
    assert.ok(loaded);
    assert.strictEqual(loaded!.kind, 'hire');
    assert.strictEqual(loaded!.conversationId, legacyId);
    if (loaded!.kind === 'hire') {
      assert.strictEqual(loaded!.intake.serviceId, intake.serviceId);
    }
  } finally {
    uninstallMemoryStorage();
  }
});

test('loadConversation returns null when neither key is present', () => {
  installMemoryStorage();
  try {
    assert.strictEqual(loadConversation('demo_conv_missing'), null);
  } finally {
    uninstallMemoryStorage();
  }
});
