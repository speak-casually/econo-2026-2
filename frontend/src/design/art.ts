// Hand-drawn art: seeded crayon trees, forest, snow, card motifs, gift boxes, houses.
// Every tree is built from stroke paths in layers (deep pine -> forest -> bright -> snow), never polygons.
// Ported from the design prototype's art.js with the same names and the same SVG. Everything here returns an SVG
// string for <Art> (design/Svg.tsx); a value that can come from a user or the database goes through esc first.

export const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

type Pal = 'near' | 'mid' | 'far'
export type TreeOptions = {
  seed?: number
  cx?: number
  top?: number
  h?: number
  w?: number
  tiers?: number
  pal?: Pal
  snow?: number
  density?: number
  trunk?: boolean
}

export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const f = (n: number) => Math.round(n * 10) / 10;

// Global filter defs: wobble lines like crayon on paper. Padded region so displaced strokes are not clipped.
export const defs = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
  <filter id="crayon" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" xChannelSelector="R" yChannelSelector="G"/>
  </filter>
  <filter id="crayon-lg" x="-10%" y="-10%" width="120%" height="120%">
    <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="7" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="2.2" numOctaves="1" seed="11" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.25" result="grain"/>
    <feComposite in="d" in2="grain" operator="in"/>
  </filter>
  <filter id="crayon-fine" x="-6%" y="-6%" width="112%" height="112%">
    <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="2" seed="5" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="3.2" numOctaves="1" seed="13" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.9 1.32" result="grain"/>
    <feComposite in="d" in2="grain" operator="in"/>
  </filter>
  <filter id="crayon-snow" x="-6%" y="-6%" width="112%" height="112%">
    <feTurbulence type="fractalNoise" baseFrequency="1.3" numOctaves="2" seed="21" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="3.6" numOctaves="1" seed="17" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.6 1.4" result="grain"/>
    <feComposite in="d" in2="grain" operator="in"/>
  </filter>
  <radialGradient id="glow" cx="50%" cy="50%" r="50%">
    <stop offset="0" stop-color="#f6cf7a" stop-opacity=".38"/>
    <stop offset=".55" stop-color="#f2b35a" stop-opacity=".1"/>
    <stop offset="1" stop-color="#f2b35a" stop-opacity="0"/>
  </radialGradient>
</defs></svg>`;

const PALETTES: Record<Pal, string[]> = {
  near: ['#0e2a22', '#1b5240', '#3a8458', '#7cc08a'],
  mid: ['#13283a', '#1f3f4f', '#2f5d63', '#5f8f88'],
  far: ['#16243a', '#1d3048', '#2a4058', '#41586f'],
};

// Tree as layered stroke paths. cx = trunk x, top = apex y, h = height, w = base width.
export function tree({ seed = 1, cx = 100, top = 10, h = 200, w = 140, tiers = 4, pal = 'near', snow = 1, density = 1, trunk = true }: TreeOptions): string {
  const r = rng(seed);
  const P = PALETTES[pal];
  const out: string[][] = [[], [], [], []];
  const snowS: string[] = [];
  const tierH = h / (tiers - 0.35 * (tiers - 1));
  let trunkPath = '';
  if (trunk) {
    const tw = w * 0.07;
    const ty = top + h;
    trunkPath = `<path d="M${f(cx - tw / 2)} ${f(ty - tierH * 0.3)} l${f(-tw * 0.1)} ${f(tierH * 0.42)} M${f(cx + tw / 2)} ${f(ty - tierH * 0.3)} l${f(tw * 0.1)} ${f(tierH * 0.42)} M${f(cx - tw / 2)} ${f(ty)} L${f(cx + tw / 2)} ${f(ty + tierH * 0.12)}" stroke="#3b2618" stroke-width="${f(tw * 0.9)}" stroke-linecap="round" fill="none"/>`;
  }
  for (let t = 0; t < tiers; t++) {
    const y0 = top + t * tierH * 0.65;
    const y1 = y0 + tierH;
    const hw = (w / 2) * (0.38 + 0.62 * ((t + 1) / tiers));
    const n = Math.round((16 + t * 9) * density);
    for (let L = 0; L < 3; L++) {
      const reach = [1.04, 0.92, 0.7][L];
      const width = [w * 0.05, w * 0.037, w * 0.026][L];
      const cnt = Math.round(n * [1.1, 1, 0.55][L]);
      for (let i = 0; i < cnt; i++) {
        const side = r() < 0.5 ? -1 : 1;
        if (L === 2 && side === 1 && r() < 0.7) continue; // light layer: moon from the left
        const s = 0.18 + 0.82 * Math.pow(r(), 0.75);
        const ex = cx + side * hw * s * reach * (0.85 + r() * 0.2);
        const ey = y0 + (y1 - y0) * (0.25 + 0.75 * s) + (r() - 0.5) * tierH * 0.08;
        const sx = cx + side * hw * 0.05 * r();
        const sy = ey - tierH * (0.28 + 0.22 * r()) * s;
        const qx = (sx + ex) / 2 + side * hw * 0.05;
        const qy = (sy + ey) / 2 - tierH * 0.06;
        out[L].push(`M${f(sx)} ${f(sy)}Q${f(qx)} ${f(qy)} ${f(ex)} ${f(ey)}`);
        if (L === 1 && r() < 0.35) {
          // needle flicks off the branch
          out[3].push(`M${f(ex - side * 2)} ${f(ey - 2)}l${f(side * width * 0.9)} ${f(width * 0.6)}`);
        }
      }
    }
    if (snow) {
      // snow lying on each tier: arcs along the lower skirt and caps on the upper face
      const k = Math.round((6 + t * 4) * snow);
      for (let i = 0; i < k; i++) {
        const u = (i + r() * 0.8) / k;
        const x = cx - hw * 0.95 + u * hw * 1.9;
        const edge = y1 - Math.abs(x - cx) / hw * tierH * 0.1 - tierH * (0.1 + r() * 0.08);
        const len = hw * (0.12 + r() * 0.14);
        snowS.push(`M${f(x - len / 2)} ${f(edge + 1)}Q${f(x)} ${f(edge - 4 - r() * 3)} ${f(x + len / 2)} ${f(edge + 2)}`);
      }
      for (let i = 0; i < k * 0.6; i++) {
        const side = r() < 0.6 ? -1 : 1;
        const s = 0.25 + r() * 0.6;
        const x = cx + side * hw * s * 0.8;
        const y = y0 + (y1 - y0) * (0.3 + 0.55 * s) - tierH * 0.12;
        snowS.push(`M${f(x - 5)} ${f(y)}q5 -4 10 1`);
      }
    }
  }
  const sw = (L: number) => f([w * 0.05, w * 0.037, w * 0.026][L]);
  const layers = [0, 1, 2].map((L) => `<path d="${out[L].join('')}" stroke="${P[L]}" stroke-width="${sw(L)}" stroke-linecap="round" fill="none"/>`).join('');
  const flicks = `<path d="${out[3].join('')}" stroke="${P[3]}" stroke-width="${f(w * 0.014)}" stroke-linecap="round" fill="none" opacity=".8"/>`;
  const snowP = snow ? `<path d="${snowS.join('')}" stroke="#eef3f8" stroke-width="${f(Math.max(2.2, w * 0.03))}" stroke-linecap="round" fill="none" opacity="${pal === 'near' ? 0.95 : 0.6}"/>` : '';
  return `<g>${trunkPath}${layers}${flicks}${snowP}</g>`;
}


// Detailed tree: thin crayon lines. Hatched dark body, many slim branches with needles on both sides,
// moonlit highlights from the left, and crisp snow clumps riding the upper side of branch tips.
// Same silhouette as tree (cx, top, h, w, tiers) so anything placed on that tree still lines up.
// trunkLength: how far the trunk reaches below the lowest branches, in the picture's own units (default: a short stub).
export function treeFine({ seed = 1, cx = 100, top = 10, h = 200, w = 140, tiers = 4, density = 1, snow = 1, trunkLength }: Omit<TreeOptions, 'pal' | 'trunk'> & { trunkLength?: number }): string {
  const r = rng(seed);
  const u = w / 320;
  const tierH = h / (tiers - 0.35 * (tiers - 1));
  const C: Record<string, string[]> = { hatch: [], hatch2: [], snowTop: [], snowThin: [], deep: [], mid: [], front: [], lite: [], tip: [], snowSh: [], snow: [], snowDot: [], bark: [], barkLite: [] };
  const seg = (k: string, x1: number, y1: number, x2: number, y2: number) => C[k].push(`M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`);

  // trunk: bundle of thin bark strokes
  const ty = top + h, tw = w * 0.075, tl = trunkLength ?? tierH * 0.16;
  for (let i = 0; i < 14; i++) {
    const x = cx - tw / 2 + (i / 13) * tw + (r() - 0.5) * u;
    C[i < 5 ? 'barkLite' : 'bark'].push(`M${f(x)} ${f(ty - tierH * 0.12)}Q${f(x + (r() - 0.5) * 2 * u)} ${f(ty + (tl - tierH * 0.16))} ${f(x + (x - cx) * 0.18)} ${f(ty + tl)}`);
  }

  // one twig with needles on both sides; layer picks depth colour, side picks moonlight
  function twig(sx: number, sy: number, ex: number, ey: number, side: number, layer: number, snowP: number, bend: number, stem0 = 0) {
    const qx = (sx + ex) / 2 + side * Math.abs(ex - sx) * 0.08;
    const qy = (sy + ey) / 2 - Math.abs(ey - sy) * 0.2 - bend;
    const key = layer < 0.3 ? 'deep' : layer < 0.72 ? 'mid' : 'front';
    const lit = side === -1 ? 0.5 : 0.16;
    const B = (tt: number): [number, number] => { const a = 1 - tt; return [a * a * sx + 2 * a * tt * qx + tt * tt * ex, a * a * sy + 2 * a * tt * qy + tt * tt * ey]; };
    // the stem near the trunk stays hidden behind foliage
    const [bx, by] = B(stem0);
    C[key].push(stem0 ? `M${f(bx)} ${f(by)}L${f(B(stem0 + 0.5)[0])} ${f(B(stem0 + 0.5)[1])}L${f(ex)} ${f(ey)}` : `M${f(sx)} ${f(sy)}Q${f(qx)} ${f(qy)} ${f(ex)} ${f(ey)}`);
    // snow: a light, uneven dusting along part of the twig's upper side
    const snowy = snow && r() < snowP * snow;
    const sa0 = 0.25 + r() * 0.35, sa1 = Math.min(1, sa0 + 0.25 + r() * 0.45);
    const len = Math.hypot(ex - sx, ey - sy);
    const steps = Math.max(3, Math.round(len / (3.4 * u)));
    for (let k = 1; k <= steps; k++) {
      const tt = k / steps;
      if (tt < stem0) continue;
      const [px, py] = B(tt), [nx, ny] = B(Math.min(1, tt + 0.02));
      let dx = nx - px, dy = ny - py; const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
      const nl = (3.5 + 6 * (1 - tt * 0.6)) * u * Math.min(1, 0.4 + len / (60 * u)) * (0.8 + r() * 0.4);
      const inSnow = snowy && tt >= sa0 && tt <= sa1;
      for (const up of [-1, 1]) {
        const ang = (up === -1 ? 0.7 : 0.95) + (r() - 0.5) * 0.4;
        const ox = -dy * up * side, oy = dx * up * side;
        const vx = dx * Math.cos(ang) + ox * Math.sin(ang);
        const vy = dy * Math.cos(ang) + oy * Math.sin(ang) + (up === 1 ? 0.25 : 0);
        let kk = key;
        if (up === -1 && r() < lit) kk = r() < 0.22 ? 'tip' : 'lite';
        seg(kk, px, py, px + vx * nl, py + vy * nl);
        // snow catches on the upper needles, thinning toward the ends of the patch
        if (inSnow && vy < 0.2) {
          const edge = Math.min(tt - sa0, sa1 - tt) / ((sa1 - sa0) / 2);
          if (r() < 0.35 + 0.5 * edge) {
            const q = 0.25 + r() * 0.6, sl = nl * (0.35 + r() * 0.4);
            const x0 = px + vx * nl * q, y0 = py + vy * nl * q - 0.7 * u;
            C[r() < 0.55 * edge + 0.15 ? 'snow' : 'snowThin'].push(`M${f(x0)} ${f(y0)}l${f(dx * sl)} ${f(dy * sl - 0.2 * u)}`);
            if (r() < 0.25) C.snowSh.push(`M${f(x0)} ${f(y0 + 1.2 * u)}l${f(dx * sl * 0.8)} ${f(dy * sl * 0.8)}`);
          }
        }
      }
      if (inSnow && r() < 0.3) C.snowDot.push(`M${f(px + (r() - 0.5) * 4 * u)} ${f(py - (0.5 + r() * 2) * u)}l${f(0.6 * u)} 0`);
    }
    // a few loose flecks on twigs that did not catch a patch
    if (!snowy && snow && r() < 0.25) for (let k = 0; k < 2; k++) { const [x, y] = B(0.4 + r() * 0.55); C.snowDot.push(`M${f(x)} ${f(y - u)}l${f(0.6 * u)} 0`); }
  }

  C.deep.push(`M${f(cx)} ${f(top - 3 * u)}L${f(cx)} ${f(top + tierH * 0.6)}`);
  for (let t = 0; t < tiers; t++) {
    const y0 = top + t * tierH * 0.65;
    const y1 = y0 + tierH;
    const hw = (w / 2) * (0.38 + 0.62 * ((t + 1) / tiers));
    const half = (y: number) => hw * Math.pow(Math.max(0, (y - y0) / (y1 - y0)), 0.8);
    const inside = (x: number, y: number) => y > y0 && y < y1 && Math.abs(x - cx) < Math.max(half(y) * 0.9, 6 * u);

    // 1) crayon hatching gives the tier a dark body so the sky does not show through
    const hn = Math.round(hw * tierH * 0.06 * density / (u * u));
    for (let i = 0; i < hn; i++) {
      const x = cx + (r() * 2 - 1) * hw, y = y0 + r() * tierH;
      if (!inside(x, y)) continue;
      const L = (4 + r() * 5) * u;
      seg(r() < 0.5 ? 'hatch' : 'hatch2', x, y, x + L * 0.7, y + L * 0.7);
    }

    // collect twigs, then draw back-to-front by layer
    const list: Parameters<typeof twig>[] = [];
    // 2) long side branches from the trunk out to the silhouette
    const nb = Math.round((8 + t * 4) * density);
    for (let b = 0; b < nb; b++) {
      const sy = y0 + tierH * (0.05 + 0.6 * r());
      const ey = Math.min(y1 - tierH * 0.02, sy + tierH * (0.25 + 0.3 * r()));
      const reach = 0.92 + r() * 0.14, lay = r(), off = 1.5 * u * r(), stem = 0.18 + r() * 0.12;
      // top tier: branches come in mirrored pairs with the same snow, so both sides of the tip match
      const pair = t === 0;
      const snowP = pair ? (r() < 0.7 ? 1 : 0) : 0.5;
      const sides = pair ? [-1, 1] : [r() < 0.5 ? -1 : 1];
      for (const side of sides) list.push([cx + side * off, sy, cx + side * half(ey) * reach, ey, side, lay, snowP, tierH * 0.05, stem]);
    }
    // 3) short sprays coming toward the viewer, filling the face of the tier
    const ns = Math.round((14 + t * 9) * density);
    for (let i = 0; i < ns; i++) {
      let x: number, y: number, g = 0;
      do { x = cx + (r() * 2 - 1) * hw; y = y0 + tierH * (0.15 + 0.8 * r()); } while (!inside(x, y) && ++g < 20);
      const side = x < cx ? -1 : 1;
      const L = (12 + r() * 16) * u;
      const ang = 0.35 + r() * 0.55; // outward and down
      list.push([x, y, x + side * L * Math.cos(ang), y + L * Math.sin(ang), side, 0.25 + r() * 0.75, 0.32, 2 * u]);
    }
    // 4) dense foliage down the centre column, from the very top of the tier, so the middle reads as full
    const nc = Math.round((22 + t * 10) * density);
    for (let i = 0; i < nc; i++) {
      const q = Math.pow(r(), 0.85);
      const y = y0 + tierH * (0.02 + 0.93 * q);
      const span = Math.max(7 * u, Math.min(half(y) * 0.95, 34 * u));
      const x = cx + (r() * 2 - 1) * span;
      const side = r() < 0.5 ? -1 : 1;
      const L = (7 + r() * 9 + q * 8) * u;
      const ang = 0.6 + r() * 0.7;
      list.push([x, y, x + side * L * Math.cos(ang), y + L * Math.sin(ang), side, 0.35 + r() * 0.65, 0.18, 1.5 * u]);
    }
    // 5) band just under the tier above: where the skirts meet, fill it across its full width
    const nu = Math.round((18 + t * 8) * density);
    for (let i = 0; i < nu; i++) {
      const y = y0 + tierH * (0.28 + 0.34 * r());
      const x = cx + (r() * 2 - 1) * half(y) * 0.92;
      const side = x < cx ? -1 : 1;
      const L = (8 + r() * 10) * u;
      const ang = 0.45 + r() * 0.6;
      list.push([x, y, x + side * L * Math.cos(ang), y + L * Math.sin(ang), side, 0.2 + r() * 0.6, 0.15, 1.5 * u]);
    }
    // apex: a leader shoot with tufts so the tip under the star is solid
    if (t === 0) {
      for (let i = 0; i < Math.round(13 * density); i++) {
        const y = top - 2 * u + r() * tierH * 0.45;
        const dxo = r() * Math.max(2.5 * u, half(y) * 0.55);
        const L = (5 + r() * 8) * u;
        const ang = 0.75 + r() * 0.6, lay = 0.3 + r() * 0.7, snowP = r() < 0.35 ? 1 : 0;
        for (const side of [-1, 1]) {
          const x = cx + side * dxo;
          list.push([x, y, x + side * L * Math.cos(ang), y + L * Math.sin(ang), side, lay, snowP, u]);
        }
      }
    }
    list.sort((p, q) => p[5] - q[5]).forEach((a) => twig(...a));
  }
  const P = (k: string, col: string, wd: number, op = 1) => (C[k].length ? `<path d="${C[k].join('')}" stroke="${col}" stroke-width="${f(wd * u)}" stroke-linecap="round" stroke-linejoin="round" fill="none"${op < 1 ? ` opacity="${op}"` : ''}/>` : '');
  const body = P('bark', '#3b2618', 2.2) + P('barkLite', '#6b4a33', 1.6)
    + P('hatch', '#0d2a20', 3.2) + P('hatch2', '#17402f', 2.8)
    + P('deep', '#123a2c', 1.5) + P('mid', '#1f5a42', 1.4) + P('front', '#2e7a54', 1.3)
    + P('lite', '#5ea476', 1.2) + P('tip', '#a6d79c', 1.1, 0.9);
  const snowL = P('snowSh', '#8fa6c2', 1.3, 0.6) + P('snowThin', '#e4ecf6', 1.5, 0.9) + P('snow', '#f8fbff', 2.1) + P('snowDot', '#fbfdff', 1.8, 0.9);
  return `<g filter="url(#crayon-fine)">${body}</g><g filter="url(#crayon-snow)">${snowL}</g>`;
}

// A row of small trees forming a forest band. Returns SVG content for a viewBox width W, ground y G.
export function forest({ seed = 9, W = 1600, G = 400, rows = [['far', 34, 120], ['mid', 22, 170], ['near', 12, 230]] }: { seed?: number; W?: number; G?: number; rows?: [Pal, number, number][] }): string {
  const r = rng(seed);
  let s = '';
  rows.forEach(([pal, count, hMax], ri) => {
    let g = '';
    for (let i = 0; i < count; i++) {
      const h = hMax * (0.55 + r() * 0.45);
      const x = (i + r() * 0.7) * (W / count);
      const base = G - ri * 6 + (r() - 0.5) * 10;
      g += tree({ seed: (seed * 131 + ri * 977 + i * 31) | 0, cx: x, top: base - h, h, w: h * (0.5 + r() * 0.12), tiers: 3 + (h > 150 ? 1 : 0), pal, snow: pal === 'far' ? 0.6 : 0.9, density: 0.7, trunk: pal !== 'far' });
    }
    s += `<g filter="url(#crayon)">${g}</g>`;
    // drift of piled snow in front of each row
    const y = G - ri * 6 + 6;
    let d = `M0 ${y}`;
    for (let x = 0; x <= W; x += 80) d += `Q${x + 40} ${f(y - 10 - r() * 12)} ${x + 80} ${f(y + (r() - 0.5) * 6)}`;
    s += `<path d="${d}L${W} ${G + 200}L0 ${G + 200}Z" fill="${['#2a3a55', '#4a5b78', '#dfe7f1'][ri]}" opacity="${[0.6, 0.55, 1][ri]}" filter="url(#crayon)"/>`;
  });
  return s;
}

// Snow on a canvas. Stops on reduced motion (draws one still frame) and while the tab is hidden.
export function snow(canvas: HTMLCanvasElement, { density = 1, speed = 1, colors = ['#f3f6fa'] }: { density?: number; speed?: number; colors?: string[] } = {}): () => void {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ctx = canvas.getContext('2d')!;
  let flakes: { x: number; y: number; z: number; ph: number }[] = [];
  let w = 0, h = 0, raf = 0;
  const dpr = Math.min(2, devicePixelRatio || 1);
  function size() {
    w = canvas.clientWidth; h = canvas.clientHeight;
    if (!w || !h) { sync(); return; }
    canvas.width = w * dpr; canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.round((w * h) / 9000 * density);
    const r = rng(42);
    flakes = Array.from({ length: n }, () => ({ x: r() * w, y: r() * h, z: 0.3 + r() * 0.7, ph: r() * 6.28 }));
    draw(0);
    sync();
  }
  function draw(dt: number) {
    ctx.clearRect(0, 0, w, h);
    for (const [i, p] of flakes.entries()) {
      if (dt) {
        p.y += (14 + 26 * p.z) * speed * dt;
        p.ph += dt * 0.8;
        p.x += Math.sin(p.ph) * 0.25 * p.z;
        if (p.y > h + 4) { p.y = -4; p.x = Math.random() * w; }
      }
      ctx.globalAlpha = 0.35 + 0.6 * p.z;
      ctx.fillStyle = colors[i % colors.length];
      ctx.beginPath(); ctx.arc(p.x, p.y, 0.6 + 1.9 * p.z, 0, 6.283); ctx.fill();
    }
  }
  let last = 0;
  function loop(t: number) {
    const dt = last ? Math.min(0.05, (t - last) / 1000) : 0;
    last = t;
    draw(dt);
    raf = requestAnimationFrame(loop);
  }
  function sync() {
    cancelAnimationFrame(raf);
    raf = 0; last = 0;
    if (!reduce.matches && !document.hidden && w > 0 && h > 0) raf = requestAnimationFrame(loop);
  }
  const ro = new ResizeObserver(size);
  ro.observe(canvas);
  size();
  reduce.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  return () => {
    cancelAnimationFrame(raf);
    ro.disconnect();
    reduce.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', sync);
  };
}

// ---------- card motifs (front of each template) ----------
const BG: Record<string, string> = { snowflake: '#18324a', sled: '#3a1a1f', house: '#2c2118', snowman: '#1a2f33', tree: '#132a22', cookie: '#33241a' };
export const templateBg = (id: string): string => BG[id] || '#1a2740';
// The drawing in the middle of a card's front, in the card's 120x160 box. The village map stands some of them in the snow.
export function motifArt(id: string, accent: string, seed = 1): string {
  accent = esc(accent);
  let m = '';
  const st = `stroke="${accent}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none"`;
  switch (id) {
    case 'snowflake':
      m = `<g ${st.replace(accent, '#cfe3f3')} transform="translate(60 72)">${[0, 60, 120].map((a) => `<g transform="rotate(${a})"><path d="M0 -34V34M-10 -24L0 -16L10 -24M-10 24L0 16L10 24"/></g>`).join('')}</g>`;
      break;
    case 'sled':
      m = `<g ${st}><path d="M24 104H92Q104 104 102 92"/><path d="M34 104V90M80 104V90"/><path d="M28 90H88L82 70H38Z" fill="${accent}" fill-opacity=".85"/></g><path d="M40 70 L46 50 L58 48 L70 50 L76 70" stroke="#c9a46a" stroke-width="5" fill="#7a3b2a" stroke-linejoin="round"/>`;
      break;
    case 'house':
      m = `<g stroke-linecap="round" stroke-linejoin="round"><path d="M30 112V70H90V112Z" fill="#6b4a33" stroke="#2a1a10" stroke-width="3"/><path d="M22 72L60 40L98 72" fill="none" stroke="${accent}" stroke-width="7"/><path d="M24 68Q60 34 96 68" stroke="#eef3f8" stroke-width="5" fill="none"/><rect x="44" y="80" width="16" height="16" fill="#f6cf7a"/><rect x="66" y="88" width="12" height="24" fill="#3a2418"/></g><circle cx="52" cy="88" r="22" fill="url(#glow)"/>`;
      break;
    case 'snowman':
      m = `<g stroke="#cfd9e6" stroke-width="3" fill="#f3f6fa"><circle cx="60" cy="96" r="22"/><circle cx="60" cy="60" r="15"/></g><path d="M60 62l10 3-10 2" fill="#e2833a"/><path d="M44 74Q60 82 76 74" stroke="${accent}" stroke-width="6" fill="none" stroke-linecap="round"/><circle cx="55" cy="56" r="2" fill="#1b2433"/><circle cx="65" cy="56" r="2" fill="#1b2433"/><path d="M38 88L20 76M82 88L100 76" stroke="#6b4a33" stroke-width="3" stroke-linecap="round"/>`;
      break;
    case 'tree':
      m = tree({ seed: seed * 7 + 3, cx: 60, top: 26, h: 92, w: 76, tiers: 3, density: 0.55 }) + `<path d="M60 18l3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z" fill="#f6cf7a"/>`;
      break;
    case 'cookie':
      m = `<g transform="translate(9.6 10.4) scale(.84)" stroke-linecap="round" stroke-linejoin="round"><path d="M53 57A16 16 0 1 1 67 57Q80 59 90 62A7 7 0 0 1 88 76L73 75Q73 84 75 91L84 106A7 7 0 0 1 72 114L60 99L48 114A7 7 0 0 1 36 106L45 91Q47 84 47 75L32 76A7 7 0 0 1 30 62Q40 59 53 57Z" fill="${accent}" stroke="#5a3520" stroke-width="2"/><path d="M56.5 47q3.5 3 7 0" stroke="#f3f6fa" stroke-width="2.2" fill="none"/><path d="M33 64l-1 10M87 64l1 10M41 101l8 6M79 101l-8 6" stroke="#f3f6fa" stroke-width="3" fill="none"/><g fill="#2a1a10"><circle cx="54" cy="40" r="2"/><circle cx="66" cy="40" r="2"/></g><g fill="#f3f6fa"><circle cx="60" cy="69" r="2.6"/><circle cx="60" cy="80" r="2.6"/></g></g>`;
      break;
  }
  return m;
}
export function motif(id: string, accent: string, seed = 1): string {
  const r = rng(seed + id.length * 17);
  const snowDots = Array.from({ length: 14 }, () => `<circle cx="${f(r() * 120)}" cy="${f(r() * 120)}" r="${f(0.8 + r() * 1.6)}" fill="#f3f6fa" opacity="${f(0.4 + r() * 0.5)}"/>`).join('');
  const ground = `<path d="M-5 132 Q30 122 60 128 T125 126 L125 165 L-5 165Z" fill="#e9eef5" filter="url(#crayon)"/>`;
  const m = motifArt(id, accent, seed);
  return `<svg viewBox="0 0 120 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="120" height="160" fill="${templateBg(id)}"/>${snowDots}<g filter="url(#crayon)">${m}</g>${ground}</svg>`;
}

// ---------- stickers ----------
export function sticker(id: string): string {
  const S: Record<string, string> = {
    star: `<path d="M20 4l4.5 10 10.5 1-8 7 2.5 10.5L20 27l-9.5 5.5L13 22 5 15l10.5-1z" fill="#f6cf7a" stroke="#b88a2e" stroke-width="1.5"/>`,
    ribbon: `<path d="M20 20L8 10Q4 14 8 22L20 20L32 10Q36 14 32 22Z M20 20L12 34M20 20L28 34" fill="#d9383a" stroke="#8a1f22" stroke-width="2" stroke-linejoin="round"/>`,
    bell: `<path d="M12 28Q12 12 20 10Q28 12 28 28Z" fill="#e6b84c" stroke="#8a6420" stroke-width="2"/><circle cx="20" cy="31" r="3" fill="#8a6420"/>`,
    holly: `<path d="M8 20Q14 10 20 18Q26 10 32 20Q26 24 20 20Q14 24 8 20Z" fill="#2f7a4e" stroke="#123a24" stroke-width="1.5"/><circle cx="18" cy="22" r="3" fill="#d9383a"/><circle cx="23" cy="23" r="3" fill="#d9383a"/>`,
    candle: `<rect x="15" y="16" width="10" height="20" rx="2" fill="#f4efe4" stroke="#c8b89a" stroke-width="1.5"/><path d="M20 6Q25 12 20 15Q15 12 20 6Z" fill="#f6a93b"/>`,
    mitten: `<path d="M12 34V16Q12 8 20 8Q28 8 28 18V34Z M28 20Q34 18 33 24L28 28" fill="#c63428" stroke="#7a1d16" stroke-width="2"/><path d="M12 30H28" stroke="#f4efe4" stroke-width="4"/>`,
    candy: `<path d="M14 34V14Q14 6 21 6Q28 6 28 13" fill="none" stroke="#f4efe4" stroke-width="6" stroke-linecap="round"/><path d="M14 30V26M14 20V16M17 9L19 7M25 7L27 10" stroke="#d9383a" stroke-width="6"/>`,
    wreath: `<circle cx="20" cy="20" r="11" fill="none" stroke="#2f7a4e" stroke-width="7" stroke-dasharray="3 2"/><path d="M16 31L20 27L24 31" fill="#d9383a"/><circle cx="20" cy="9" r="2" fill="#d9383a"/>`,
  };
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><g filter="url(#crayon)">${S[id] || ''}</g></svg>`;
}

// ---------- gift box ----------
// art: optional drawing (data URL, 80x80 box space) painted on the wrapping, clipped to the body and the lid.
// It lives inside the tilted group so it tilts with the box; the lid half moves with the lid.
// It lies over the box and outside the crayon filter, as on the editor's canvas: the filter would roughen pen lines.
let giftUid = 0;
export const giftTilt = (seed = 1): number => f((rng(seed)() - 0.5) * 6);
export function gift(box: string, ribbon: string, size = 64, seed = 1, art = ''): string {
  box = esc(box); ribbon = esc(ribbon); art = esc(art);
  const tilt = giftTilt(seed);
  const id = `gc${++giftUid}`;
  const img = (clip: string) => (art ? `<image href="${art}" x="0" y="0" width="80" height="80" clip-path="url(#${id}${clip})" preserveAspectRatio="none"/>` : '');
  return `<svg viewBox="0 0 80 80" width="${size}" height="${size}" aria-hidden="true">${art ? `<defs><clipPath id="${id}b"><rect x="14" y="36" width="52" height="38" rx="3"/></clipPath><clipPath id="${id}l"><rect x="10" y="26" width="60" height="12" rx="3"/></clipPath></defs>` : ''}<g transform="rotate(${tilt} 40 50)">
    <g filter="url(#crayon)"><rect x="14" y="36" width="52" height="38" rx="3" fill="${box}" stroke="rgb(0 0 0 / .35)" stroke-width="2"/>
    <rect x="35" y="36" width="10" height="38" fill="${ribbon}"/></g>${img('b')}
    <g class="lid"><g filter="url(#crayon)"><rect x="10" y="26" width="60" height="12" rx="3" fill="${box}" stroke="rgb(0 0 0 / .35)" stroke-width="2"/>
    <rect x="35" y="26" width="10" height="12" fill="${ribbon}"/>
    <path d="M40 26Q26 10 24 20Q24 28 40 26Q54 28 56 20Q54 10 40 26Z" fill="${ribbon}" stroke="rgb(0 0 0 / .3)" stroke-width="1.5"/>
    <path d="M12 28Q40 22 68 28" stroke="#eef3f8" stroke-width="3" fill="none" stroke-linecap="round" opacity=".85"/></g>${img('l')}</g>
  </g></svg>`;
}

// Only the wrapping takes paint: the body and the lid of the 80x80 box.
export function clipToWrapping(ctx: CanvasRenderingContext2D, size: number) {
  const k = size / 80
  ctx.beginPath()
  ctx.rect(14 * k, 36 * k, 52 * k, 38 * k)
  ctx.rect(10 * k, 26 * k, 60 * k, 12 * k)
  ctx.clip()
}

// A theme's own hand for the drawing tool of the card and the box, a segment at a time; null keeps the crayon's grains.
export const brushStroke = null as ((ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, width: number, color: string, random: () => number) => void) | null;

// ---------- house (village) ----------
export function house(seed: number, roof: string, lit = true): string {
  roof = esc(roof);
  const r = rng(seed);
  const wall = ['#5a3f2e', '#4a3a48', '#3e4a5a', '#5a4632'][Math.floor(r() * 4)];
  const chimney = r() < 0.6;
  return `<svg viewBox="0 0 100 92" aria-hidden="true">
    ${lit ? '<ellipse cx="50" cy="66" rx="46" ry="26" fill="url(#glow)"/>' : ''}
    <g filter="url(#crayon)" stroke-linejoin="round" stroke-linecap="round">
    ${chimney ? `<rect x="64" y="18" width="10" height="22" fill="#5b3a2a"/><path d="M62 18h14" stroke="#eef3f8" stroke-width="4"/>` : ''}
    <rect x="20" y="44" width="60" height="38" fill="${wall}" stroke="rgb(0 0 0 / .4)" stroke-width="2"/>
    <path d="M12 48L50 18L88 48" fill="${roof}" stroke="rgb(0 0 0 / .4)" stroke-width="2"/>
    <path d="M12 48Q30 30 50 18Q70 30 88 48" stroke="#eef3f8" stroke-width="6" fill="none"/>
    <rect x="30" y="54" width="14" height="13" fill="${lit ? '#f6cf7a' : '#27324a'}"/>
    <path d="M37 54v13M30 60h14" stroke="rgb(0 0 0 / .35)" stroke-width="1.5"/>
    <rect x="56" y="58" width="13" height="24" fill="#3a2418"/>
    <path d="M8 84Q50 76 92 84" stroke="#eef3f8" stroke-width="6" fill="none"/>
    </g></svg>`;
}

// ---------- decorations of the village and the room (features/group/village.ts) ----------
// Only what a theme changes is here; the Toss build has its own of each (seollal.ts).
export const ROOFS = ['#9e2a2b', '#1f5c44', '#2b5b84', '#c68b39', '#7a2e46', '#264653', '#8c3b4a']

// What stands on a village spot with no house yet: art of 120 units, scaled to fit, on (x, y).
const stand = (art: string, x: number, y: number, s: number, foot: number) =>
  `<g transform="translate(${f(x - 60 * s)} ${f(y - foot * s)}) scale(${s})">${art}</g>`
export const villageProps: ((x: number, y: number) => string)[] = [
  (x, y) => stand(`<g filter="url(#crayon)">${motifArt('snowman', '#c63428')}</g>`, x, y, 0.5, 118),
  (x, y) => stand(`<g filter="url(#crayon)">${motifArt('sled', '#c63428')}</g>`, x, y, 0.5, 106),
  (x, y) =>
    ([[-34, 0], [-2, 1]] as const)
      .map(([dx, flip]) => `<g transform="translate(${f(x + dx + flip * 36)} ${f(y - 40)}) scale(${flip ? -1 : 1} 1.1)">${sticker('candy').replace('<svg ', '<svg width="36" height="36" ')}</g>`)
      .join(''),
]

// The gold star over the member's own house.
export const topper = (x: number, y: number, s = 1) =>
  `<path transform="translate(${f(x)} ${f(y)}) scale(${s})" d="M0 -10l3 6.5 7 .8-5.2 4.7 1.5 7L0 5.5-6.3 9l1.5-7L-10 -2.7l7-.8z" fill="#f6cf7a" stroke="#b88a2e" stroke-width="1"/>`

// The plaza tree's baubles and star, over a tree whose foot is at (x, y).
export const plazaDecor = (x: number, y: number): string =>
([[-16, -58, '#c63428'], [18, -40, '#f2c46d'], [-24, -20, '#3a7ca5'], [22, -10, '#c63428'], [-4, -84, '#f2c46d']] as const)
    .map(([dx, dy, c]) => `<circle cx="${f(x + dx)}" cy="${f(y + dy)}" r="3.5" fill="${c}"/>`)
    .join('') +
  topper(x, y - 104, 1.2)

// The tree in a house.
export const roomTree = (): string => `${treeFine({ seed: 33, cx: 290, top: 40, h: 220, w: 170, tiers: 4, density: 1, snow: 0.35, trunkLength: 42 })}
    ${([[260, 110, '#c63428'], [312, 140, '#f2c46d'], [272, 186, '#3a7ca5'], [320, 214, '#f2c46d'], [250, 230, '#c63428']] as const).map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="5" fill="${c}"/>`).join('')}
    <path d="M290 30l4 9 9 1-7 6 2 9-8-4-8 4 2-9-7-6 9-1z" fill="#f6cf7a"/>`

const pineSprig = Array.from({ length: 9 }, (_, i) => {
  const a = -2.4 + i * 0.42
  return `<path d="M214 272l${f(Math.cos(a) * 20)} ${f(Math.sin(a) * 14)}"/>`
}).join('')

// The sleigh's far side and near side, around x = 160.
export const sleighBack = `<path d="M106 236Q160 246 214 222L216 270L106 270Z" fill="#5a1417"/>
    <path d="M150 238L212 220" stroke="#efe4cc" stroke-width="3" stroke-linecap="round"/>
    ${[160, 176, 192, 206].map((x) => `<path d="M${x} ${f(236 - (x - 150) * 0.29)}V${f(250 - (x - 150) * 0.2)}" stroke="#efe4cc" stroke-width="2.2" stroke-linecap="round"/>`).join('')}`
export const sleighFront = `<path d="M104 300L96 318M140 302L136 318M184 302L186 318M222 300L228 318" stroke="#6f5a48" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M84 318H238Q252 318 250 306" stroke="#4e3322" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M84 318Q60 318 60 300Q60 288 72 290Q80 292 76 300" stroke="#4e3322" stroke-width="6" fill="none" stroke-linecap="round"/>
    <path d="M62 296Q62 286 72 288" stroke="#eef3f8" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M150 317H178M206 317H226" stroke="#eef3f8" stroke-width="2.5" stroke-linecap="round"/>
    <path d="M90 248C88 278 98 302 124 302H222Q240 302 240 284V214Q240 196 226 196Q212 198 216 210Q220 218 228 214L228 226Q196 250 156 256Q122 260 102 244Z" fill="#b8282d" stroke="#5a1417" stroke-width="2.5"/>
    <path d="M102 244Q122 260 156 256Q196 250 228 226" stroke="#f1e7d2" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M106 266Q150 276 232 258M110 284Q170 292 234 280" stroke="#d9564e" stroke-width="3" fill="none" stroke-linecap="round" opacity=".75"/>
    <path d="M216 210Q214 198 226 196Q240 196 240 212" stroke="#f1e7d2" stroke-width="3.5" fill="none" stroke-linecap="round"/>
    <path d="M102 246C84 246 72 236 76 222C80 210 98 212 98 224C98 232 88 232 88 226" fill="none" stroke="#b8282d" stroke-width="12" stroke-linecap="round"/>
    <path d="M78 216C84 208 98 212 99 222" fill="none" stroke="#eef3f8" stroke-width="5" stroke-linecap="round"/>
    <path d="M128 302Q150 296 172 302" stroke="#eef3f8" stroke-width="4" fill="none" stroke-linecap="round"/>
    <g stroke="#1b5e43" stroke-width="2.4" stroke-linecap="round">${pineSprig}</g>
    <circle cx="210" cy="270" r="3.4" fill="#d9383a"/><circle cx="217" cy="266" r="3" fill="#d9383a"/><circle cx="219" cy="274" r="3" fill="#d9383a"/>
    <ellipse cx="224" cy="276" rx="5" ry="6" fill="#7a5236"/>`

// icons (1.5 stroke, 24 grid)
const I = (d: string) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const icon = {
  back: I('<path d="M15 5l-7 7 7 7"/>'),
  close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  tree: I('<path d="M12 3l5 7h-3l4 6H6l4-6H7z"/><path d="M12 16v5"/>'),
  cards: I('<rect x="4" y="5" width="11" height="15" rx="2"/><path d="M9 3h9a2 2 0 0 1 2 2v12"/>'),
  group: I('<path d="M4 11l8-6 8 6v9H4z"/><path d="M10 20v-5h4v5"/>'),
  me: I('<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>'),
  heart: I('<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>'),
  chat: I('<path d="M5 5h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/>'),
  heartFill: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z" fill="#ec6a62"/></svg>`,
  flag: I('<path d="M5 21V4h11l-2 4 2 4H5"/>'),
  share: I('<circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6"/>'),
  gift: I('<rect x="4" y="11" width="16" height="10" rx="1"/><path d="M3 7h18v4H3zM12 7v14M12 7c-5 0-5-5-2-4 1.5.5 2 4 2 4s.5-3.5 2-4c3-1 3 4-2 4z"/>'),
  info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>'),
  help: I('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8v.5M12 17h.01"/>'),
  lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  bell: I('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'),
  cal: I('<rect x="4" y="5" width="16" height="16" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  list: I('<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>'),
  menu: I('<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>'),
  left: I('<path d="M15 5l-7 7 7 7"/>'),
  right: I('<path d="M9 5l7 7-7 7"/>'),
  play: I('<path d="M8 5v14l11-7z"/>'),
  pause: I('<path d="M8 5v14M16 5v14"/>'),
  edit: I('<path d="M4 20h4L19 9l-4-4L4 16z"/>'),
  chev: I('<path d="M6 9l6 6 6-6"/>'),
  photo: I('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-8 8"/>'),
  music: I('<path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>'),
  snow: I('<path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 4l3 2 3-2M9 20l3-2 3 2"/>'),
  check: I('<path d="M5 12l5 5L20 7"/>'),
  copy: I('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>'),
};
export type IconName = keyof typeof icon

// Splits a whole <svg> string into its root attributes and its content, so <Art> renders the root as a real element
// and child selectors such as `.btn > svg` still match. null for a fragment (tree, forest) that goes inside an <svg>.
export function svgRoot(html: string): { attrs: Record<string, string>; inner: string } | null {
  const m = /^\s*<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/.exec(html)
  if (!m) return null
  const attrs: Record<string, string> = {}
  for (const [, name, value] of m[1].matchAll(/([\w:-]+)="([^"]*)"/g)) attrs[name] = value
  return { attrs, inner: m[2] }
}
