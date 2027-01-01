// Procedural canvas textures for the NEX City prototype street.
// Keeps the prototype zero-network-dependency and licence-safe: no external
// image assets are fetched.

import * as THREE from 'three';

function makeCanvas(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  return { canvas, ctx };
}

function toTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

export function asphaltTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512);
  ctx.fillStyle = '#2b2d30';
  ctx.fillRect(0, 0, 512, 512);
  // grain
  for (let i = 0; i < 4000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const shade = 32 + Math.floor(Math.random() * 40);
    ctx.fillStyle = `rgba(${shade},${shade + 2},${shade + 4},0.6)`;
    ctx.fillRect(x, y, 2, 2);
  }
  // cracks
  ctx.strokeStyle = 'rgba(15,15,18,0.4)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 25; i++) {
    ctx.beginPath();
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.moveTo(x, y);
    ctx.lineTo(x + (Math.random() - 0.5) * 60, y + (Math.random() - 0.5) * 60);
    ctx.stroke();
  }
  return toTexture(canvas, 20, 20);
}

export function roadStripeTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256);
  ctx.fillStyle = 'rgba(0,0,0,0)';
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = '#e8d07a';
  // dashed centre line along V axis
  for (let y = 0; y < 256; y += 48) {
    ctx.fillRect(120, y, 16, 28);
  }
  return toTexture(canvas, 1, 30);
}

export function pavementTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256);
  ctx.fillStyle = '#8c8a86';
  ctx.fillRect(0, 0, 256, 256);
  // slab grid 4x4
  ctx.strokeStyle = '#5a5855';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    ctx.beginPath();
    ctx.moveTo((i * 256) / 4, 0);
    ctx.lineTo((i * 256) / 4, 256);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, (i * 256) / 4);
    ctx.lineTo(256, (i * 256) / 4);
    ctx.stroke();
  }
  // slab noise
  for (let i = 0; i < 1500; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const shade = 120 + Math.floor(Math.random() * 30);
    ctx.fillStyle = `rgba(${shade},${shade - 4},${shade - 8},0.35)`;
    ctx.fillRect(x, y, 1, 1);
  }
  return toTexture(canvas, 6, 6);
}

/** Facade texture for the upper storeys of a building: brick-ish with window rows. */
export function facadeTexture(base: string, windowRows = 2, windowsPerRow = 6): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const { canvas, ctx } = (() => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const cx = c.getContext('2d');
    if (!cx) throw new Error('2d context unavailable');
    return { canvas: c, ctx: cx };
  })();

  // base wall colour
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // brick courses
  const courseH = 14;
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += courseH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    // alternating brick offsets
    const offset = (Math.floor(y / courseH) % 2) * 28;
    for (let x = offset; x < w; x += 56) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + courseH);
      ctx.stroke();
    }
  }

  // grain
  for (let i = 0; i < 1500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  // windows
  const winMarginX = 60;
  const winGapX = (w - winMarginX * 2) / windowsPerRow;
  const winMarginY = 40;
  const winGapY = (h - winMarginY * 2) / windowRows;
  const winW = winGapX * 0.55;
  const winH = winGapY * 0.65;
  for (let r = 0; r < windowRows; r++) {
    for (let c = 0; c < windowsPerRow; c++) {
      const cx = winMarginX + winGapX * (c + 0.5) - winW / 2;
      const cy = winMarginY + winGapY * (r + 0.5) - winH / 2;
      // frame
      ctx.fillStyle = '#1a1a1c';
      ctx.fillRect(cx - 3, cy - 3, winW + 6, winH + 6);
      // glass
      const gradient = ctx.createLinearGradient(cx, cy, cx + winW, cy + winH);
      gradient.addColorStop(0, '#8fb4c7');
      gradient.addColorStop(0.5, '#c6dae3');
      gradient.addColorStop(1, '#5a7888');
      ctx.fillStyle = gradient;
      ctx.fillRect(cx, cy, winW, winH);
      // muntin
      ctx.fillStyle = '#1a1a1c';
      ctx.fillRect(cx + winW / 2 - 1, cy, 2, winH);
      ctx.fillRect(cx, cy + winH / 2 - 1, winW, 2);
    }
  }

  return toTexture(canvas, 1, 1);
}

/** Shopfront face: large window with awning-coloured sign panel and door. */
export function shopfrontTexture(opts: {
  facade: string;
  accent: string;
  sign: string;
  signText: string;
}): THREE.CanvasTexture {
  const w = 1024;
  const h = 1024;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');

  // wall base
  ctx.fillStyle = opts.facade;
  ctx.fillRect(0, 0, w, h);

  // sign panel (top quarter)
  const signH = 160;
  ctx.fillStyle = opts.sign;
  ctx.fillRect(40, 30, w - 80, signH);
  // sign accent rail
  ctx.fillStyle = opts.accent;
  ctx.fillRect(40, 30 + signH, w - 80, 8);

  // sign text
  ctx.fillStyle = '#f7f1dd';
  ctx.font = 'bold 76px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(opts.signText, w / 2, 30 + signH / 2 - 6);
  // small "PROTOTYPE" tag under name
  ctx.font = '600 22px sans-serif';
  ctx.fillStyle = opts.accent;
  ctx.fillText('· PROTOTYPE DEMO ·', w / 2, 30 + signH / 2 + 46);

  // shop window (huge glass pane)
  const winTop = 30 + signH + 40;
  const winBottom = h - 90;
  const winLeft = 80;
  const winRight = w - 80;
  // dark frame
  ctx.fillStyle = '#141416';
  ctx.fillRect(winLeft - 12, winTop - 12, winRight - winLeft + 24, winBottom - winTop + 24);
  // glass gradient
  const glass = ctx.createLinearGradient(winLeft, winTop, winRight, winBottom);
  glass.addColorStop(0, '#9dc3d2');
  glass.addColorStop(0.35, '#dfecf0');
  glass.addColorStop(0.6, '#b9d2dc');
  glass.addColorStop(1, '#6a8797');
  ctx.fillStyle = glass;
  ctx.fillRect(winLeft, winTop, winRight - winLeft, winBottom - winTop);

  // reflection streaks
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 12;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(winLeft + 80 + i * 140, winTop + 20);
    ctx.lineTo(winLeft + 200 + i * 140, winBottom - 20);
    ctx.stroke();
  }

  // muntins (divides window into 4 panes)
  ctx.fillStyle = '#141416';
  ctx.fillRect((winLeft + winRight) / 2 - 3, winTop, 6, winBottom - winTop);
  ctx.fillRect(winLeft, (winTop + winBottom) / 2 - 3, winRight - winLeft, 6);

  // door (right half, lower)
  const doorW = 140;
  const doorH = 260;
  const doorX = winRight - doorW - 20;
  const doorY = winBottom - doorH;
  ctx.fillStyle = opts.accent;
  ctx.fillRect(doorX - 8, doorY - 8, doorW + 16, doorH + 16);
  ctx.fillStyle = '#1a1a1c';
  ctx.fillRect(doorX, doorY, doorW, doorH);
  // door glass
  const doorGlass = ctx.createLinearGradient(doorX, doorY, doorX + doorW, doorY + doorH);
  doorGlass.addColorStop(0, '#a6c7d2');
  doorGlass.addColorStop(1, '#5e7786');
  ctx.fillStyle = doorGlass;
  ctx.fillRect(doorX + 14, doorY + 14, doorW - 28, doorH * 0.55);
  // handle
  ctx.fillStyle = '#d8c26a';
  ctx.fillRect(doorX + doorW - 30, doorY + doorH * 0.6, 8, 32);

  // awning band (decorative under sign)
  ctx.fillStyle = opts.accent;
  ctx.fillRect(40, winTop - 30, w - 80, 18);

  // product display hints behind glass (abstract stacked forms)
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = '#3a2418';
  ctx.fillRect(winLeft + 60, winBottom - 150, 90, 100);
  ctx.fillRect(winLeft + 180, winBottom - 120, 80, 70);
  ctx.fillStyle = opts.accent;
  ctx.fillRect(winLeft + 300, winBottom - 180, 70, 130);
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

/** Simple plain facade side texture (same as facade but without windows). */
export function plainWallTexture(base: string): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }
  const courseH = 14;
  ctx.strokeStyle = 'rgba(0,0,0,0.12)';
  ctx.lineWidth = 1;
  for (let y = 0; y < 256; y += courseH) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  return toTexture(canvas, 4, 3);
}
