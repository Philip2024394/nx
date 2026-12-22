'use client';

/**
 * NEX Status Creator — "Choose a banner" menu directory.
 *
 * Owner directive 2026-12-21 (verbatim excerpt):
 *   "the page choose a banner is the menu directory for the editor
 *    sections . not banners for edit"
 *
 * Meaning: the four owner-authored banner PNGs are NOT templates to
 * drop into the editor. They are the visual labels of a menu whose
 * entries each route to a distinct creator editor:
 *
 *   Banner 1 — Text   → the Text status editor
 *   Banner 2 — Photo  → the original Photo (image) editor
 *   Banner 3 — Video  → the Video editor
 *   Banner 4 — Banner → the Banner Studio (graphic designer)
 *
 * This component is therefore a VISUAL RE-SKIN of the former
 * ModePicker. Same four handlers, same four behaviours (direct route
 * for Text and Banner; hidden `<input type=file>` for Photo/Video so
 * the OS file picker opens on tap). The owner-authored PNG sits
 * behind each tile as a decorative banner; a title + description
 * overlay names the editor section.
 *
 * Owner conditions still binding:
 *   • `overflow-hidden` outer column — the four tiles fit the
 *     available height (no page scroll).
 *   • Home-wallpaper background (`/nex-wallpaper-phone.png`) + black
 *     scrim (same NEX wallpaper used by MobileSplash / StatusViewer /
 *     PhoneMock).
 *   • White-background removal on each PNG — the owner shipped PNGs
 *     with a white backdrop; we strip it client-side with the
 *     canvas pass in `template-images.ts` so each banner reads
 *     cleanly over the wallpaper. No new dependency.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  BANNER_TEMPLATE_IMAGES,
  removeWhiteBackground,
  type BannerTemplateImage,
} from '@/lib/status/banner/template-images';

type MenuKey = 'text' | 'image' | 'video' | 'banner';

type Props = {
  /** Open the Text status editor (coloured-card creator). */
  onPickText: () => void;
  /** Open the original Photo editor with the chosen file. */
  onPickImage: (file: File) => void | Promise<void>;
  /** Open the Video editor with the chosen file. */
  onPickVideo: (file: File) => void;
  /** Open the Banner Studio (blank project, user designs from scratch). */
  onPickBanner: () => void;
  /** Close the creator — this screen IS the creator's root. */
  onBack: () => void;
};

type Processed = {
  tpl: BannerTemplateImage;
  /** Processed data URL (white-removed) or null until ready. */
  url: string | null;
  error: boolean;
};

type MenuItem = {
  key: MenuKey;
  title: string;
  description: string;
};

// Menu order matches the owner's listing in the 2026-12-21 directive:
// Text → Photo → Video → Banner. Each slot uses the corresponding
// banner PNG (banner-1 .. banner-4) as decorative background.
const MENU_ITEMS: MenuItem[] = [
  { key: 'text', title: 'Text', description: 'A quick thought on a coloured card' },
  { key: 'image', title: 'Photo', description: 'Move, filter, draw, stickers' },
  { key: 'video', title: 'Video', description: 'Trim up to 15 seconds — posting coming soon' },
  { key: 'banner', title: 'Banner', description: 'Design a graphic — Facebook, Instagram' },
];

export default function BannerTemplateSelector({
  onPickText,
  onPickImage,
  onPickVideo,
  onPickBanner,
  onBack,
}: Props) {
  const [items, setItems] = useState<Processed[]>(() =>
    BANNER_TEMPLATE_IMAGES.map((tpl) => ({ tpl, url: null, error: false })),
  );

  useEffect(() => {
    let cancelled = false;
    BANNER_TEMPLATE_IMAGES.forEach((tpl, idx) => {
      removeWhiteBackground(tpl.src)
        .then((url) => {
          if (cancelled) return;
          setItems((prev) => {
            const next = [...prev];
            next[idx] = { tpl, url, error: false };
            return next;
          });
        })
        .catch(() => {
          if (cancelled) return;
          setItems((prev) => {
            const next = [...prev];
            next[idx] = { tpl, url: tpl.src, error: true }; // fall back to raw PNG
            return next;
          });
        });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const imageRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);

  const handle = (key: MenuKey) => {
    switch (key) {
      case 'text':
        onPickText();
        return;
      case 'image':
        imageRef.current?.click();
        return;
      case 'video':
        videoRef.current?.click();
        return;
      case 'banner':
        onPickBanner();
        return;
    }
  };

  return (
    <div
      className="h-full w-full flex flex-col overflow-hidden"
      style={{
        backgroundImage: "image-set(url('/nex-wallpaper-phone.webp') type('image/webp'), url('/nex-wallpaper-phone.png') type('image/png'))",
        backgroundSize: 'cover',
        backgroundPosition: 'center',
      }}
    >
      {/* subtle scrim so the banner PNGs stay legible on busy wallpaper */}
      <div className="relative h-full w-full flex flex-col bg-black/40">
        {/* Owner directive 2026-12-21: the top black header bar (with
            "← Back" and "Choose a banner" title) is removed — the menu
            page is presented chrome-free. A minimal floating close
            affordance sits in the top-right corner so the user still
            has an exit path, but it does NOT form a header container. */}
        <button
          type="button"
          onClick={onBack}
          className="absolute top-2 right-2 z-10 w-8 h-8 grid place-items-center rounded-full bg-black/40 hover:bg-black/60 text-white/90 text-sm"
          aria-label="Close"
        >
          ✕
        </button>

        {/* Menu column — each row is 1/4 of remaining height. The
            banner PNG is the decorative background; the title +
            description overlay identifies the editor section each
            entry opens. */}
        <div className="flex-1 min-h-0 flex flex-col gap-2 p-3">
          {MENU_ITEMS.map((menu, idx) => {
            const p = items[idx];
            const ready = p?.url != null;
            return (
              <button
                key={menu.key}
                type="button"
                onClick={() => handle(menu.key)}
                className="relative flex-1 min-h-0 rounded-xl overflow-hidden bg-white/5 border border-white/15 hover:border-brand-400 hover:ring-2 hover:ring-brand-400 transition"
                aria-label={menu.title}
              >
                {ready && p?.url ? (
                  // Decorative banner PNG (white background stripped
                  // by the canvas pass). `aria-hidden` because the
                  // button's accessible name is the menu title, not
                  // the image.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={p.url}
                    alt=""
                    aria-hidden="true"
                    className="absolute inset-0 w-full h-full object-contain"
                    draggable={false}
                  />
                ) : (
                  <div className="absolute inset-0 grid place-items-center text-white/70 text-xs">
                    Preparing menu…
                  </div>
                )}

                {/* Scrim + text overlay. Dark gradient at the bottom
                    guarantees the description reads over any colour
                    the banner artwork lands on. */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 px-3 py-2 text-left text-white pointer-events-none">
                  <div className="font-bold text-base leading-tight drop-shadow">
                    {menu.title}
                  </div>
                  <div className="text-[11px] text-white/85 leading-snug drop-shadow">
                    {menu.description}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Hidden file inputs for the Photo and Video entries. The
            buttons above call `imageRef.current?.click()` /
            `videoRef.current?.click()`, exactly like the previous
            ModePicker — behaviour is preserved, only the visual
            treatment of the entries changed. */}
        <input
          ref={imageRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            if (f) void onPickImage(f);
            e.currentTarget.value = '';
          }}
        />
        <input
          ref={videoRef}
          type="file"
          accept="video/*"
          // `capture="environment"` tells mobile browsers to prefer
          // the rear camera for live capture. On desktop the
          // attribute is ignored and the standard file picker opens.
          capture="environment"
          className="hidden"
          onChange={(e) => {
            const f = e.currentTarget.files?.[0];
            if (f) onPickVideo(f);
            e.currentTarget.value = '';
          }}
        />
      </div>
    </div>
  );
}
