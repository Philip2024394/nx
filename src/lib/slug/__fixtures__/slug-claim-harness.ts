/**
 * Slug-claim integration harness — spawned as a child process by
 * `slug-claim.integration.test.ts`.
 *
 * The parent sets `cwd` to a fresh `mkdtemp` directory, so when this
 * module imports `store.ts`, the DATA_FILE constant inside store.ts
 * resolves to `<tempdir>/data/store.json`. The real `data/store.json`
 * is not touched. Same isolation pattern as the CC-W3-1 harness.
 *
 * Scenarios:
 *   - `reserved-slug-rejected <slug>` — claim a reserved name;
 *     expect `slug_reserved`.
 *   - `race-same-slug <N> <slug>` — seed N guest rows, fire N
 *     concurrent `claimGuest` calls with the same slug; emit the
 *     count of successes + the set of distinct errors.
 *
 * Output: a single JSON line on stdout, exit 0 (success) or 1 (error).
 */
import process from 'node:process';
import {
  claimGuest,
  createGuestUser,
  __unsafe_persistSoon,
} from '../../data/store.ts';

async function flushPersist(): Promise<void> {
  await __unsafe_persistSoon();
  await new Promise((r) => setTimeout(r, 200));
}

async function main(): Promise<void> {
  const scenario = process.argv[2];

  let result: unknown;
  try {
    switch (scenario) {
      case 'reserved-slug-rejected': {
        const slug = process.argv[3] ?? 'admin';
        const guest = await createGuestUser();
        let error: string | null = null;
        try {
          await claimGuest(guest.id, {
            displayName: 'Test',
            slug,
            acceptedTermsVersion: 't1',
            acceptedPrivacyVersion: 'p1',
            acceptedAt: new Date().toISOString(),
            acceptedFromVisitorId: guest.id,
          });
        } catch (e) {
          error = e instanceof Error ? e.message : String(e);
        }
        result = { slug, error };
        break;
      }
      case 'race-same-slug': {
        const N = Number(process.argv[3] ?? 10);
        const slug = process.argv[4] ?? 'targetslug';
        // Seed N guest rows up-front so each claim has a distinct
        // guestId. Running sequentially to avoid muddying the race test
        // with guest-creation interleaving.
        const guestIds: string[] = [];
        for (let i = 0; i < N; i++) {
          const g = await createGuestUser();
          guestIds.push(g.id);
        }
        // Fire N parallel claims with the same slug.
        const now = new Date().toISOString();
        const settled = await Promise.allSettled(
          guestIds.map((gid) =>
            claimGuest(gid, {
              displayName: 'Racer',
              slug,
              acceptedTermsVersion: 't1',
              acceptedPrivacyVersion: 'p1',
              acceptedAt: now,
              acceptedFromVisitorId: gid,
            }),
          ),
        );
        let successes = 0;
        const errors: Record<string, number> = {};
        for (const s of settled) {
          if (s.status === 'fulfilled' && s.value && s.value.slug === slug) {
            successes++;
          } else if (s.status === 'rejected') {
            const msg = s.reason instanceof Error ? s.reason.message : String(s.reason);
            errors[msg] = (errors[msg] ?? 0) + 1;
          } else {
            errors['null_return'] = (errors['null_return'] ?? 0) + 1;
          }
        }
        result = { N, slug, successes, errors };
        break;
      }
      default:
        throw new Error(`unknown scenario: ${scenario}`);
    }

    await flushPersist();
    process.stdout.write(JSON.stringify({ ok: true, result }) + '\n');
    process.exit(0);
  } catch (e) {
    process.stdout.write(
      JSON.stringify({ ok: false, error: e instanceof Error ? e.message : String(e) }) + '\n',
    );
    process.exit(1);
  }
}

main();
