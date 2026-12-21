/**
 * NEX Banner Studio — geometry helpers.
 *
 * Pure functions. No React, no DOM. Works on normalised `Box` values
 * (0..1 in master-canvas space) and `Rect` values (0..1 in image-source
 * space).
 */

import type { Box } from './project';

export function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}

export function clampBox(b: Box): Box {
  // Clamp position so the box stays at least 2% visible on each edge.
  const minVisible = 0.02;
  const x = clamp(b.x, -b.w + minVisible, 1 - minVisible);
  const y = clamp(b.y, -b.h + minVisible, 1 - minVisible);
  return { x, y, w: Math.max(0.02, b.w), h: Math.max(0.02, b.h) };
}

/** Degrees → radians. */
export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/** Rotate a point (px, py) around (cx, cy) by `deg`. */
export function rotatePoint(px: number, py: number, cx: number, cy: number, deg: number) {
  const r = toRad(deg);
  const cos = Math.cos(r);
  const sin = Math.sin(r);
  const dx = px - cx;
  const dy = py - cy;
  return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
}

/** Axis-aligned bounding box (in 0..1 master space) of a rotated Box. */
export function aabbOfRotated(b: Box, rotationDeg: number): Box {
  if (rotationDeg === 0) return b;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const corners = [
    { x: b.x,         y: b.y },
    { x: b.x + b.w,   y: b.y },
    { x: b.x + b.w,   y: b.y + b.h },
    { x: b.x,         y: b.y + b.h },
  ].map((p) => rotatePoint(p.x, p.y, cx, cy, rotationDeg));
  const xs = corners.map((c) => c.x);
  const ys = corners.map((c) => c.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const maxX = Math.max(...xs);
  const maxY = Math.max(...ys);
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Does a 0..1 point fall inside a rotated box? */
export function pointInRotatedBox(x: number, y: number, b: Box, rotationDeg: number): boolean {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const p = rotatePoint(x, y, cx, cy, -rotationDeg);
  return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
}

/** Convert 0..1 master coords → pixel coords inside a renderer. */
export function toPx(n: number, basis: number): number {
  return n * basis;
}
export function fromPx(n: number, basis: number): number {
  return basis > 0 ? n / basis : 0;
}
