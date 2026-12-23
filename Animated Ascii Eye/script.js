/* Procedural ASCII portrait with 2 animated eyes -> Eye zoom -> Heart Nebula */
'use strict';

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d', { alpha: false });
const RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(|\\/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (x) => {
  x = clamp(x);
  return x * x * (3 - 2 * x);
};
const ss = (a, b, x) => ease((x - a) / (b - a));
const fract = (x) => x - Math.floor(x);
const hash = (x, y = 0) => fract(Math.sin(x * 127.1 + y * 311.7 + 5.31) * 43758.5453);

function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = ease(fract(x)), fy = ease(fract(y));
  return mix(
    mix(hash(ix, iy), hash(ix + 1, iy), fx),
    mix(hash(ix, iy + 1), hash(ix + 1, iy + 1), fx),
    fy
  );
}

function fbm(x, y) {
  return 0.55 * noise(x, y) + 0.30 * noise(x * 2.31 + 13, y * 2.31) + 0.15 * noise(x * 5.17, y * 5.17);
}

// Both faces crop from demo1.jpeg (1280x720)
const SRC_X = 20, SRC_Y = 0, SRC_W = 1020, SRC_H = 720;
const CROP_W = 360, CROP_H = 254;
const FACE_H = 0.86;
const FACE_W = FACE_H * (CROP_W / CROP_H); // ~1.219

// Exact eye positions & face tilt angles for both faces in normalized (u, v) space
const EYES = [
  {
    u: ((272 - SRC_X) / SRC_W - 0.5) * FACE_W,  // Girl's left eye
    v: ((342 - SRC_Y) / SRC_H - 0.5) * FACE_H,
    rot: -0.171,
  },
  {
    u: ((428 - SRC_X) / SRC_W - 0.5) * FACE_W,  // Girl's right eye
    v: ((315 - SRC_Y) / SRC_H - 0.5) * FACE_H,
    rot: -0.171,
  },
  {
    u: ((562 - SRC_X) / SRC_W - 0.5) * FACE_W,  // Boy's left eye (center zoom target)
    v: ((225 - SRC_Y) / SRC_H - 0.5) * FACE_H,
    rot: -0.747,
  },
  {
    u: ((710 - SRC_X) / SRC_W - 0.5) * FACE_W,  // Boy's right eye
    v: ((88 - SRC_Y) / SRC_H - 0.5) * FACE_H,
    rot: -0.747,
  },
];

// Eye anatomy constants in face (u, v) space
const EW = 0.044;
const EYE_SCALE = EW / 0.78;
const EYE_V_SCALE = EYE_SCALE * 1.42;
const IRIS_R = 0.018;

let faceLoaded = false;
const faceRGB = new Float32Array(CROP_W * CROP_H * 3);
const faceMask = new Float32Array(CROP_W * CROP_H);

function loadBothFaces() {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const off = document.createElement('canvas');
    off.width = CROP_W;
    off.height = CROP_H;
    const octx = off.getContext('2d', { willReadFrequently: true });
    octx.drawImage(img, SRC_X, SRC_Y, SRC_W, SRC_H, 0, 0, CROP_W, CROP_H);
    const data = octx.getImageData(0, 0, CROP_W, CROP_H).data;

    // Extract raw RGB + luminance
    const size = CROP_W * CROP_H;
    const rawR = new Float32Array(size);
    const rawG = new Float32Array(size);
    const rawB = new Float32Array(size);
    const rawL = new Float32Array(size);

    for (let i = 0; i < size; i++) {
      const p = i * 4;
      rawR[i] = data[p] / 255;
      rawG[i] = data[p + 1] / 255;
      rawB[i] = data[p + 2] / 255;
      rawL[i] = 0.299 * rawR[i] + 0.587 * rawG[i] + 0.114 * rawB[i];
    }

    // Smooth luminance pass (3x3) for silky skin shading + crisp unsharp feature detail
    const smoothL = new Float32Array(size);
    for (let y = 0; y < CROP_H; y++) {
      for (let x = 0; x < CROP_W; x++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = Math.min(CROP_H - 1, Math.max(0, y + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.min(CROP_W - 1, Math.max(0, x + dx));
            sum += rawL[yy * CROP_W + xx];
            cnt++;
          }
        }
        smoothL[y * CROP_W + x] = sum / cnt;
      }
    }

    // Precompute sculpted mask & finished portrait tones for both faces
    for (let y = 0; y < CROP_H; y++) {
      const ny = y / CROP_H;
      for (let x = 0; x < CROP_W; x++) {
        const nx = x / CROP_W;
        const idx = y * CROP_W + x;
        const r = rawR[idx];
        const g = rawG[idx];
        const b = rawB[idx];

        // Soft rounded oval mask framing both faces and shoulders
        const dx = (nx - 0.50) / 0.48;
        const dy = (ny - 0.50) / 0.48;
        const d = Math.hypot(dx, dy);
        let mask = 1 - ss(0.76, 1.03, d);

        // Trim upper-right bright sky wedge cleanly
        const skyWedge = ss(0.70, 0.85, nx) * (1 - ss(0.32, 0.52, ny)) * ss(0.45, 0.65, rawL[idx]);
        mask *= 1 - skyWedge;

        faceMask[idx] = mask;

        // Unsharp detail enhancement on glasses, eyebrows, eyes, nose, lips, beard & hair
        const lum = smoothL[idx];
        const detail = rawL[idx] - lum;
        let enhanced = clamp(Math.pow(clamp((lum - 0.02) / 0.88), 0.78) + detail * 1.15);
        // Subtle fill on dark hair so both silhouettes read clearly in ASCII
        enhanced = Math.max(enhanced, 0.14 * (1 - ss(0.0, 0.22, lum)));

        // Warm natural skin finish + hair sheen
        const isWarmLip = r > g * 1.18 && r > b * 1.18;
        const rBoost = isWarmLip ? 1.12 : 1.05;
        faceRGB[idx * 3] = mix(r, enhanced * rBoost, 0.34);
        faceRGB[idx * 3 + 1] = mix(g, enhanced * 0.88, 0.34);
        faceRGB[idx * 3 + 2] = mix(b, enhanced * 0.78, 0.34);
      }
    }
    faceLoaded = true;
  };
  img.onerror = () => {
    if (!img.dataset.fallback) {
      img.dataset.fallback = '1';
      img.src = '../SGB/samples/demo1.jpeg';
    }
  };
  img.src = '../demo1.jpeg';
}
loadBothFaces();

let W, H, cols, rows, cw, ch, viewScale = 1;
let start = performance.now(), paused = false, pausedAt = 0, last = 0;

const stars = Array.from({ length: 3200 }, (_, i) => ({
  x: hash(i, 1) * 2 - 1,
  y: hash(i, 2) * 2 - 1,
  d: 0.06 + hash(i, 3) * 0.94,
  b: 0.1 + 0.9 * Math.pow(hash(i, 4), 3.5),
  phase: hash(i, 5) * TAU,
  f: 1 + hash(i, 6) * 2.5,
  warm: hash(i, 7),
}));

let streaks = [];
let nextShooting = 18;
let comet = false;

function resize() {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  W = innerWidth;
  H = innerHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  // Finer ASCII character grid for smooth facial features & crisp eyes
  ch = Math.max(8.5, Math.min(12.2, H / 56));
  cw = ch * 0.61;
  rows = Math.max(28, Math.floor(H / ch));
  cols = Math.max(46, Math.floor(W / cw));
  cw = W / cols;
  ch = H / rows;

  // Ensure both faces fit cleanly across desktop and narrow portrait mobile screens
  const aspect = W / Math.max(1, H);
  viewScale = Math.min(1, aspect / 1.26);

  ctx.font = `bold ${Math.min(ch * 0.94, cw * 1.65)}px Consolas, 'Courier New', monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
}
addEventListener('resize', resize);
resize();

function restart() {
  start = performance.now();
  last = 0;
  streaks = [];
  nextShooting = 18;
  comet = false;
  for (let i = 0; i < stars.length; i++) stars[i].d = 0.06 + hash(i, 3) * 0.94;
  paused = false;
}

addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() === 'r') restart();
  if (e.code === 'Space') {
    e.preventDefault();
    if (paused) {
      start += performance.now() - pausedAt;
      paused = false;
    } else {
      pausedAt = performance.now();
      paused = true;
    }
  }
  if (e.key === 'Escape') {
    pausedAt = performance.now();
    paused = true;
  }
});

function lid(u, ou) {
  const s = u / 0.78;
  const cu = Math.pow(Math.max(0, 1 - Math.pow((s + 0.12) / (s < -0.12 ? 0.88 : 1.12), 2)), 0.8);
  const cl = Math.pow(Math.max(0, 1 - Math.pow(s - 0.08, 2)), 0.9);
  const vc = 0.03 * cl;
  const vl = mix(vc, 0.2 * cl, 0.35 + 0.65 * ou);
  const vu = mix(vl, -0.3 * cu, ou);
  return [vu, vl, cu, cl];
}

function heart(x, y, hm, t) {
  const nc = fbm(x * 3.5 + 6, y * 3.5);
  const nd = fbm(x * 3.5 + 27, y * 3.5 + 11);
  const wob = 1 - 0.65 * hm;
  const hx = x + wob * 0.4 * (nc - 0.5);
  const hy = -y + wob * 0.4 * (nd - 0.5);
  const qcircle = Math.hypot(hx, hy) / 0.8 - 1;
  const hh = hy + 0.12;
  const f = Math.pow(hx * hx + hh * hh - 1, 3) - hx * hx * Math.pow(hh, 3);
  const qheart = 0.5 * Math.cbrt(f);
  const q = mix(qcircle, qheart, hm);
  const ins = clamp(-q / (0.8 - 0.35 * hm));
  let body = q < 0 ? 0.5 + 0.5 * Math.sqrt(ins) : Math.exp(-Math.max(q, 0) * (3 + 2.5 * hm)) * 0.5;
  const texture = 0.75 + 0.65 * fbm(x * 15 + 22, y * 15 + t * 0.09);
  const rim = Math.exp(-Math.pow((q + 0.04) / 0.14, 2));
  body = body * texture + rim * 0.13;
  return [body * mix(0.92, 1, ins), body * mix(0.16, 0.58, ins), body * mix(0.40, 0.78, ins)];
}

// Bilinear interpolated face sampling for smooth ASCII skin & contour transitions
function sampleFace(u, v) {
  if (!faceLoaded) return null;
  const nx = u / FACE_W + 0.5;
  const ny = v / FACE_H + 0.5;
  if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) return null;

  const gx = nx * (CROP_W - 1);
  const gy = ny * (CROP_H - 1);
  const x0 = gx | 0;
  const y0 = gy | 0;
  const x1 = Math.min(CROP_W - 1, x0 + 1);
  const y1 = Math.min(CROP_H - 1, y0 + 1);
  const fx = gx - x0;
  const fy = gy - y0;

  const i00 = y0 * CROP_W + x0;
  const i10 = y0 * CROP_W + x1;
  const i01 = y1 * CROP_W + x0;
  const i11 = y1 * CROP_W + x1;

  const m = mix(mix(faceMask[i00], faceMask[i10], fx), mix(faceMask[i01], faceMask[i11], fx), fy);
  if (m <= 0.01) return null;

  const r = mix(mix(faceRGB[i00 * 3], faceRGB[i10 * 3], fx), mix(faceRGB[i01 * 3], faceRGB[i11 * 3], fx), fy);
  const g = mix(mix(faceRGB[i00 * 3 + 1], faceRGB[i10 * 3 + 1], fx), mix(faceRGB[i01 * 3 + 1], faceRGB[i11 * 3 + 1], fx), fy);
  const b = mix(mix(faceRGB[i00 * 3 + 2], faceRGB[i10 * 3 + 2], fx), mix(faceRGB[i01 * 3 + 2], faceRGB[i11 * 3 + 2], fx), fy);

  return [r * m, g * m, b * m, m];
}

function render(t, dt) {
  const prog = ease((t - 5.4) / 14.5);
  const idle = ease(t / 5.4);
  const pan = ease((t - 5.4) / 4.2);

  // Camera starts centered on both faces, then glides into Bharat(BABY)'s centered eye
  const camU = mix(0, EYES[2].u, pan);
  const camV = mix(0, EYES[2].v, pan);

  const zBase = Math.exp(Math.log(140) * prog) * (1 + 0.04 * idle + 0.004 * Math.sin(t * 0.9));
  const z = zBase * mix(viewScale, 1, pan);
  const zoomSpace = t < 19.9 ? zBase : 140 * Math.exp(0.03 * (t - 19.9));
  const starScale = Math.min(6, 0.085 * Math.pow(Math.min(18, zoomSpace), 1.25));

  let blink = 0;
  if (t >= 4.0 && t <= 4.36) {
    const d = t - 4.0;
    blink = d < 0.09 ? ease(d / 0.09) : d < 0.12 ? 1 : 1 - ease((d - 0.12) / 0.24);
  }
  const ou = Math.min(1, ease((t - 0.9) / 2.2) * (1 + 0.035 * Math.sin(Math.PI * ease((t - 0.9) / 2.2)))) * (1 - 0.985 * blink);

  const gazefade = 1 - ease((t - 5.4) / 2.5);
  const gx = (0.0022 * Math.sin(t * 1.8) + 0.0012 * Math.sin(t * 3.1)) * gazefade;
  const gy = (0.0011 * Math.sin(t * 1.4) - 0.003 * blink) * gazefade;

  const rp = 0.0074 * (0.78 + 0.22 * ease((t - 1.8) / 3.2)) * (1 + 0.025 * Math.sin(1.9 * t)) * (1 + 0.35 * prog);
  const full = rp * z * 0.72 > 1.03;
  const starAmt = ease((t - 6.9) / 4.0);
  const nebAmt = ease((t - 8.2) / 5.5);
  const hm = ease((t - 8.2) / 11.0);

  const viewH = H;
  const invz = 1 / z;
  const intensity = new Float32Array(rows * cols);
  const allowed = new Uint8Array(rows * cols);

  ctx.fillStyle = '#010203';
  ctx.fillRect(0, 0, W, H);

  const offx = gx * z;
  const offy = gy * z;

  // Sample natural upper-cheek skin color near each eye for seamless eyelid blending
  const eyeSkin = EYES.map((eye) => {
    const sinR = Math.sin(eye.rot);
    const cosR = Math.cos(eye.rot);
    const s = sampleFace(eye.u - sinR * 0.030, eye.v + cosR * 0.030);
    return s ? [Math.max(0.45, s[0]), Math.max(0.32, s[1]), Math.max(0.24, s[2])] : [0.68, 0.46, 0.35];
  });

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const u0 = ((c + 0.5) * cw - W * 0.5) / viewH;
      const v0 = ((r + 0.5) * ch - H * 0.5) / viewH;
      const u = u0 * invz + camU;
      const v = v0 * invz + camV;

      let R = 0.004, G = 0.005, B = 0.012;
      let visible = full;

      if (nebAmt > 0.002) {
        const gs = Math.min(1.15, 0.085 * Math.pow(Math.min(18, zBase), 1.25));
        const beat = 1 + 0.03 * Math.sin(t * 2.6) * hm * hm;
        const nc = heart((u0 - offx) / (0.17 * gs * beat), (v0 - offy) / (0.17 * gs * beat), hm, t);
        const amount = 1.25 * Math.pow(nebAmt, 1.3);
        R += nc[0] * amount;
        G += nc[1] * amount;
        B += nc[2] * amount;
      }

      if (!full) {
        let er = 0.004, eg = 0.005, eb = 0.012;
        const faceCol = sampleFace(u, v);
        if (faceCol) {
          er = faceCol[0];
          eg = faceCol[1];
          eb = faceCol[2];
        }

        // Render animated eyes naturally inside both faces
        for (let eIdx = 0; eIdx < EYES.length; eIdx++) {
          const eye = EYES[eIdx];
          const rawDu = u - eye.u;
          const rawDv = v - eye.v;
          if (Math.abs(rawDu) > EW * 1.45 || Math.abs(rawDv) > EW * 1.45) continue;

          const cosR = Math.cos(eye.rot);
          const sinR = Math.sin(eye.rot);
          const du = rawDu * cosR + rawDv * sinR;
          const dv = -rawDu * sinR + rawDv * cosR;

          if (Math.abs(du) < EW * 1.12 && Math.abs(dv) < EW * 0.78) {
            const lgx = gx * cosR + gy * sinR;
            const lgy = -gx * sinR + gy * cosR;
            const px = du - lgx;
            const py = dv - lgy;
            const rad = Math.hypot(px, py);
            const angle = Math.atan2(py, px);
            const rn = clamp((rad - rp) / (IRIS_R - rp), 0, 1.3);
            const ang = angle / TAU;
            const pm = rad < rp;

            const es = (du / EW) * 0.78;
            const edges = lid(es, ou);
            const vt = dv + 0.0045 * (du / EW);
            const vu = edges[0] * EYE_V_SCALE;
            const vl = edges[1] * EYE_V_SCALE;
            const inside = vt >= vu && vt <= vl;

            const edgePad = Math.min(EW * 1.1 - Math.abs(du), EW * 0.76 - Math.abs(dv));
            const blendMask = clamp(edgePad / (EW * 0.28));

            if (inside) {
              if (pm) {
                er = R;
                eg = G;
                eb = B;
                visible = true;
              } else if (rad < IRIS_R) {
                const ir = 0.55 * noise(ang * 570 + 100 + eIdx * 31, rn * 19) + 0.45 * noise(ang * 970 + 50, rn * 37);
                const rim = ss(0.62, 1, rn);
                const center = ss(0, 0.07, rn);
                let irr = (0.78 * (1 - ss(0.24, 0.58, rn)) + 0.40 * ss(0.24, 0.58, rn)) * (0.45 + 1.05 * ir) * (1 - 0.84 * rim) * (0.55 + 0.45 * center);
                let irg = (0.44 * (1 - ss(0.24, 0.58, rn)) + 0.19 * ss(0.24, 0.58, rn)) * (0.45 + 1.05 * ir) * (1 - 0.84 * rim);
                let irb = 0.08 * (0.45 + 1.05 * ir) * (1 - rim);

                if (zBase < 38) {
                  const catchlight = Math.exp(-Math.pow((px - 0.006) / 0.003, 2) - Math.pow((py + 0.0032) / 0.003, 2)) * (1 - ease((zBase - 14) / 22));
                  irr += catchlight * 1.55;
                  irg += catchlight * 1.48;
                  irb += catchlight * 1.42;
                }
                er = mix(er, irr, blendMask);
                eg = mix(eg, irg, blendMask);
                eb = mix(eb, irb, blendMask);
              } else {
                const sclsh = 0.46 + 0.54 * ss(0, 0.017, vt - vu);
                er = mix(er, 0.78 * sclsh, blendMask);
                eg = mix(eg, 0.80 * sclsh, blendMask);
                eb = mix(eb, 0.84 * sclsh, blendMask);
              }
            } else if (zBase < 38) {
              // Seamless skin-tone matched eyelid & crease
              const duLid = Math.max(vu - vt, 0);
              const dlLid = Math.max(vt - vl, 0);
              const distLid = Math.max(duLid, dlLid);
              const sh = 0.62 + 0.38 * ss(0, 0.022, distLid);
              const crease = Math.exp(-Math.pow((duLid - 0.0062 - 0.0024 * (1 - ou)) / 0.002, 2));
              const sk = eyeSkin[eIdx];
              const sr = sk[0] * sh * (1 - 0.42 * crease);
              const sg = sk[1] * sh * (1 - 0.42 * crease);
              const sb = sk[2] * sh * (1 - 0.42 * crease);

              er = mix(er, sr, blendMask * 0.78);
              eg = mix(eg, sg, blendMask * 0.78);
              eb = mix(eb, sb, blendMask * 0.78);

              // Crisp dark upper lash line
              const lashLine = Math.exp(-Math.pow((vt - vu) / 0.0012, 2));
              if (lashLine > 0.1) {
                er = mix(er, 0.07, blendMask * lashLine * 0.85);
                eg = mix(eg, 0.04, blendMask * lashLine * 0.85);
                eb = mix(eb, 0.03, blendMask * lashLine * 0.85);
              }
            }
          }
        }

        R = er;
        G = eg;
        B = eb;
      }

      const vign = 1 - 0.3 * ss(0.4, 1, Math.hypot(u0, v0));
      const fade = ease(t / 1.2);
      R = (1 - Math.exp(-2 * Math.max(0, R))) * vign * fade;
      G = (1 - Math.exp(-2 * Math.max(0, G))) * vign * fade;
      B = (1 - Math.exp(-2 * Math.max(0, B))) * vign * fade;

      const lum = clamp(0.30 * R + 0.60 * G + 0.10 * B);
      const dither = (hash(c, r) - 0.5) * 0.055;
      const index = clamp(Math.floor((Math.pow(lum, 0.72) + dither) * (RAMP.length - 1)), 0, RAMP.length - 1);

      intensity[i] = lum;
      allowed[i] = visible ? 1 : 0;

      if (index > 0) {
        ctx.fillStyle = `rgb(${Math.round(255 * clamp(R * 1.15))},${Math.round(255 * clamp(G * 1.15))},${Math.round(255 * clamp(B * 1.15))})`;
        ctx.fillText(RAMP[index], (c + 0.5) * cw, (r + 0.5) * ch);
      }
    }
  }

  // Starfield inside pupils / full cosmos
  const vf = 0.010 + 0.05 * prog + (t > 19.9 ? 0.015 : 0);
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    s.d -= vf * dt;
    if (s.d < 0.06) {
      s.d += 0.94;
      s.x = hash(i + Math.floor(t) * 59, 18) * 2 - 1;
      s.y = hash(i + Math.floor(t) * 73, 19) * 2 - 1;
    }
    if (starAmt < 0.003) continue;
    const sx = (s.x * starScale / s.d + offx) * H + W * 0.5;
    const sy = (s.y * starScale / s.d + offy) * H + H * 0.5;
    const c = Math.floor(sx / cw);
    const r = Math.floor(sy / ch);
    if (c < 0 || c >= cols || r < 0 || r >= rows) continue;
    const at = r * cols + c;
    if (!allowed[at]) continue;
    const alpha = ss(1, 0.82, s.d) * (0.8 + 0.2 * Math.sin(t * s.f + s.phase)) * starAmt;
    const b = s.b * alpha * (1 + 0.05 / s.d);
    if (b < intensity[at] * 0.7 || b < 0.10) continue;
    const power = clamp(0.35 + 0.9 * b);
    const warm = s.warm;
    const col = `rgb(${Math.floor(255 * power)},${Math.floor(255 * power * (0.82 + 0.16 * (1 - warm)))},${Math.floor(255 * power * (0.55 * warm + 1 * (1 - warm)))})`;
    ctx.fillStyle = col;
    ctx.fillText(b > 0.85 ? '@' : b > 0.42 ? '*' : b > 0.2 ? '+' : '.', (c + 0.5) * cw, (r + 0.5) * ch);
    if (b > 0.63) {
      ctx.globalAlpha = clamp(b * 0.5);
      ctx.fillText('—', (c - 0.5) * cw, (r + 0.5) * ch);
      ctx.fillText('—', (c + 1.5) * cw, (r + 0.5) * ch);
      ctx.fillText('|', (c + 0.5) * cw, (r - 0.5) * ch);
      ctx.fillText('|', (c + 0.5) * cw, (r + 1.5) * ch);
      ctx.globalAlpha = 1;
    }
  }

  // Shooting stars & comet
  if (t > nextShooting) {
    nextShooting = t + 2.2 + hash(Math.floor(t), 9) * 2.3;
    streaks.push({ x: (hash(t, 1) - 0.5) * 1.4, y: -0.4, vx: hash(t, 2) > 0.5 ? 0.7 : -0.7, vy: 0.5, age: 0, life: 1.2, tail: 0.18 });
  }
  if (t > 21.0 && !comet) {
    comet = true;
    streaks.push({ x: -0.95, y: -0.28, vx: 0.03, vy: 0.008, age: 0, life: 70, tail: 0.22 });
  }
  for (const s of streaks) {
    s.age += dt;
    const headx = s.x + s.vx * s.age;
    const heady = s.y + s.vy * s.age;
    const vel = Math.hypot(s.vx, s.vy);
    const dx = s.vx / vel;
    const dy = s.vy / vel;
    for (let k = 0; k < 18; k++) {
      const f = k / 18;
      const x = headx - dx * s.tail * f;
      const y = heady - dy * s.tail * f;
      const c = Math.floor((W / 2 + x * H) / cw);
      const r = Math.floor((H / 2 + y * H) / ch);
      if (c < 0 || c >= cols || r < 0 || r >= rows || !allowed[r * cols + c]) continue;
      ctx.globalAlpha = Math.max(0, (1 - f) * Math.sin(Math.PI * clamp(s.age / s.life)));
      ctx.fillStyle = '#d4e8ff';
      ctx.fillText(k === 0 ? '@' : k < 7 ? '/' : '.', (c + 0.5) * cw, (r + 0.5) * ch);
    }
  }
  ctx.globalAlpha = 1;
  streaks = streaks.filter((s) => s.age < s.life);

  // Eyelashes for all eyes when zoomed close enough to see them clearly
  if (zBase < 24) {
    ctx.strokeStyle = '#392319';
    ctx.lineWidth = Math.max(0.7, ch * 0.075);
    for (let eIdx = 0; eIdx < EYES.length; eIdx++) {
      const eye = EYES[eIdx];
      const cosR = Math.cos(eye.rot);
      const sinR = Math.sin(eye.rot);
      for (let k = 0; k < 22; k++) {
        const s = -0.92 + (1.84 * k) / 21;
        const uLocal = s * 0.78;
        const edge = lid(uLocal, ou);
        const ldu = s * EW;
        const ldv = edge[0] * EYE_V_SCALE - 0.0045 * s;
        const u = eye.u + ldu * cosR - ldv * sinR;
        const v = eye.v + ldu * sinR + ldv * cosR;
        const len = (0.065 + 0.045 * Math.sqrt(Math.max(0, 1 - s * s))) * EYE_V_SCALE * z * H;
        const x = W / 2 + (u - camU) * z * H;
        const y = H / 2 + (v - camV) * z * H;
        if (x < 0 || x > W || y < 0 || y > H) continue;
        const lx = s * len * 0.35;
        const ly = -len * (1 - 0.5 * (1 - ou));
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + lx * cosR - ly * sinR, y + lx * sinR + ly * cosR);
        ctx.stroke();
      }
    }
  }
}

function tick(now) {
  if (!paused) {
    const t = (now - start) / 1000;
    const dt = Math.min(0.1, Math.max(0, t - last));
    last = t;
    render(t, dt);
  }
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
