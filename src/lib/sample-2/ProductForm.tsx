/**
 * Sample 2 — shared product editor used by both the "new" and "edit"
 * owner routes. Mobile-first form; the max-w-sm centring makes it
 * render inside the phone-frame column on wide screens (per the
 * sample-2 mobile-first doctrine). Persists metadata via
 * {@link saveSample2OwnerProduct} and media (main photo + up to 4
 * thumbnails + 1 short-form video) via the default image store
 * ({@link getDefaultSample2ImageStore}).
 *
 * Three-step flow (owner directive 2026-12-31 — "full screen size
 * phone, no scrolling"): Media, then Basics + Category, then Details.
 * Each step fits a single phone screen; step state is internal so
 * no draft shuttling between routes is needed.
 *
 * The "Category" dropdown is sourced from the NX Shop sealed 30-department
 * taxonomy (`src/lib/products/catalogue/departments.ts`). Each department
 * exposes its own sub-category list; both are required to save.
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Sample2BackgroundLayer } from './BackgroundLayer';
import { Sample2Icon } from './Icons';
import { Sample2OwnerHeader } from './OwnerHeader';
import {
  SAMPLE2_PRODUCT_LIMITS,
  deleteSample2OwnerProduct,
  getDefaultSample2ImageStore,
  getSample2OwnerProduct,
  mainImageKey,
  saveSample2OwnerProduct,
  setSample2OwnerProductHasImage,
  setSample2OwnerProductHasVideo,
  setSample2OwnerProductThumbnails,
  slugifySample2Product,
  thumbnailKey,
  validateSample2ProductInput,
  videoKey,
  type Sample2ImageStore,
  type Sample2ProductInput,
  type Sample2ProductValidationIssue,
} from './productStorage';
import { formatSample2Price, type Sample2Stock } from './catalogue';
import {
  SAMPLE2_IMAGE_ACCEPT,
  SAMPLE2_IMAGE_ACCEPT_LABEL,
  SAMPLE2_MAIN_IMAGE_EDGE,
  SAMPLE2_THUMB_IMAGE_EDGE,
  resizeSample2Image,
} from './imageResize';
import {
  SAMPLE2_VIDEO_ACCEPT,
  SAMPLE2_VIDEO_ACCEPT_LABEL,
  SAMPLE2_VIDEO_MAX_DURATION_SEC,
  probeAndReadSample2Video,
} from './videoProbe';
import { DEPARTMENTS, type DepartmentId } from '../products/catalogue/departments';

type IssueMap = Partial<Record<Sample2ProductValidationIssue['field'], string>>;

const THUMB_COUNT = SAMPLE2_PRODUCT_LIMITS.thumbnailsMax;

function emptyInput(): Sample2ProductInput {
  return {
    name: '',
    tagline: '',
    priceMinor: 0,
    category: 'standard',
    department: '',
    categoryId: '',
    features: [],
    description: '',
    stock: 'in_stock',
    slug: '',
  };
}

function emptyThumbs(): Array<string | null> {
  return Array.from({ length: THUMB_COUNT }, () => null);
}

function issuesToMap(issues: readonly Sample2ProductValidationIssue[]): IssueMap {
  const map: IssueMap = {};
  for (const i of issues) map[i.field] = i.message;
  return map;
}

const STOCK_OPTIONS: Array<{ value: Sample2Stock; label: string }> = [
  { value: 'in_stock', label: 'In stock' },
  { value: 'low_stock', label: 'Low stock' },
  { value: 'made_to_order', label: 'Made to order' },
];

/** Fields that live on step 2 — used to decide which step to jump the
 *  owner to when validation fails. */
const STEP2_FIELDS: ReadonlyArray<Sample2ProductValidationIssue['field']> = [
  'name',
  'tagline',
  'priceMinor',
  'department',
  'categoryId',
];

type Step = 1 | 2 | 3;

export function Sample2ProductForm({ editSlug }: { editSlug?: string }) {
  const router = useRouter();
  const [form, setForm] = useState<Sample2ProductInput>(emptyInput);
  const [slugTouched, setSlugTouched] = useState(false);
  const [featuresText, setFeaturesText] = useState<string>('');
  const [issues, setIssues] = useState<IssueMap>({});
  const [status, setStatus] = useState<'idle' | 'saved' | 'error' | 'saving'>('idle');
  const [hydrated, setHydrated] = useState(false);
  const [notFound, setNotFound] = useState(false);

  // ─── Media state ────────────────────────────────────────────────
  const [mainPreview, setMainPreview] = useState<string | null>(null);
  const [mainChanged, setMainChanged] = useState(false);
  const [originalHasImage, setOriginalHasImage] = useState(false);
  const [thumbPreviews, setThumbPreviews] = useState<Array<string | null>>(emptyThumbs);
  const [thumbsChanged, setThumbsChanged] = useState(false);
  const [originalThumbCount, setOriginalThumbCount] = useState(0);
  const [videoPreview, setVideoPreview] = useState<string | null>(null);
  const [videoChanged, setVideoChanged] = useState(false);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [originalHasVideo, setOriginalHasVideo] = useState(false);

  const [mainError, setMainError] = useState<string | null>(null);
  const [thumbError, setThumbError] = useState<string | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [mainWorking, setMainWorking] = useState(false);
  const [thumbWorking, setThumbWorking] = useState(false);
  const [videoWorking, setVideoWorking] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [step, setStep] = useState<Step>(1);

  const mainInputRef = useRef<HTMLInputElement | null>(null);
  const thumbInputRef = useRef<HTMLInputElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate from storage when editing.
  useEffect(() => {
    if (!editSlug) {
      setHydrated(true);
      return;
    }
    const stored = getSample2OwnerProduct(editSlug);
    if (!stored) {
      setNotFound(true);
      setHydrated(true);
      return;
    }
    setForm({
      slug: stored.slug,
      name: stored.name,
      tagline: stored.tagline,
      priceMinor: stored.priceMinor,
      category: stored.category,
      department: stored.department ?? '',
      categoryId: stored.categoryId ?? '',
      features: stored.features,
      description: stored.description,
      stock: stored.stock,
    });
    setFeaturesText(stored.features.join('\n'));
    setSlugTouched(stored.slug !== slugifySample2Product(stored.name));
    setOriginalHasImage(stored.hasImage);
    setOriginalThumbCount(stored.thumbnails ?? 0);
    setOriginalHasVideo(stored.hasVideo ?? false);

    const store = getDefaultSample2ImageStore();
    if (stored.hasImage) {
      void store
        .get(mainImageKey(stored.slug))
        .then((url) => {
          if (url) setMainPreview(url);
        })
        .catch(() => {});
    }
    const count = stored.thumbnails ?? 0;
    if (count > 0) {
      void (async () => {
        const next = emptyThumbs();
        for (let i = 0; i < count; i++) {
          const t = await store.get(thumbnailKey(stored.slug, i)).catch(() => null);
          next[i] = t;
        }
        setThumbPreviews(next);
      })();
    }
    if (stored.hasVideo) {
      void store
        .get(videoKey(stored.slug))
        .then((url) => {
          if (url) setVideoPreview(url);
        })
        .catch(() => {});
    }
    setHydrated(true);
  }, [editSlug]);

  function update<K extends keyof Sample2ProductInput>(
    key: K,
    value: Sample2ProductInput[K],
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setStatus('idle');
  }

  const derivedSlug = slugifySample2Product(form.name);
  const effectiveSlug = slugTouched ? form.slug ?? '' : derivedSlug;

  const subCategories = useMemo(() => {
    const dept = DEPARTMENTS.find((d) => d.id === form.department);
    return dept?.categories ?? [];
  }, [form.department]);

  // ─── Media handlers ─────────────────────────────────────────────
  async function handleMainPick(file: File) {
    setMainError(null);
    setMainWorking(true);
    try {
      const resized = await resizeSample2Image(file, {
        mode: 'square',
        maxEdge: SAMPLE2_MAIN_IMAGE_EDGE,
      });
      if (resized.byteLength > SAMPLE2_PRODUCT_LIMITS.imageBytesMax) {
        setMainError(
          `Still too large after crop (${Math.round(resized.byteLength / 1000)}KB). Try a smaller source.`,
        );
        return;
      }
      setMainPreview(resized.dataUrl);
      setMainChanged(true);
    } catch (err) {
      setMainError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setMainWorking(false);
    }
  }
  function clearMain() {
    setMainPreview(null);
    setMainChanged(true);
    if (mainInputRef.current) mainInputRef.current.value = '';
  }

  /** Thumbnails are sequentially filled — we insert the new picture at
   *  the first empty slot, so the public page's thumbnail row stays
   *  tidy. If all 4 are full, the picker is disabled. */
  async function handleThumbPick(file: File) {
    setThumbError(null);
    const firstEmpty = thumbPreviews.findIndex((t) => t === null);
    if (firstEmpty < 0) {
      setThumbError(`Up to ${THUMB_COUNT} thumbnails.`);
      return;
    }
    setThumbWorking(true);
    try {
      const resized = await resizeSample2Image(file, {
        mode: 'square',
        maxEdge: SAMPLE2_THUMB_IMAGE_EDGE,
      });
      if (resized.byteLength > SAMPLE2_PRODUCT_LIMITS.thumbnailBytesMax) {
        setThumbError(
          `Still too large after crop (${Math.round(resized.byteLength / 1000)}KB).`,
        );
        return;
      }
      setThumbPreviews((prev) => {
        const next = [...prev];
        next[firstEmpty] = resized.dataUrl;
        return next;
      });
      setThumbsChanged(true);
    } catch (err) {
      setThumbError(err instanceof Error ? err.message : 'Could not load image.');
    } finally {
      setThumbWorking(false);
      if (thumbInputRef.current) thumbInputRef.current.value = '';
    }
  }
  function removeThumb(index: number) {
    setThumbPreviews((prev) => {
      // Compact the array so the filled slots stay left-aligned.
      const compact = prev.filter((_, i) => i !== index);
      while (compact.length < THUMB_COUNT) compact.push(null);
      return compact.slice(0, THUMB_COUNT);
    });
    setThumbsChanged(true);
  }

  async function handleVideoPick(file: File) {
    setVideoError(null);
    setVideoWorking(true);
    try {
      const probed = await probeAndReadSample2Video(file);
      if (probed.byteLength > SAMPLE2_PRODUCT_LIMITS.videoBytesMax) {
        setVideoError(
          `Still too large (${Math.round(probed.byteLength / 1_000_000)}MB).`,
        );
        return;
      }
      setVideoPreview(probed.dataUrl);
      setVideoDuration(probed.durationSec);
      setVideoChanged(true);
    } catch (err) {
      setVideoError(err instanceof Error ? err.message : 'Could not load video.');
    } finally {
      setVideoWorking(false);
      if (videoInputRef.current) videoInputRef.current.value = '';
    }
  }
  function clearVideo() {
    setVideoPreview(null);
    setVideoDuration(null);
    setVideoChanged(true);
  }

  // ─── Step 2 validation (Basics + Category) ──────────────────────
  function validateStep2(): boolean {
    const parsed: Sample2ProductInput = {
      ...form,
      features: featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    };
    const allIssues = validateSample2ProductInput(parsed);
    const step2Issues = allIssues.filter((i) => STEP2_FIELDS.includes(i.field));
    if (step2Issues.length > 0) {
      setIssues((prev) => ({ ...prev, ...issuesToMap(step2Issues) }));
      setStatus('error');
      return false;
    }
    setIssues((prev) => {
      const next = { ...prev };
      for (const f of STEP2_FIELDS) delete next[f];
      return next;
    });
    setStatus('idle');
    return true;
  }

  // ─── Save ───────────────────────────────────────────────────────
  async function handleSave() {
    const parsed: Sample2ProductInput = {
      ...form,
      slug: slugTouched ? (form.slug ?? '').trim() : '',
      features: featuresText
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    };
    const found = validateSample2ProductInput(parsed);
    if (found.length > 0) {
      const map = issuesToMap(found);
      setIssues(map);
      if (found.some((i) => STEP2_FIELDS.includes(i.field))) setStep(2);
      setStatus('error');
      return;
    }
    setStatus('saving');
    try {
      const saved = saveSample2OwnerProduct(parsed, { originalSlug: editSlug });
      const store = getDefaultSample2ImageStore();

      // If the slug changed on an edit, migrate any existing media keys
      // we're not about to overwrite below.
      if (editSlug && editSlug !== saved.slug) {
        await migrateMediaKeys(store, editSlug, saved.slug, {
          main: originalHasImage && !mainChanged,
          thumbCount: thumbsChanged ? 0 : originalThumbCount,
          video: originalHasVideo && !videoChanged,
        });
      }

      // Main photo
      if (mainChanged) {
        if (mainPreview) {
          await store.put(mainImageKey(saved.slug), mainPreview);
          setSample2OwnerProductHasImage(saved.slug, true);
        } else {
          await store.delete(mainImageKey(saved.slug));
          setSample2OwnerProductHasImage(saved.slug, false);
        }
      }

      // Thumbnails — always rewrite the whole set on change.
      if (thumbsChanged) {
        for (let i = 0; i < THUMB_COUNT; i++) {
          await store.delete(thumbnailKey(saved.slug, i));
        }
        const filled = thumbPreviews.filter((t): t is string => !!t);
        for (let i = 0; i < filled.length; i++) {
          await store.put(thumbnailKey(saved.slug, i), filled[i]!);
        }
        setSample2OwnerProductThumbnails(saved.slug, filled.length);
      }

      // Video
      if (videoChanged) {
        if (videoPreview) {
          await store.put(videoKey(saved.slug), videoPreview);
          setSample2OwnerProductHasVideo(saved.slug, true);
        } else {
          await store.delete(videoKey(saved.slug));
          setSample2OwnerProductHasVideo(saved.slug, false);
        }
      }

      setIssues({});
      setStatus('saved');
      router.push('/link-page/sample-2/owner/products');
    } catch (err) {
      const list = (err as Error & { issues?: Sample2ProductValidationIssue[] }).issues;
      if (Array.isArray(list)) {
        setIssues(issuesToMap(list));
        if (list.some((i) => STEP2_FIELDS.includes(i.field))) setStep(2);
      }
      setStatus('error');
    }
  }

  async function handleDelete() {
    if (!editSlug) return;
    const store = getDefaultSample2ImageStore();
    await store.delete(mainImageKey(editSlug));
    for (let i = 0; i < THUMB_COUNT; i++) {
      await store.delete(thumbnailKey(editSlug, i));
    }
    await store.delete(videoKey(editSlug));
    deleteSample2OwnerProduct(editSlug);
    router.push('/link-page/sample-2/owner/products');
  }

  const title = `${editSlug ? 'Edit product' : 'Add product'} · ${step}/3`;

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-5 pt-5">
        <Sample2OwnerHeader
          eyebrow="Owner demo"
          title={title}
          backHref="/link-page/sample-2/owner/products"
        />

        {!notFound && hydrated && (
          <div className="flex items-center gap-2" aria-hidden="true">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={
                  'h-1.5 flex-1 rounded-full ' +
                  (step === n
                    ? 'bg-orange-400'
                    : step > n
                      ? 'bg-orange-400/60'
                      : 'bg-white/10')
                }
              />
            ))}
          </div>
        )}

        {notFound ? (
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/70 ring-1 ring-inset ring-white/10">
            That product no longer exists.
            <div className="mt-3">
              <Link
                href="/link-page/sample-2/owner/products"
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40"
              >
                Back to products
              </Link>
            </div>
          </div>
        ) : !hydrated ? (
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
            Loading…
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (step === 1) setStep(2);
              else if (step === 2) {
                if (validateStep2()) setStep(3);
              } else handleSave();
            }}
          >
            {step === 1 && (
              <>
                {/* ─── Main photo ──────────────────────────────── */}
                <Section title="Main photo">
                  <div className="flex gap-3">
                    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/50 ring-1 ring-inset ring-white/15">
                      {mainPreview ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img src={mainPreview} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="h-6 w-6 text-white/35">
                          <Sample2Icon k="package" />
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
                      <input
                        ref={mainInputRef}
                        type="file"
                        accept={SAMPLE2_IMAGE_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleMainPick(f);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => mainInputRef.current?.click()}
                        disabled={mainWorking}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 hover:bg-black/80 disabled:opacity-60"
                      >
                        <span className="h-3 w-3 text-orange-300">
                          <Sample2Icon k="package" />
                        </span>
                        {mainWorking ? 'Working…' : mainPreview ? 'Replace photo' : 'Upload photo'}
                      </button>
                      {mainPreview && (
                        <button
                          type="button"
                          onClick={clearMain}
                          className="self-start text-[10px] font-semibold text-red-300 hover:text-red-200"
                        >
                          Remove
                        </button>
                      )}
                      {mainError && (
                        <span className="text-[10px] text-rose-300">{mainError}</span>
                      )}
                    </div>
                  </div>
                  <p className="text-[9.5px] leading-snug text-white/45">
                    {SAMPLE2_IMAGE_ACCEPT_LABEL} · cropped square to {SAMPLE2_MAIN_IMAGE_EDGE}×{SAMPLE2_MAIN_IMAGE_EDGE}. Large images are auto-fitted.
                  </p>
                </Section>

                {/* ─── Thumbnails ──────────────────────────────── */}
                <Section title={`Extra photos (up to ${THUMB_COUNT})`}>
                  <div className="flex items-center gap-2">
                    {thumbPreviews.map((t, i) => (
                      <div
                        key={i}
                        className="relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-lg bg-black/50 ring-1 ring-inset ring-white/15"
                      >
                        {t ? (
                          <>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={t} alt="" className="h-full w-full object-cover" />
                            <button
                              type="button"
                              onClick={() => removeThumb(i)}
                              aria-label={`Remove extra photo ${i + 1}`}
                              className="absolute right-0.5 top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/80 text-red-300 ring-1 ring-inset ring-red-500/60 hover:text-red-200"
                            >
                              <span className="h-2.5 w-2.5">
                                <Sample2Icon k="trash" />
                              </span>
                            </button>
                          </>
                        ) : (
                          <span className="h-3.5 w-3.5 text-white/30">
                            <Sample2Icon k="package" />
                          </span>
                        )}
                      </div>
                    ))}
                    <input
                      ref={thumbInputRef}
                      type="file"
                      accept={SAMPLE2_IMAGE_ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleThumbPick(f);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => thumbInputRef.current?.click()}
                      disabled={
                        thumbWorking || thumbPreviews.every((t) => t !== null)
                      }
                      className="ml-auto inline-flex items-center justify-center gap-1 rounded-full bg-black/60 px-2.5 py-1 text-[10.5px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 hover:bg-black/80 disabled:opacity-40"
                    >
                      {thumbWorking ? '…' : '+ Add'}
                    </button>
                  </div>
                  {thumbError && (
                    <span className="text-[10px] text-rose-300">{thumbError}</span>
                  )}
                  <p className="text-[9.5px] leading-snug text-white/45">
                    {SAMPLE2_IMAGE_ACCEPT_LABEL} · cropped square to {SAMPLE2_THUMB_IMAGE_EDGE}×{SAMPLE2_THUMB_IMAGE_EDGE}.
                  </p>
                </Section>

                {/* ─── Video ───────────────────────────────────── */}
                <Section title={`Short video (≤ ${SAMPLE2_VIDEO_MAX_DURATION_SEC}s)`}>
                  <div className="flex gap-3">
                    <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black/50 ring-1 ring-inset ring-white/15">
                      {videoPreview ? (
                        <>
                          <video
                            src={videoPreview}
                            muted
                            playsInline
                            preload="metadata"
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute inset-0 flex items-center justify-center bg-black/30">
                            <span className="h-5 w-5 text-white/90">
                              <Sample2Icon k="arrowRight" />
                            </span>
                          </span>
                        </>
                      ) : (
                        <span className="h-6 w-6 text-white/35">
                          <Sample2Icon k="arrowRight" />
                        </span>
                      )}
                    </div>
                    <div className="flex min-w-0 flex-1 flex-col justify-center gap-1.5">
                      <input
                        ref={videoInputRef}
                        type="file"
                        accept={SAMPLE2_VIDEO_ACCEPT}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleVideoPick(f);
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => videoInputRef.current?.click()}
                        disabled={videoWorking}
                        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/60 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 hover:bg-black/80 disabled:opacity-60"
                      >
                        {videoWorking ? 'Working…' : videoPreview ? 'Replace video' : 'Upload video'}
                      </button>
                      {videoPreview && (
                        <>
                          <button
                            type="button"
                            onClick={clearVideo}
                            className="self-start text-[10px] font-semibold text-red-300 hover:text-red-200"
                          >
                            Remove
                          </button>
                          {videoDuration !== null && (
                            <span className="text-[9.5px] text-white/45">
                              {videoDuration.toFixed(1)}s
                            </span>
                          )}
                        </>
                      )}
                      {videoError && (
                        <span className="text-[10px] text-rose-300">{videoError}</span>
                      )}
                    </div>
                  </div>
                  <p className="text-[9.5px] leading-snug text-white/45">
                    {SAMPLE2_VIDEO_ACCEPT_LABEL} · up to {SAMPLE2_VIDEO_MAX_DURATION_SEC} seconds.
                  </p>
                </Section>

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40"
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                  }}
                >
                  Next · basics
                  <span className="h-3.5 w-3.5">
                    <Sample2Icon k="arrowRight" />
                  </span>
                </button>

                <Link
                  href="/link-page/sample-2/owner/products"
                  prefetch={false}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-4 py-1.5 text-[11px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
                >
                  Cancel
                </Link>
              </>
            )}

            {step === 2 && (
              <>
                <Section title="Basics">
                  <TextField
                    label="Name"
                    placeholder="Rigger Belt Mk II"
                    value={form.name}
                    setValue={(v) => update('name', v)}
                    max={SAMPLE2_PRODUCT_LIMITS.nameMax}
                    error={issues.name}
                  />
                  <TextField
                    label="Tagline"
                    placeholder="Built for riggers on tall work."
                    value={form.tagline}
                    setValue={(v) => update('tagline', v)}
                    max={SAMPLE2_PRODUCT_LIMITS.taglineMax}
                    error={issues.tagline}
                  />
                  <label className="flex flex-col gap-1">
                    <span className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/55">
                      <span>Price (£)</span>
                      <span className="text-white/35">
                        {form.priceMinor > 0 ? formatSample2Price(form.priceMinor) : '—'}
                      </span>
                    </span>
                    <input
                      type="number"
                      min={0.01}
                      step={0.01}
                      value={form.priceMinor === 0 ? '' : (form.priceMinor / 100).toFixed(2)}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (!raw) {
                          update('priceMinor', 0);
                          return;
                        }
                        const n = Number(raw);
                        if (Number.isFinite(n)) update('priceMinor', Math.round(n * 100));
                      }}
                      placeholder="99.99"
                      className={
                        'rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset transition-shadow focus:outline-none ' +
                        (issues.priceMinor
                          ? 'ring-rose-400/60 focus:ring-rose-400/80'
                          : 'ring-white/15 focus:ring-orange-400/60')
                      }
                    />
                    {issues.priceMinor && (
                      <span className="text-[10.5px] text-rose-300">{issues.priceMinor}</span>
                    )}
                  </label>
                </Section>

                <Section title="Category">
                  <Select
                    label="Department"
                    value={form.department ?? ''}
                    setValue={(v) => {
                      setForm((prev) => ({
                        ...prev,
                        department: v as DepartmentId | '',
                        categoryId: '',
                      }));
                      setStatus('idle');
                    }}
                    options={[
                      { value: '', label: 'Choose a department…' },
                      ...DEPARTMENTS.map((d) => ({ value: d.id, label: d.label })),
                    ]}
                    error={issues.department}
                  />
                  <Select
                    label="Sub-category"
                    value={form.categoryId ?? ''}
                    setValue={(v) => update('categoryId', v)}
                    options={[
                      {
                        value: '',
                        label: form.department ? 'Choose a sub-category…' : 'Pick a department first',
                      },
                      ...subCategories.map((c) => ({ value: c.id, label: c.label })),
                    ]}
                    disabled={!form.department}
                    error={issues.categoryId}
                  />
                </Section>

                {status === 'error' && (
                  <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/40">
                    Please fix the highlighted fields and try again.
                  </div>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40"
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                  }}
                >
                  Next · details
                  <span className="h-3.5 w-3.5">
                    <Sample2Icon k="arrowRight" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep(1);
                    setStatus('idle');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-4 py-1.5 text-[11px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
                >
                  <span className="h-3 w-3">
                    <Sample2Icon k="arrowLeft" />
                  </span>
                  Back · media
                </button>
              </>
            )}

            {step === 3 && (
              <>
                <Section title="Stock">
                  <Select
                    label="Availability"
                    value={form.stock}
                    setValue={(v) => update('stock', v as Sample2Stock)}
                    options={STOCK_OPTIONS}
                    error={issues.stock}
                  />
                </Section>

                <Section title="Public URL">
                  <TextField
                    label="Slug"
                    placeholder={derivedSlug || 'product'}
                    value={effectiveSlug}
                    setValue={(v) => {
                      setSlugTouched(true);
                      update('slug', v);
                    }}
                    max={SAMPLE2_PRODUCT_LIMITS.slugMax}
                    error={issues.slug}
                    hint={
                      slugTouched
                        ? 'Lowercase letters, numbers, single hyphens.'
                        : `Auto: ${derivedSlug || 'product'}`
                    }
                  />
                </Section>

                <Section title="Features">
                  <TextArea
                    label="One per line"
                    placeholder={'Reinforced loops\nPadded hip'}
                    value={featuresText}
                    setValue={(v) => {
                      setFeaturesText(v);
                      setStatus('idle');
                    }}
                    max={SAMPLE2_PRODUCT_LIMITS.featuresMax * (SAMPLE2_PRODUCT_LIMITS.featureMax + 1)}
                    rows={2}
                    error={issues.features}
                  />
                </Section>

                <Section title="Description">
                  <TextArea
                    label="About this product"
                    placeholder="A short description…"
                    value={form.description}
                    setValue={(v) => update('description', v)}
                    max={SAMPLE2_PRODUCT_LIMITS.descriptionMax}
                    rows={2}
                    error={issues.description}
                  />
                </Section>

                {status === 'error' && (
                  <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/40">
                    Please fix the highlighted fields and try again.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={status === 'saving'}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 disabled:opacity-60"
                  style={{
                    backgroundImage:
                      'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                  }}
                >
                  {status === 'saving' ? 'Saving…' : editSlug ? 'Save changes' : 'Add product'}
                  <span className="h-3.5 w-3.5">
                    <Sample2Icon k="check" />
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setStep(2);
                    setStatus('idle');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-4 py-1.5 text-[11px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
                >
                  <span className="h-3 w-3">
                    <Sample2Icon k="arrowLeft" />
                  </span>
                  Back · basics
                </button>

                {editSlug && (
                  <section className="mt-1 rounded-2xl bg-black/55 p-2 ring-1 ring-inset ring-red-900/40">
                    {!confirmDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(true)}
                        className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-red-300 hover:text-red-200"
                      >
                        <span className="h-3 w-3">
                          <Sample2Icon k="trash" />
                        </span>
                        Delete product
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={handleDelete}
                          className="inline-flex items-center gap-1 rounded-full bg-red-900/40 px-3 py-1 text-[10.5px] font-semibold text-red-200 ring-1 ring-inset ring-red-700/60 hover:bg-red-900/60"
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="text-[10.5px] font-semibold text-white/70 hover:text-white"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </section>
                )}
              </>
            )}
          </form>
        )}
      </div>
    </Sample2BackgroundLayer>
  );
}

/** Move media keys from `fromSlug` → `toSlug` for anything that has not
 *  been replaced in this save pass. Called when the owner changed the
 *  slug of an existing product. */
async function migrateMediaKeys(
  store: Sample2ImageStore,
  fromSlug: string,
  toSlug: string,
  carry: { main: boolean; thumbCount: number; video: boolean },
): Promise<void> {
  if (carry.main) {
    const prev = await store.get(mainImageKey(fromSlug));
    if (prev) {
      await store.put(mainImageKey(toSlug), prev);
      await store.delete(mainImageKey(fromSlug));
    }
  }
  for (let i = 0; i < carry.thumbCount; i++) {
    const prev = await store.get(thumbnailKey(fromSlug, i));
    if (prev) {
      await store.put(thumbnailKey(toSlug, i), prev);
      await store.delete(thumbnailKey(fromSlug, i));
    }
  }
  if (carry.video) {
    const prev = await store.get(videoKey(fromSlug));
    if (prev) {
      await store.put(videoKey(toSlug), prev);
      await store.delete(videoKey(fromSlug));
    }
  }
}

/* ─── Sub-components ─────────────────────────────────────────── */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-orange-300/90">
        {title}
      </div>
      {children}
    </section>
  );
}

function TextField({
  label,
  value,
  setValue,
  placeholder,
  type = 'text',
  max,
  error,
  hint,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  placeholder?: string;
  type?: string;
  max: number;
  error?: string;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        maxLength={max}
        className={
          'rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset transition-shadow focus:outline-none ' +
          (error
            ? 'ring-rose-400/60 focus:ring-rose-400/80'
            : 'ring-white/15 focus:ring-orange-400/60')
        }
      />
      {error ? (
        <span className="text-[10.5px] text-rose-300">{error}</span>
      ) : hint ? (
        <span className="text-[10px] text-white/45">{hint}</span>
      ) : null}
    </label>
  );
}

function TextArea({
  label,
  value,
  setValue,
  placeholder,
  max,
  rows = 3,
  error,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  placeholder?: string;
  max: number;
  rows?: number;
  error?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </span>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        maxLength={max}
        rows={rows}
        className={
          'resize-none rounded-xl bg-black/50 px-3 py-2 text-[12.5px] leading-snug text-white placeholder:text-white/30 ring-1 ring-inset transition-shadow focus:outline-none ' +
          (error
            ? 'ring-rose-400/60 focus:ring-rose-400/80'
            : 'ring-white/15 focus:ring-orange-400/60')
        }
      />
      {error && <span className="text-[10.5px] text-rose-300">{error}</span>}
    </label>
  );
}

function Select({
  label,
  value,
  setValue,
  options,
  error,
  disabled,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  error?: string;
  disabled?: boolean;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={disabled}
        className={
          'rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white ring-1 ring-inset transition-shadow focus:outline-none disabled:opacity-50 ' +
          (error
            ? 'ring-rose-400/60 focus:ring-rose-400/80'
            : 'ring-white/15 focus:ring-orange-400/60')
        }
      >
        {options.map((o) => (
          <option key={o.value} value={o.value} className="bg-neutral-900">
            {o.label}
          </option>
        ))}
      </select>
      {error && <span className="text-[10.5px] text-rose-300">{error}</span>}
    </label>
  );
}
