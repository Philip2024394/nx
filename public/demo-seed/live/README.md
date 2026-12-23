# NEX Live — demonstration media

This folder is a placeholder for demonstration-only assets served from
`/demo-seed/live/*`.

## Current state

Live photo posts use existing assets in `/public` (avatars, wallpapers,
landing-shop photos). Live text posts use coloured gradient backgrounds
with no image/video.

## Video posts

Video posts in the demo registry (`src/lib/live/demo/registry.ts`)
currently reference three external Creative Commons sources:

- `https://storage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4`
- `https://storage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4`
- `https://storage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4`

Source: Blender Foundation's Open Movies project. Hosted on Google's
public `gtv-videos-bucket` for 10+ years as the canonical web-demo
videos. All three are **CC-BY 3.0** — attribution is to the Blender
Foundation.

These are not NEX-hosted content and not a NEX runtime dependency —
they are URL references used only when `NEX_LIVE_DEMO=1`.

## Owner swap path

To swap any demo video for owner-supplied content, drop MP4 files into
`public/demo-seed/live/videos/` and update the three `VIDEO_*` constants
in `src/lib/live/demo/registry.ts` to point at `/demo-seed/live/videos/<name>.mp4`.

## Isolation

- These assets are visible only when `NEX_LIVE_DEMO=1`.
- Demo creator identities live in `src/lib/live/demo/registry.ts` and
  are never inserted into `data/store.json`.
