/**
 * Sample 2 — Social accounts (bouncing profile bubbles).
 *
 * Dev-only mock for the Link Page Scaffolders sample. Renders a
 * stage that fills the remaining viewport inside the phone chassis;
 * each social account is a uniform-sized round brand-coloured bubble
 * that drifts with its own velocity, bounces off the stage walls,
 * and bounces off every other bubble. Bubbles never overlap and
 * never leave the container.
 *
 * Owner directive 2026-12-31:
 *   • Replace the previous "Join the Nex Community" CTA with a
 *     dedicated Social screen.
 *   • All bubbles are the same size.
 *   • Bubbles must never run over each other.
 *   • No scrolling — stage fills remaining viewport.
 *
 * Physics: equal-mass elastic collisions with hard wall clamps.
 * A seed-relaxation pass runs before the loop starts so that even
 * if the owner's seed percentages place two bubbles too close on a
 * narrow stage, they are pushed apart without overlap. All state
 * lives in refs; transforms are written directly to each DOM node
 * inside a single requestAnimationFrame loop so React never
 * re-renders during motion. `prefers-reduced-motion: reduce` pauses
 * the loop and leaves the bubbles at their resolved seed positions.
 */
'use client';

import { useEffect, useRef } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2InteriorHeader } from '@/lib/sample-2/InteriorHeader';
import { Sample2Icon, type Sample2IconKey } from '@/lib/sample-2/Icons';

/** Uniform bubble diameter in px. Every profile renders at this size. */
const BUBBLE_SIZE = 68;
/** Icon glyph is 44% of the bubble diameter. */
const ICON_RATIO = 0.44;

type SocialProfile = {
  platform: Sample2IconKey;
  label: string;
  handle: string;
  href: string;
  /** Brand gradient applied as the bubble background. */
  gradient: string;
  /** Tailwind class for the icon glyph colour. Default white. */
  iconClass?: string;
  /** Tailwind ring override — lets near-black bubbles lift off the sky. */
  ringClass?: string;
  /** Seed position within the stage as top/left % (0..100). */
  top: number;
  left: number;
  /** Initial velocity in px/frame (@ 60fps) for x and y. */
  vx: number;
  vy: number;
};

const PROFILES: ReadonlyArray<SocialProfile> = [
  {
    platform: 'facebook',
    label: 'Facebook',
    handle: '@xratedboss',
    href: 'https://facebook.com/',
    gradient: 'linear-gradient(135deg, #1877f2, #0b5fcc)',
    top: 10, left: 18, vx:  0.30, vy:  0.22,
  },
  {
    platform: 'instagram',
    label: 'Instagram',
    handle: '@xratedboss',
    href: 'https://instagram.com/',
    gradient:
      'linear-gradient(135deg, #feda75 0%, #fa7e1e 25%, #d62976 55%, #962fbf 80%, #4f5bd5 100%)',
    top:  6, left: 62, vx: -0.34, vy:  0.20,
  },
  {
    platform: 'tiktok',
    label: 'TikTok',
    handle: '@xratedboss',
    href: 'https://tiktok.com/',
    gradient: 'linear-gradient(135deg, #25f4ee 0%, #000 50%, #fe2c55 100%)',
    top: 28, left: 40, vx:  0.24, vy: -0.30,
  },
  {
    platform: 'youtube',
    label: 'YouTube',
    handle: '@xratedboss',
    href: 'https://youtube.com/',
    gradient: 'linear-gradient(135deg, #ff5a1f, #c4302b)',
    top: 46, left:  8, vx:  0.36, vy: -0.18,
  },
  {
    platform: 'xTwitter',
    label: 'X',
    handle: '@xratedboss',
    href: 'https://x.com/',
    gradient: 'linear-gradient(135deg, #2a2a2a, #0a0a0a)',
    ringClass: 'ring-1 ring-inset ring-white/35',
    top: 50, left: 68, vx: -0.26, vy:  0.32,
  },
  {
    platform: 'linkedin',
    label: 'LinkedIn',
    handle: 'X-Rated Boss',
    href: 'https://linkedin.com/',
    gradient: 'linear-gradient(135deg, #0a66c2, #004182)',
    top: 68, left: 34, vx:  0.20, vy:  0.26,
  },
  {
    platform: 'snapchat',
    label: 'Snapchat',
    handle: '@xratedboss',
    href: 'https://snapchat.com/',
    gradient: 'linear-gradient(135deg, #fffc00 0%, #ffe600 100%)',
    // Real brand is yellow bg + WHITE ghost. The glyph gets a soft
    // dark drop-shadow so it still reads against the yellow — matches
    // how the real Snapchat badge handles the contrast problem.
    iconClass: 'text-white [filter:drop-shadow(0_1px_1px_rgba(0,0,0,0.45))]',
    ringClass: 'ring-1 ring-inset ring-yellow-600/30',
    top: 74, left: 68, vx: -0.22, vy: -0.28,
  },
  {
    platform: 'pinterest',
    label: 'Pinterest',
    handle: '@xratedboss',
    href: 'https://pinterest.com/',
    gradient: 'linear-gradient(135deg, #e60023, #ad081b)',
    top: 88, left: 22, vx:  0.28, vy: -0.22,
  },
  {
    platform: 'threads',
    label: 'Threads',
    handle: '@xratedboss',
    href: 'https://threads.net/',
    gradient: 'linear-gradient(135deg, #3f3f46, #18181b)',
    ringClass: 'ring-1 ring-inset ring-white/40',
    top: 90, left: 54, vx: -0.26, vy:  0.24,
  },
];

export default function Sample2SocialPage() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const bubbleRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const RADIUS = BUBBLE_SIZE / 2;
    let w = stage.clientWidth;
    let h = stage.clientHeight;

    // Seed each body from PROFILES (percentages → px centre), then
    // clamp into the stage.
    const bodies = PROFILES.map((p, i) => {
      const seedX = (p.left / 100) * Math.max(1, w - BUBBLE_SIZE) + RADIUS;
      const seedY = (p.top / 100) * Math.max(1, h - BUBBLE_SIZE) + RADIUS;
      return {
        el: bubbleRefs.current[i],
        x: Math.min(w - RADIUS, Math.max(RADIUS, seedX)),
        y: Math.min(h - RADIUS, Math.max(RADIUS, seedY)),
        vx: p.vx,
        vy: p.vy,
      };
    });

    /**
     * Resolve any position overlap between every pair of bubbles.
     * Called once with velocity bounce (during motion) and also used
     * as a pure separation pass during seed relaxation.
     */
    const separate = (withBounce: boolean) => {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i];
          const c = bodies[j];
          if (!a || !c) continue;
          let dx = c.x - a.x;
          let dy = c.y - a.y;
          let distSq = dx * dx + dy * dy;
          // Two bubbles seeded at exactly the same spot — nudge one
          // along a deterministic axis so the normal is defined.
          if (distSq === 0) {
            dx = 0.5;
            dy = 0.5;
            distSq = 0.5;
            c.x += dx;
            c.y += dy;
          }
          const minD = BUBBLE_SIZE;
          if (distSq < minD * minD) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = (minD - dist) / 2;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            c.x += nx * overlap;
            c.y += ny * overlap;
            if (withBounce) {
              const an = a.vx * nx + a.vy * ny;
              const cn = c.vx * nx + c.vy * ny;
              const d = cn - an;
              a.vx += d * nx;
              a.vy += d * ny;
              c.vx -= d * nx;
              c.vy -= d * ny;
            }
          }
        }
      }
    };

    /** Clamp every body back inside the stage (no velocity change). */
    const clampWalls = () => {
      for (const b of bodies) {
        if (b.x - RADIUS < 0) b.x = RADIUS;
        else if (b.x + RADIUS > w) b.x = w - RADIUS;
        if (b.y - RADIUS < 0) b.y = RADIUS;
        else if (b.y + RADIUS > h) b.y = h - RADIUS;
      }
    };

    /**
     * Seed-relaxation pass. Even uniform-sized bubbles can be seeded
     * too close on a narrow stage; run separation + wall clamp
     * several times so frame 1 already has zero overlap.
     */
    const relaxSeed = () => {
      // 60 passes is overkill for 9 bubbles but costs ~10k cheap ops
      // once at mount — guarantees frame 1 is overlap-free even on a
      // very narrow phone chassis.
      for (let pass = 0; pass < 60; pass++) {
        separate(false);
        clampWalls();
      }
    };
    relaxSeed();

    const write = () => {
      for (const b of bodies) {
        if (!b.el) continue;
        b.el.style.transform = `translate3d(${b.x - RADIUS}px, ${b.y - RADIUS}px, 0)`;
      }
    };
    write();

    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (!r) return;
      w = r.width;
      h = r.height;
      // Re-relax on resize so a shrink that squeezes bubbles together
      // can't leave them overlapping.
      relaxSeed();
      write();
    });
    ro.observe(stage);

    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (mq.matches) {
      return () => {
        ro.disconnect();
      };
    }

    /**
     * Keep the choreography lively. Equal-mass elastic bounces are
     * conservative: after many minutes the bubbles can end up on
     * similar headings or chain into a corner cluster. Every 25s we
     * add a tiny random impulse to each body and clamp the resulting
     * speed so nothing accelerates indefinitely.
     */
    const SPEED_MIN = 0.12;
    const SPEED_MAX = 0.42;
    const nudgeAll = () => {
      for (const b of bodies) {
        b.vx += (Math.random() - 0.5) * 0.14;
        b.vy += (Math.random() - 0.5) * 0.14;
        // Clamp |v| between SPEED_MIN and SPEED_MAX so the drift
        // never accelerates to a frantic pace and never dies out.
        const speed = Math.hypot(b.vx, b.vy) || 0.0001;
        const clamped = Math.min(SPEED_MAX, Math.max(SPEED_MIN, speed));
        const k = clamped / speed;
        b.vx *= k;
        b.vy *= k;
      }
    };
    const nudgeTimer = window.setInterval(nudgeAll, 25_000);

    let raf = 0;
    const step = () => {
      // Integrate + wall bounce
      for (const b of bodies) {
        b.x += b.vx;
        b.y += b.vy;
        if (b.x - RADIUS < 0)     { b.x = RADIUS;     b.vx =  Math.abs(b.vx); }
        else if (b.x + RADIUS > w) { b.x = w - RADIUS; b.vx = -Math.abs(b.vx); }
        if (b.y - RADIUS < 0)     { b.y = RADIUS;     b.vy =  Math.abs(b.vy); }
        else if (b.y + RADIUS > h) { b.y = h - RADIUS; b.vy = -Math.abs(b.vy); }
      }

      // Pairwise elastic collisions. A second separation pass runs
      // without velocity change to drain any residual overlap a
      // triangle-collision frame can leave behind.
      separate(true);
      separate(false);
      clampWalls();

      write();
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(raf);
      window.clearInterval(nudgeTimer);
      ro.disconnect();
    };
  }, []);

  return (
    <Sample2BackgroundLayer>
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col gap-4 px-5 pb-6 pt-5">
        <Sample2InteriorHeader
          eyebrow="Connect"
          title="Our Socials"
          showCart={false}
          share={{
            title: 'Follow X-Rated Boss on Social',
            description: 'All our profiles in one place — tap to follow.',
          }}
        />

        {/* ─── Intro strip ─────────────────────────────────────────── */}
        <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30">
          <h2 className="text-[13px] font-semibold text-white">
            Come Join Us On Our Socials
          </h2>
          <p className="mt-1 text-[11px] leading-snug text-white/70">
            Tap any bubble to follow us on that platform. We post rigs,
            builds and tips — join whichever feed suits you best.
          </p>
        </section>

        {/* ─── Floating stage ──────────────────────────────────────────
            `flex-1 min-h-0` lets the stage expand all the way down to
            the footer area while still respecting the phone viewport,
            so the bubbles have room to roam. The stage itself is
            borderless/transparent — bubbles appear to float directly
            on the sky backdrop. Bubbles are positioned top:0 left:0
            and driven by translate3d — the rAF loop writes directly
            to each DOM node so React never re-renders. */}
        <div
          ref={stageRef}
          className="relative w-full flex-1 min-h-0 overflow-hidden"
          aria-label="Our social profiles"
        >
          {PROFILES.map((p, i) => (
            <a
              key={p.platform}
              ref={(el) => {
                bubbleRefs.current[i] = el;
              }}
              href={p.href}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`${p.label} — ${p.handle}`}
              className={`absolute left-0 top-0 flex items-center justify-center rounded-full ${p.iconClass ?? 'text-white'} shadow-[0_10px_28px_rgba(0,0,0,0.5)] ${p.ringClass ?? 'ring-1 ring-inset ring-white/25'} transition-transform active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ff7a1a]`}
              style={{
                width: BUBBLE_SIZE,
                height: BUBBLE_SIZE,
                backgroundImage: p.gradient,
                willChange: 'transform',
              }}
            >
              <span style={{ width: BUBBLE_SIZE * ICON_RATIO, height: BUBBLE_SIZE * ICON_RATIO }}>
                <Sample2Icon k={p.platform} />
              </span>
              <span className="sr-only">{p.label}</span>
            </a>
          ))}
        </div>
      </div>
    </Sample2BackgroundLayer>
  );
}
