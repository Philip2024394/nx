/**
 * NEX demo conversation id generator — moved out of the Hire-specific
 * module so both Hire and ordinary personal conversation entry points
 * can share a neutral helper. Namespaced `demo_conv_*` so it remains
 * clearly local-demo state until the operational chat is built.
 */

export function makeDemoConversationId(): string {
  const rand =
    typeof globalThis !== 'undefined' &&
    typeof globalThis.crypto !== 'undefined' &&
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `demo_conv_${rand}`;
}
