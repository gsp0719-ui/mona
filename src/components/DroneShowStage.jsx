import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Eye, ArrowRight, RotateCcw, Pause, Play } from 'lucide-react';

// Timeline constants matching SGB/drone_show (1).py
const T_LAUNCH = 3.2;
const T_VORTEX_END = 6.6;
const T_SPHERE_START = 6.6;
const T_SPHERE_FORMED = 9.6;
const T_SPHERE_END = 13.6;
const T_FACE_START = 13.6;
const T_FACE_FORMED = 18.2;
const PORTRAIT_HOLD_SEC = 5.0;
const FIREWORK_START = 7.0;
const CAM_D = 2.3;

const WARM = [1.0, 0.85, 0.72];
const FW_PALETTE = [
  [255, 90, 160],
  [255, 210, 80],
  [90, 255, 160],
  [80, 200, 255],
  [190, 110, 255],
  [255, 140, 60],
  [255, 255, 255],
];

function sstep(x) {
  const c = x < 0 ? 0 : x > 1 ? 1 : x;
  return c * c * c * (c * (c * 6 - 15) + 10);
}

// Deterministic seeded PRNG (mulberry32)
function createRng(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randNorm(rng) {
  const u1 = Math.max(1e-6, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function hsvToRgb(h, s, v) {
  const h6 = (((h % 1) + 1) % 1) * 6;
  const i = Math.floor(h6) % 6;
  const f = h6 - Math.floor(h6);
  const p = v * (1 - s);
  const q = v * (1 - s * f);
  const t = v * (1 - s * (1 - f));
  switch (i) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

function percentile(arr, p) {
  const copy = Float32Array.from(arr);
  copy.sort();
  const idx = Math.min(copy.length - 1, Math.max(0, Math.floor((p / 100) * (copy.length - 1))));
  return copy[idx];
}

function hexLattice(w, h, s) {
  const dy = s * 0.8660254;
  const nj = Math.floor(h / dy) + 1;
  const ni = Math.floor(w / s) + 2;
  const xs = [];
  const ys = [];
  const iis = [];
  const jjs = [];
  for (let j = 0; j < nj; j++) {
    const y = j * dy;
    if (y >= h - 1) continue;
    const xOff = (j % 2) * s * 0.5;
    for (let i = 0; i < ni; i++) {
      const x = i * s + xOff;
      if (x >= w - 1) continue;
      xs.push(x);
      ys.push(y);
      iis.push(i);
      jjs.push(j);
    }
  }
  return { xs, ys, iis, jjs };
}

function buildPortraitFromImage(img, targetN, isWide) {
  // Trim upper sky only for tall portrait photos; keep full frame for close-up landscape selfies
  const isTall = img.height > img.width * 1.15;
  const cropY = isTall ? Math.round(img.height * 0.25) : 0;
  const cropW = img.width;
  const cropH = Math.max(32, img.height - cropY);

  const maxDim = 420;
  const scale = Math.min(1, maxDim / Math.max(cropW, cropH));
  const w = Math.max(32, Math.round(cropW * scale));
  const h = Math.max(32, Math.round(cropH * scale));

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d', { willReadFrequently: true });
  octx.drawImage(img, 0, cropY, cropW, cropH, 0, 0, w, h);
  const data = octx.getImageData(0, 0, w, h).data;

  const size = w * h;
  const lum = new Float32Array(size);
  const skin = new Float32Array(size);
  const skyMask = new Float32Array(size);
  const alpha = new Float32Array(size);
  const rgb = new Float32Array(size * 3);

  for (let y = 0; y < h; y++) {
    const ny = y / h;
    const fyTop = Math.min(1, y / Math.max(1, h * 0.05));
    const fyBot = Math.min(1, (h - 1 - y) / Math.max(1, h * 0.05));
    for (let x = 0; x < w; x++) {
      const nx = x / w;
      const idx = y * w + x;
      const p = idx * 4;
      const r = data[p] / 255;
      const g = data[p + 1] / 255;
      const b = data[p + 2] / 255;
      rgb[idx * 3] = r;
      rgb[idx * 3 + 1] = g;
      rgb[idx * 3 + 2] = b;

      const baseLum = 0.299 * r + 0.587 * g + 0.114 * b;
      const isSkin =
        Math.max(0, Math.min(1, (r - g * 1.03) * 6.0)) *
        Math.max(0, Math.min(1, (r - b * 1.12) * 5.0)) *
        Math.max(0, Math.min(1, (baseLum - 0.12) * 4.0));
      skin[idx] = isSkin;

      // For tall standing photo, suppress foliage/sky & smooth bokeh; for landscape selfie, only trim upper-right sky
      if (isTall) {
        const fSky =
          Math.max(
            0,
            Math.min(1, Math.max((g - r * 0.92) * 2.8, (b - r * 0.88) * 2.8))
          ) *
          (1 - isSkin);
        skyMask[idx] = fSky;
      } else {
        const upperRight =
          Math.max(0, Math.min(1, (nx - 0.65) / 0.15)) *
          Math.max(0, Math.min(1, (0.50 - ny) / 0.15));
        skyMask[idx] =
          upperRight * Math.max(0, Math.min(1, (baseLum - 0.45) * 3.0)) * (1 - isSkin);
      }

      lum[idx] = Math.min(1, baseLum * (1 + 0.18 * isSkin));

      const fxL = Math.min(1, x / Math.max(1, w * 0.04));
      const fxR = Math.min(1, (w - 1 - x) / Math.max(1, w * 0.04));
      // Soft portrait vignette centered around the couple
      const odx = (nx - (isTall ? 0.51 : 0.46)) / (isTall ? 0.50 : 0.52);
      const ody = (ny - (isTall ? 0.57 : 0.52)) / (isTall ? 0.47 : 0.50);
      const oval = 1 - Math.min(1, Math.max(0, (Math.hypot(odx, ody) - 0.80) / 0.26));
      alpha[idx] = Math.sqrt(fyTop * fyBot * fxL * fxR) * oval;
    }
  }

  const lo = percentile(lum, 2);
  const hi = percentile(lum, 98);
  const span = Math.max(hi - lo, 1e-3);
  const toneNorm = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    toneNorm[i] = Math.min(1, Math.max(0, (lum[i] - lo) / span));
  }

  // Local contrast + Sobel edges
  const blur = new Float32Array(size);
  const rad = Math.max(2, Math.round(Math.max(w, h) / 60));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let sum = 0;
      let cnt = 0;
      const x0 = Math.max(0, x - rad);
      const x1 = Math.min(w - 1, x + rad);
      const y0 = Math.max(0, y - rad);
      const y1 = Math.min(h - 1, y + rad);
      for (let yy = y0; yy <= y1; yy += 2) {
        for (let xx = x0; xx <= x1; xx += 2) {
          sum += toneNorm[yy * w + xx];
          cnt++;
        }
      }
      blur[y * w + x] = sum / Math.max(1, cnt);
    }
  }

  const edge = new Float32Array(size);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const xm = Math.max(0, x - 1);
      const xp = Math.min(w - 1, x + 1);
      const ym = Math.max(0, y - 1);
      const yp = Math.min(h - 1, y + 1);
      const gx =
        -toneNorm[ym * w + xm] + toneNorm[ym * w + xp]
        - 2 * toneNorm[y * w + xm] + 2 * toneNorm[y * w + xp]
        - toneNorm[yp * w + xm] + toneNorm[yp * w + xp];
      const gy =
        -toneNorm[ym * w + xm] - 2 * toneNorm[ym * w + x] - toneNorm[ym * w + xp]
        + toneNorm[yp * w + xm] + 2 * toneNorm[yp * w + x] + toneNorm[yp * w + xp];
      edge[y * w + x] = Math.hypot(gx, gy);
    }
  }

  const edgeP96 = Math.max(percentile(edge, 96), 1e-3);
  const tone = new Float32Array(size);
  const imp = new Float32Array(size);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const e = Math.min(1, edge[i] / edgeP96);
      const localC = toneNorm[i] - blur[i];

      const isBrightBg = isTall
        ? Math.max(0, Math.min(1, (lum[i] - 0.26) * 3.2)) *
          (1 - skin[i]) *
          (1 - Math.min(1, e * 2.2))
        : 0;
      const bgSuppress = Math.min(0.95, Math.max(isBrightBg * 0.94, skyMask[i] * 0.92));
      alpha[i] *= 1 - bgSuppress;

      // Lift dark hair & shadows gently so outfits & faces pop cleanly
      const darkFill =
        Math.max(0, Math.min(isTall ? 0.36 : 0.28, (0.28 - lum[i]) * 1.4)) * (1 - bgSuppress);
      const t =
        Math.pow(toneNorm[i], 0.76) * (1 + 0.28 * skin[i]) +
        1.0 * localC +
        0.40 * e +
        darkFill;
      tone[i] = Math.min(1, Math.max(0, t * (1 - 0.65 * bgSuppress)));
      imp[i] = Math.min(1, Math.max(0, tone[i] * 0.70 + e * 0.40 + skin[i] * 0.24));
    }
  }
  const thr = percentile(imp, 16);

  const keepFor = (s) => {
    const { xs, ys, iis, jjs } = hexLattice(w, h, s);
    const out = [];
    for (let k = 0; k < xs.length; k++) {
      const xi = xs[k] | 0;
      const yi = ys[k] | 0;
      const idx = yi * w + xi;
      const av = alpha[idx];
      if (av <= 0.16) continue;
      const ign = (52.9829189 * ((0.06711056 * iis[k] + 0.00583715 * jjs[k]) % 1.0)) % 1.0;
      if (imp[idx] + (ign - 0.5) * 0.26 > thr) {
        out.push({
          X: xs[k],
          Y: ys[k],
          tv: tone[idx],
          av,
          r: rgb[idx * 3],
          g: rgb[idx * 3 + 1],
          b: rgb[idx * 3 + 2],
        });
      }
    }
    return out;
  };

  let loS = 1.0;
  let hiS = Math.max(w, h);
  for (let iter = 0; iter < 24; iter++) {
    const mid = (loS + hiS) / 2;
    if (keepFor(mid).length > targetN) {
      loS = mid;
    } else {
      hiS = mid;
    }
  }
  let ptsRaw = keepFor(hiS);
  if (ptsRaw.length === 0) ptsRaw = keepFor(1.0);

  const PH = 1.08;
  const maxW = isWide ? 1.18 : 0.86;
  const sc = Math.min(PH / h, maxW / w);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const rawCoords = ptsRaw.map((p) => {
    const x = (p.X - w / 2) * sc;
    const y = -(p.Y - h / 2) * sc;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    return { x, y, ...p };
  });

  const cx = (maxX + minX) / 2;
  const cy = (maxY + minY) / 2;
  let absMaxX = 1e-3;
  let absMaxY = 1e-3;
  for (const p of rawCoords) {
    p.x -= cx;
    p.y = p.y - cy + 0.05;
    if (Math.abs(p.x) > absMaxX) absMaxX = Math.abs(p.x);
    if (Math.abs(p.y) > absMaxY) absMaxY = Math.abs(p.y);
  }

  return {
    spacing: hiS * sc,
    minY: minY - cy + 0.05,
    points: rawCoords.map((p) => {
      const rx = p.x / absMaxX;
      const ry = p.y / absMaxY;
      const z = -(0.11 * Math.sqrt(Math.max(0, 1 - 0.55 * rx * rx - 0.35 * ry * ry)) + 0.035 * p.tv);

      const cmax = Math.max(p.r, p.g, p.b, 0.35);
      const pr = 0.84 * (p.r / cmax) + 0.16 * WARM[0];
      const pg = 0.84 * (p.g / cmax) + 0.16 * WARM[1];
      const pb = 0.84 * (p.b / cmax) + 0.16 * WARM[2];

      const bri = (0.16 + 0.84 * Math.pow(Math.min(1, Math.max(0, p.tv)), 1.1)) * Math.min(1, p.av / 0.6);

      return {
        x: p.x,
        y: p.y,
        z,
        warm: WARM,
        photo: [pr, pg, pb],
        bri,
      };
    }),
  };
}

function buildTextDrones(text, spacing, yCenter, maxW = 1.08, height = 0.078) {
  const c = document.createElement('canvas');
  c.width = 3000;
  c.height = 300;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#fff';
  ctx.font = '700 120px "Playfair Display", Georgia, sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(text, 30, 40);

  const imgData = ctx.getImageData(0, 0, c.width, c.height).data;
  let minX = c.width, minY = c.height, maxX = 0, maxY = 0;
  for (let y = 0; y < c.height; y++) {
    for (let x = 0; x < c.width; x++) {
      if (imgData[(y * c.width + x) * 4] > 127) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX <= minX || maxY <= minY) return [];

  const tw = maxX - minX + 1;
  const th = maxY - minY + 1;
  const sc = Math.min(height / th, maxW / tw);
  const { xs, ys } = hexLattice(tw, th, Math.max(2, (spacing * 0.85) / sc));

  const out = [];
  for (let k = 0; k < xs.length; k++) {
    const px = minX + (xs[k] | 0);
    const py = minY + (ys[k] | 0);
    if (imgData[(py * c.width + px) * 4] > 127) {
      out.push({
        x: (xs[k] - tw / 2) * sc,
        y: -(ys[k] - th / 2) * sc + yCenter,
        z: -0.02,
        warm: [0.95, 0.82, 1.0],
        photo: [0.95, 0.82, 1.0],
        bri: 0.95,
      });
    }
  }
  return out;
}

export default function DroneShowStage({ onEnterNext, onSkip }) {
  const canvasRef = useRef(null);
  const [portraitHoldLeft, setPortraitHoldLeft] = useState(null);
  const [isPaused, setIsPaused] = useState(false);
  const [phaseLabel, setPhaseLabel] = useState('Drones Launching...');
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [restartTick, setRestartTick] = useState(0);

  const pausedRef = useRef(false);
  const colorModeRef = useRef('photo');
  const simTimeRef = useRef(0);
  const autoTriggeredRef = useRef(false);

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  const handleProceed = () => {
    if (isTransitioning) return;
    autoTriggeredRef.current = true;
    setIsTransitioning(true);
    setTimeout(() => {
      onEnterNext();
    }, 800);
  };

  const handleProceedRef = useRef(handleProceed);
  handleProceedRef.current = handleProceed;

  const handleSkip = () => {
    if (isTransitioning) return;
    autoTriggeredRef.current = true;
    setIsTransitioning(true);
    setTimeout(() => {
      if (onSkip) onSkip();
      else onEnterNext();
    }, 400);
  };

  const handleRestart = () => {
    simTimeRef.current = 0;
    autoTriggeredRef.current = false;
    setPortraitHoldLeft(null);
    setIsPaused(false);
    setRestartTick((t) => t + 1);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    let animId = null;
    let isMounted = true;
    let cleanupResize = null;

    const img = new Image();
    img.src = './drone-photo.jpeg';

    img.onload = () => {
      if (!isMounted) return;

      let W = (canvas.width = window.innerWidth);
      let H = (canvas.height = window.innerHeight);

      // Offscreen buffers for sky+skyline, drone trails, and firework trails
      const bgCanvas = document.createElement('canvas');
      const trailCanvas = document.createElement('canvas');
      const fwCanvas = document.createElement('canvas');
      let bgCtx = bgCanvas.getContext('2d');
      let trailCtx = trailCanvas.getContext('2d');
      let fwCtx = fwCanvas.getContext('2d');

      const rng = createRng(7);
      const isMobile = W < 640;
      const targetDrones = isMobile ? 5200 : 8600;
      const built = buildPortraitFromImage(img, targetDrones, W > H);
      const textPts = buildTextDrones(
        'Happy Birthday Bharat(BABY)',
        built.spacing,
        built.minY - 0.085,
        isMobile ? 0.86 : 1.08,
        isMobile ? 0.068 : 0.08
      );

      let pts = built.points.concat(textPts);
      const N = pts.length;

      // Sort portrait points by horizontal bands so sphere -> portrait morph sweeps cleanly
      let pMinY = Infinity, pMaxY = -Infinity;
      for (const p of pts) {
        if (p.y < pMinY) pMinY = p.y;
        if (p.y > pMaxY) pMaxY = p.y;
      }
      const nb = Math.max(20, Math.floor(Math.sqrt(N) * 0.8));
      const ySpan = Math.max(1e-6, pMaxY - pMinY);
      pts.sort((a, b) => {
        const ba = Math.floor(((pMaxY - a.y) / ySpan) * (nb - 1e-3));
        const bb = Math.floor(((pMaxY - b.y) / ySpan) * (nb - 1e-3));
        return ba !== bb ? ba - bb : a.x - b.x;
      });

      // Fibonacci sphere paired in matching band order
      const sphRaw = [];
      for (let i = 0; i < N; i++) {
        const idx = i + 0.5;
        const phi = Math.acos(1 - (2 * idx) / N);
        const th = Math.PI * (1 + Math.sqrt(5)) * idx;
        const sx = Math.sin(phi) * Math.cos(th);
        const sy = Math.cos(phi);
        const sz = Math.sin(phi) * Math.sin(th);
        const band = Math.floor(((1 - sy) / 2) * (nb - 1e-3));
        const az = Math.atan2(sx, sz);
        sphRaw.push({ x: sx, y: sy, z: sz, band, az });
      }
      sphRaw.sort((a, b) => (a.band !== b.band ? a.band - b.band : a.az - b.az));

      // Precompute drone motion arrays (typed arrays for 60fps performance)
      const faceX = new Float32Array(N);
      const faceY = new Float32Array(N);
      const faceZ = new Float32Array(N);
      const warmR = new Float32Array(N);
      const warmG = new Float32Array(N);
      const warmB = new Float32Array(N);
      const phoR = new Float32Array(N);
      const phoG = new Float32Array(N);
      const phoB = new Float32Array(N);
      const faceBri = new Float32Array(N);

      const sphX = new Float32Array(N);
      const sphY = new Float32Array(N);
      const sphZ = new Float32Array(N);

      const gndX = new Float32Array(N);
      const gndY = new Float32Array(N);
      const gndZ = new Float32Array(N);

      const vR = new Float32Array(N);
      const vTh = new Float32Array(N);
      const vY = new Float32Array(N);
      const phase = new Float32Array(N);

      const delayLaunch = new Float32Array(N);
      const delaySphere = new Float32Array(N);
      const delayFace = new Float32Array(N);

      const arcLX = new Float32Array(N), arcLY = new Float32Array(N), arcLZ = new Float32Array(N);
      const arcSX = new Float32Array(N), arcSY = new Float32Array(N), arcSZ = new Float32Array(N);
      const arcFX = new Float32Array(N), arcFY = new Float32Array(N), arcFZ = new Float32Array(N);

      const swarmR = new Float32Array(N);
      const swarmG = new Float32Array(N);
      const swarmB = new Float32Array(N);

      for (let i = 0; i < N; i++) {
        const p = pts[i];
        faceX[i] = p.x;
        faceY[i] = p.y;
        faceZ[i] = p.z;
        warmR[i] = p.warm[0];
        warmG[i] = p.warm[1];
        warmB[i] = p.warm[2];
        phoR[i] = p.photo[0];
        phoG[i] = p.photo[1];
        phoB[i] = p.photo[2];
        faceBri[i] = p.bri;

        sphX[i] = sphRaw[i].x;
        sphY[i] = sphRaw[i].y;
        sphZ[i] = sphRaw[i].z;

        gndX[i] = rng() - 0.5;
        gndY[i] = -0.8 + rng() * 0.02;
        gndZ[i] = rng() * 0.75 - 0.25;

        let dx = randNorm(rng);
        let dy = randNorm(rng);
        let dz = randNorm(rng);
        const len = Math.max(1e-5, Math.hypot(dx, dy, dz));
        const radScale = Math.cbrt(rng());
        const vx = (dx / len) * radScale * 0.52;
        const vy = (dy / len) * radScale * 0.50;
        const vz = (dz / len) * radScale * 0.36;
        vR[i] = Math.hypot(vx, vz);
        vTh[i] = Math.atan2(vz, vx);
        vY[i] = vy;
        phase[i] = rng() * Math.PI * 2;

        delayLaunch[i] = rng();
        delaySphere[i] = rng();
        const ynorm = (pMaxY - p.y) / ySpan;
        delayFace[i] = 0.72 * ynorm + 0.28 * rng();

        arcLX[i] = randNorm(rng) * 0.05;
        arcLY[i] = randNorm(rng) * 0.05;
        arcLZ[i] = randNorm(rng) * 0.05;

        arcSX[i] = randNorm(rng) * 0.18;
        arcSY[i] = randNorm(rng) * 0.18;
        arcSZ[i] = randNorm(rng) * 0.18;

        arcFX[i] = randNorm(rng) * 0.22;
        arcFY[i] = randNorm(rng) * 0.22;
        arcFZ[i] = randNorm(rng) * 0.22;

        const [sr, sg, sb] = rng() < 0.4 ? [0.8, 0.9, 1.0] : hsvToRgb(rng(), 0.38, 1.0);
        swarmR[i] = sr;
        swarmG[i] = sg;
        swarmB[i] = sb;
      }

      // Stars & Fireworks state
      let stars = [];
      let fireworks = [];
      let nextFireworkT = FIREWORK_START;
      let skylineBuildings = [];

      const rebuildEnvironment = () => {
        W = canvas.width = window.innerWidth;
        H = canvas.height = window.innerHeight;
        bgCanvas.width = W;
        bgCanvas.height = H;
        trailCanvas.width = W;
        trailCanvas.height = H;
        fwCanvas.width = W;
        fwCanvas.height = H;

        // Paint night sky gradient + vignette onto bgCanvas
        const grad = bgCtx.createLinearGradient(0, 0, 0, H);
        grad.addColorStop(0, 'rgb(3, 4, 12)');
        grad.addColorStop(0.6, 'rgb(8, 7, 24)');
        grad.addColorStop(1, 'rgb(34, 14, 58)');
        bgCtx.fillStyle = grad;
        bgCtx.fillRect(0, 0, W, H);

        const vig = bgCtx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72);
        vig.addColorStop(0, 'rgba(0,0,0,0)');
        vig.addColorStop(1, 'rgba(0,0,0,0.42)');
        bgCtx.fillStyle = vig;
        bgCtx.fillRect(0, 0, W, H);

        // Build city skyline
        skylineBuildings = [];
        const bRng = createRng(99);
        let x = 0;
        const base = Math.floor(H * 0.965);
        while (x < W) {
          const bw = Math.floor((0.035 + bRng() * 0.055) * W);
          const bh = Math.floor((0.014 + bRng() * 0.045) * H);
          const windows = [];
          const stepY = Math.max(6, Math.floor(H * 0.008));
          const stepX = Math.max(6, Math.floor(W * 0.012));
          for (let wy = base - bh + 5; wy < base - 3; wy += stepY) {
            for (let wx = x + 4; wx < x + bw - 4; wx += stepX) {
              if (bRng() < 0.14) {
                windows.push({ wx, wy, sz: Math.max(1.2, W / 380) });
              }
            }
          }
          skylineBuildings.push({ x, y: base - bh, bw, bh: H - base + bh, windows });
          x += bw + Math.floor(bRng() * 0.01 * W);
        }

        // Stars
        const nStars = Math.min(260, Math.floor((W * H) / 4800));
        stars = [];
        for (let i = 0; i < nStars; i++) {
          stars.push({
            x: 2 + bRng() * (W - 4),
            y: 2 + bRng() * (H * 0.76),
            b: 35 + bRng() * 115,
            t: bRng() * Math.PI * 2,
          });
        }
      };

      rebuildEnvironment();
      window.addEventListener('resize', rebuildEnvironment);

      const spawnFirework = (cx, cy) => {
        const U = Math.min(W, H * 0.64);
        const kinds = ['peony', 'ring', 'willow', 'peony'];
        const kind = kinds[Math.floor(Math.random() * kinds.length)];
        const col = FW_PALETTE[Math.floor(Math.random() * (FW_PALETTE.length - 1))];
        const s0 = U * (0.17 + Math.random() * 0.09);

        if (kind === 'ring') {
          const n = 90;
          const tilt = 0.35 + Math.random() * 0.65;
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2;
            fireworks.push({
              x: cx, y: cy,
              vx: Math.cos(a) * s0,
              vy: Math.sin(a) * s0 * tilt,
              life: 1.5, maxlife: 1.5,
              g: U * 0.05,
              r: col[0], gr: col[1], b: col[2],
            });
          }
        } else if (kind === 'willow') {
          const n = 130;
          for (let k = 0; k < n; k++) {
            const a = Math.random() * Math.PI * 2;
            const sp = s0 * (0.3 + Math.random() * 0.7);
            const life = 2.2 + Math.random() * 1.2;
            fireworks.push({
              x: cx, y: cy,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              life, maxlife: life,
              g: U * 0.16,
              r: 255, gr: 199, b: 89,
            });
          }
        } else {
          const n = 170;
          for (let k = 0; k < n; k++) {
            const a = Math.random() * Math.PI * 2;
            const sp = s0 * (0.82 + Math.random() * 0.18);
            const life = 1.4 + Math.random() * 0.7;
            const whiteSpark = Math.random() < 0.25;
            fireworks.push({
              x: cx, y: cy,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              life, maxlife: life,
              g: U * 0.07,
              r: whiteSpark ? 255 : col[0],
              gr: whiteSpark ? 255 : col[1],
              b: whiteSpark ? 255 : col[2],
            });
          }
        }
      };

      let lastTs = performance.now();
      let lastLabel = '';
      let lastHoldRem = null;

      const loop = (now) => {
        if (!isMounted) return;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
        lastTs = now;

        if (!pausedRef.current) {
          simTimeRef.current += dt;
        }
        const t = simTimeRef.current;

        // Update Phase HUD label cleanly
        let nextLabel = 'Drones Launching...';
        if (t >= T_LAUNCH && t < T_SPHERE_START) nextLabel = 'Cosmic Vortex';
        else if (t >= T_SPHERE_START && t < T_SPHERE_END) nextLabel = 'Forming Celestial Sphere';
        else if (t >= T_SPHERE_END && t < T_FACE_FORMED) nextLabel = 'Revealing Portrait...';
        else if (t >= T_FACE_FORMED) nextLabel = 'Written in the Stars ✨';
        if (nextLabel !== lastLabel) {
          lastLabel = nextLabel;
          setPhaseLabel(nextLabel);
        }

        // Hold formed portrait for 5 seconds, then auto-advance to 2nd stage
        if (t >= T_FACE_FORMED) {
          const rem = Math.max(0, Math.ceil(T_FACE_FORMED + PORTRAIT_HOLD_SEC - t));
          if (rem !== lastHoldRem) {
            lastHoldRem = rem;
            setPortraitHoldLeft(rem);
          }
          if (t >= T_FACE_FORMED + PORTRAIT_HOLD_SEC && !autoTriggeredRef.current) {
            autoTriggeredRef.current = true;
            handleProceedRef.current();
          }
        } else if (lastHoldRem !== null) {
          lastHoldRem = null;
          setPortraitHoldLeft(null);
        }

        const U = Math.min(W, H * 0.64);
        const dotR = Math.max(1.15, (U / 720) * 1.65);

        // Fade trails smoothly
        trailCtx.globalCompositeOperation = 'destination-out';
        trailCtx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        trailCtx.fillRect(0, 0, W, H);
        trailCtx.globalCompositeOperation = 'lighter';

        fwCtx.globalCompositeOperation = 'destination-out';
        fwCtx.fillStyle = 'rgba(0, 0, 0, 0.14)';
        fwCtx.fillRect(0, 0, W, H);
        fwCtx.globalCompositeOperation = 'lighter';

        // Camera sway
        const sway = sstep((t - T_FACE_START - 1.5) / 4.0);
        const yaw = 0.17 * Math.sin(0.55 * (t - T_FACE_START)) * sway + 0.05 * Math.sin(0.4 * t);
        const pitch = 0.04 * Math.sin(0.43 * t) * sway;
        const cy_ = Math.cos(yaw), sy_ = Math.sin(yaw);
        const cp_ = Math.cos(pitch), sp_ = Math.sin(pitch);

        // Sphere rotation constants
        const sphR = 0.355 * (1 + 0.012 * Math.sin(2.2 * t));
        const sa = 0.75 * t, stl = 0.32;
        const ca = Math.cos(sa), ssa = Math.sin(sa);
        const ct = Math.cos(stl), st = Math.sin(stl);

        // Vortex center offset
        const vcx = 0.12 * Math.sin(0.5 * t);
        const vcy = 0.06 * Math.sin(0.37 * t) + 0.02;

        // Color blend weights
        const ww = sstep((t - 7.5) / 2.5);
        const tw = sstep((t - T_FACE_START - 1.0) / (T_FACE_FORMED - T_FACE_START));
        const launchFade = Math.min(1, Math.max(0, t / 0.6));
        const wySweep = 0.75 - ((t - T_FACE_FORMED) % 5.5) * 0.42;
        const usePhotoCol = colorModeRef.current === 'photo';

        // Compute drone 3D -> 2D projections
        for (let i = 0; i < N; i++) {
          let px, py, pz;

          if (t < T_LAUNCH) {
            const u = t / T_LAUNCH;
            const e = sstep((u - delayLaunch[i] * 0.7) / 0.3);
            const om = 0.55 / (0.22 + vR[i]);
            const th = vTh[i] + om * t;
            const vx = vR[i] * Math.cos(th) + vcx;
            const vy = vY[i] + 0.04 * Math.sin(1.7 * t + phase[i]) + vcy;
            const vz = vR[i] * Math.sin(th);
            const arc = Math.sin(Math.PI * e);
            px = gndX[i] + (vx - gndX[i]) * e + arcLX[i] * arc;
            py = gndY[i] + (vy - gndY[i]) * e + arcLY[i] * arc;
            pz = gndZ[i] + (vz - gndZ[i]) * e + arcLZ[i] * arc;
          } else if (t < T_SPHERE_START) {
            const om = 0.55 / (0.22 + vR[i]);
            const th = vTh[i] + om * t;
            px = vR[i] * Math.cos(th) + vcx;
            py = vY[i] + 0.04 * Math.sin(1.7 * t + phase[i]) + vcy;
            pz = vR[i] * Math.sin(th);
          } else if (t < T_SPHERE_FORMED) {
            const u = (t - T_SPHERE_START) / (T_SPHERE_FORMED - T_SPHERE_START);
            const e = sstep((u - delaySphere[i] * 0.6) / 0.4);
            const om = 0.55 / (0.22 + vR[i]);
            const th = vTh[i] + om * t;
            const vx = vR[i] * Math.cos(th) + vcx;
            const vy = vY[i] + 0.04 * Math.sin(1.7 * t + phase[i]) + vcy;
            const vz = vR[i] * Math.sin(th);

            const sx1 = sphX[i] * ca + sphZ[i] * ssa;
            const sz1 = -sphX[i] * ssa + sphZ[i] * ca;
            const sy2 = sphY[i] * ct - sz1 * st;
            const sz2 = sphY[i] * st + sz1 * ct;
            const spx = sx1 * sphR;
            const spy = sy2 * sphR + 0.03;
            const spz = sz2 * sphR;

            const arc = Math.sin(Math.PI * e);
            px = vx + (spx - vx) * e + arcSX[i] * arc;
            py = vy + (spy - vy) * e + arcSY[i] * arc;
            pz = vz + (spz - vz) * e + arcSZ[i] * arc;
          } else if (t < T_FACE_START) {
            const sx1 = sphX[i] * ca + sphZ[i] * ssa;
            const sz1 = -sphX[i] * ssa + sphZ[i] * ca;
            const sy2 = sphY[i] * ct - sz1 * st;
            const sz2 = sphY[i] * st + sz1 * ct;
            px = sx1 * sphR;
            py = sy2 * sphR + 0.03;
            pz = sz2 * sphR;
          } else if (t < T_FACE_FORMED) {
            const u = (t - T_FACE_START) / (T_FACE_FORMED - T_FACE_START);
            const e = sstep((u - delayFace[i] * 0.65) / 0.35);

            const sx1 = sphX[i] * ca + sphZ[i] * ssa;
            const sz1 = -sphX[i] * ssa + sphZ[i] * ca;
            const sy2 = sphY[i] * ct - sz1 * st;
            const sz2 = sphY[i] * st + sz1 * ct;
            const spx = sx1 * sphR;
            const spy = sy2 * sphR + 0.03;
            const spz = sz2 * sphR;

            const arc = Math.sin(Math.PI * e);
            px = spx + (faceX[i] - spx) * e + arcFX[i] * arc;
            py = spy + (faceY[i] - spy) * e + arcFY[i] * arc;
            pz = spz + (faceZ[i] - spz) * e + arcFZ[i] * arc;
          } else {
            px = faceX[i] + 0.0015 * Math.sin(2 * t + phase[i]);
            py = faceY[i] + 0.0015 * Math.cos(2.3 * t + phase[i] * 2);
            pz = faceZ[i];
          }

          // Camera transform
          const cx = px * cy_ + pz * sy_;
          let cz = -px * sy_ + pz * cy_;
          const cy = py * cp_ - cz * sp_;
          cz = py * sp_ + cz * cp_;

          const k = CAM_D / (CAM_D + cz);
          const sx = W * 0.5 + cx * k * U;
          const sy = H * 0.41 - cy * k * U;

          if (sx < -4 || sx > W + 4 || sy < -4 || sy > H + 4) continue;

          // Color & brightness
          const targetR = usePhotoCol ? phoR[i] : warmR[i];
          const targetG = usePhotoCol ? phoG[i] : warmG[i];
          const targetB = usePhotoCol ? phoB[i] : warmB[i];

          let cr = swarmR[i] + (WARM[0] - swarmR[i]) * ww;
          let cg = swarmG[i] + (WARM[1] - swarmG[i]) * ww;
          let cb = swarmB[i] + (WARM[2] - swarmB[i]) * ww;

          cr += (targetR - cr) * tw;
          cg += (targetG - cg) * tw;
          cb += (targetB - cb) * tw;

          let bri = (1.0 + (faceBri[i] - 1.0) * tw);
          bri *= 0.86 + 0.14 * Math.sin(t * 6.0 + phase[i] * 3);
          bri *= 1 - 0.4 * Math.min(1, Math.max(0, (cz + 0.4) / 0.8));
          if (t > T_FACE_FORMED) {
            const dwy = (py - wySweep) / 0.09;
            bri *= 1 + 0.34 * Math.exp(-(dwy * dwy));
          }
          bri *= launchFade;

          const rr = Math.min(255, Math.max(0, (cr * bri * 255) | 0));
          const gg = Math.min(255, Math.max(0, (cg * bri * 255) | 0));
          const bb = Math.min(255, Math.max(0, (cb * bri * 255) | 0));

          if (rr + gg + bb < 18) continue;

          trailCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
          trailCtx.fillRect(sx - dotR * 0.5, sy - dotR * 0.5, dotR, dotR);
        }

        // Update & draw fireworks
        if (!pausedRef.current) {
          while (t >= nextFireworkT) {
            const zone = Math.random();
            let fx;
            if (zone < 0.38) fx = 0.08 + Math.random() * 0.22;
            else if (zone < 0.76) fx = 0.7 + Math.random() * 0.22;
            else fx = 0.3 + Math.random() * 0.4;
            const fy = fx > 0.3 && fx < 0.7 ? 0.07 + Math.random() * 0.13 : 0.08 + Math.random() * 0.34;
            spawnFirework(fx * W, fy * H);
            nextFireworkT += t < T_FACE_FORMED ? 0.7 + Math.random() : 0.9 + Math.random();
          }

          const drag = Math.exp(-1.7 * dt);
          for (let k = fireworks.length - 1; k >= 0; k--) {
            const f = fireworks[k];
            f.vx *= drag;
            f.vy = f.vy * drag + f.g * dt;
            f.x += f.vx * dt;
            f.y += f.vy * dt;
            f.life -= dt;
            if (f.life <= 0) {
              fireworks.splice(k, 1);
            }
          }
        }

        for (let k = 0; k < fireworks.length; k++) {
          const f = fireworks[k];
          const fade = Math.pow(Math.min(1, Math.max(0, f.life / f.maxlife)), 0.6) * (0.75 + 0.25 * Math.random());
          const rr = Math.min(255, (f.r * fade) | 0);
          const gg = Math.min(255, (f.gr * fade) | 0);
          const bb = Math.min(255, (f.b * fade) | 0);
          fwCtx.fillStyle = `rgb(${rr},${gg},${bb})`;
          fwCtx.fillRect(f.x - dotR * 0.7, f.y - dotR * 0.7, dotR * 1.4, dotR * 1.4);
        }

        // Compose final frame: Sky -> Twinkling Stars -> Fireworks + Drones + Bloom -> Skyline
        ctx.globalCompositeOperation = 'source-over';
        ctx.drawImage(bgCanvas, 0, 0);

        for (let i = 0; i < stars.length; i++) {
          const s = stars[i];
          const sb = (0.55 + 0.45 * Math.sin(t * 2.0 + s.t)) * s.b;
          ctx.fillStyle = `rgb(${sb | 0},${sb | 0},${Math.min(255, (sb * 1.1) | 0)})`;
          ctx.fillRect(s.x, s.y, 1.5, 1.5);
        }

        ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(fwCanvas, 0, 0);
        ctx.drawImage(trailCanvas, 0, 0);

        // Soft bloom pass
        ctx.save();
        ctx.filter = 'blur(8px)';
        ctx.globalAlpha = 0.52;
        ctx.drawImage(trailCanvas, 0, 0);
        ctx.drawImage(fwCanvas, 0, 0);
        ctx.restore();

        // City skyline silhouette in foreground
        ctx.globalCompositeOperation = 'source-over';
        for (const b of skylineBuildings) {
          ctx.fillStyle = 'rgb(2, 2, 6)';
          ctx.fillRect(b.x, b.y, b.bw, b.bh);
          ctx.fillStyle = 'rgba(255, 200, 120, 0.75)';
          for (const win of b.windows) {
            ctx.fillRect(win.wx, win.wy, win.sz, win.sz);
          }
        }
        ctx.fillStyle = 'rgb(2, 2, 6)';
        ctx.fillRect(0, Math.floor(H * 0.977), W, H);

        animId = requestAnimationFrame(loop);
      };

      animId = requestAnimationFrame(loop);

      cleanupResize = () => {
        window.removeEventListener('resize', rebuildEnvironment);
      };
    };

    return () => {
      isMounted = false;
      if (cleanupResize) cleanupResize();
      if (animId) cancelAnimationFrame(animId);
    };
  }, [restartTick]);

  return (
    <AnimatePresence>
      {!isTransitioning && (
        <motion.div
          key="drone-show-container"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 1.03 }}
          transition={{ duration: 0.8, ease: 'easeInOut' }}
          className="fixed inset-0 z-50 bg-[#03040c] flex flex-col justify-between overflow-hidden w-full h-full"
        >
          {/* Fullscreen Night-Sky Drone Show Canvas */}
          <canvas
            ref={canvasRef}
            className="w-full h-full block absolute inset-0 z-10"
          />

          {/* Top Controls & Status Bar */}
          <div className="relative z-20 pt-4 sm:pt-6 px-3.5 sm:px-6 flex flex-wrap justify-between items-center gap-2 pointer-events-none w-full">
            <div className="inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-1.5 rounded-full glass-card border border-white/10 text-white/85 text-[10px] sm:text-xs tracking-wider uppercase">
              <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300 animate-pulse" />
              <span>1st • {phaseLabel}</span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 pointer-events-auto">
              <button
                onClick={() => setIsPaused((p) => !p)}
                className="text-[10px] sm:text-xs text-white/75 hover:text-white transition-colors uppercase tracking-wider flex items-center gap-1 glass-card px-2.5 py-1.5 rounded-full border border-white/10 hover:border-white/30 touch-manipulation active:scale-95"
                title={isPaused ? 'Resume show' : 'Pause show'}
              >
                {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              </button>

              <button
                onClick={handleRestart}
                className="text-[10px] sm:text-xs text-white/75 hover:text-white transition-colors uppercase tracking-wider flex items-center gap-1 glass-card px-2.5 py-1.5 rounded-full border border-white/10 hover:border-white/30 touch-manipulation active:scale-95"
                title="Restart Drone Show"
              >
                <RotateCcw className="w-3 h-3" />
              </button>

              <button
                onClick={handleSkip}
                className="text-[10px] sm:text-xs text-white/60 hover:text-white transition-colors uppercase tracking-wider flex items-center gap-1 glass-card px-2.5 sm:px-3 py-1.5 rounded-full border border-white/10 hover:border-white/30 touch-manipulation active:scale-95"
              >
                <span>Skip</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Bottom Glassmorphic Next Stage Controller */}
          <div className="relative z-20 pb-8 sm:pb-10 px-3 sm:px-4 flex flex-col items-center text-center w-full">
            <motion.div
              initial={{ y: 20, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.8, duration: 0.8 }}
              className="flex flex-col items-center gap-2 sm:gap-3 w-full max-w-md"
            >
              <button
                onClick={handleProceed}
                className="group relative inline-flex items-center justify-center gap-2 sm:gap-3 px-5 sm:px-10 py-3.5 sm:py-4 rounded-full text-xs sm:text-lg font-semibold tracking-wide text-white bg-gradient-to-r from-romantic-500 via-roseGold to-romantic-600 hover:from-romantic-600 hover:to-roseGold shadow-[0_0_35px_rgba(244,63,110,0.6)] hover:shadow-[0_0_55px_rgba(244,63,110,0.9)] transition-all duration-300 transform hover:scale-105 active:scale-95 touch-manipulation max-w-[calc(100vw-28px)]"
              >
                <span className="absolute inset-0 rounded-full overflow-hidden">
                  <span className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
                </span>

                <Eye className="w-4 h-4 sm:w-5 sm:h-5 text-amber-200 group-hover:scale-110 transition-transform duration-300 flex-shrink-0" />
                <span className="truncate">Next: Animated ASCII Eye ✨</span>
              </button>

              <span className="text-[11px] sm:text-xs text-white/65 tracking-wider px-2">
                {portraitHoldLeft !== null ? (
                  <>
                    Advancing to 2nd Stage in <span className="font-semibold text-romantic-300">{portraitHoldLeft}s</span> (or tap to proceed)
                  </>
                ) : (
                  <>Portrait holds for 5s once formed (or tap to proceed)</>
                )}
              </span>
            </motion.div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
