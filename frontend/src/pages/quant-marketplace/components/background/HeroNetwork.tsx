import { useEffect, useRef } from "react";

/**
 * A slowly turning network of linked nodes behind the hero headline (owner, 12 Dec 2026: the look «мережа»
 * in graphite and gold, «більше жовтого»; after the first release: it must fill the whole left block, turn
 * slowly and smoothly without distracting, and now and then a signal should cross it «як зірка яка падає і
 * згоряє»).
 *
 * Decoration only: it reads no data, draws nothing that stands for a market or a result, and takes no input
 * (`pointer-events: none`, `aria-hidden`). It stops while the hero is off screen or the tab is hidden.
 *
 * It moves for every visitor, including one whose system asks for reduced motion: the first release stood
 * still for them and the owner, who very likely has that setting, saw no motion at all. The motion is a slow
 * turn (one in 140 s) and short gold streaks; nothing flashes and nothing follows the pointer or the scroll.
 * Drawn about 25 times a second on a wide screen and 16 on a phone.
 */
const TAU = Math.PI * 2;
const TURN_MS = 140_000;   // one full turn of the sphere
const SWAY_MS = 96_000;    // one slow nod of its axis
const STREAKS = [{ every: 6100, lasts: 2600 }, { every: 8900, lasts: 2900 }, { every: 12700, lasts: 2400 }];

type Vec = [number, number, number];
type Rgb = [number, number, number];
const GOLD: Rgb = [214, 156, 22];
const GOLD_BRIGHT: Rgb = [248, 194, 58];
const GOLD_DEEP: Rgb = [190, 132, 10];
const GRAPHITE: Rgb = [112, 116, 152];
const INK: Rgb = [40, 36, 84];

const rgba = (c: Rgb, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
const rotY = (p: Vec, a: number): Vec => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
const rotX = (p: Vec, a: number): Vec => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];
/** A repeatable number in 0..1 for a seed: the same streak takes the same road on every frame. */
const chance = (seed: number) => { const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/**
 * Nodes spread evenly over a sphere, a link between every two that are near each other, and who neighbours
 * whom. Two sizes: the wide hero draws 140 nodes; a phone draws 84 at a lower frame rate and resolution,
 * because there the sphere is small (the links would crowd) and the processor is the scarce thing. Measured
 * on the live page with the processor slowed four times: the full figure at 40 frames a second kept it busy
 * almost all the time.
 */
type Net = { nodes: Vec[]; links: [number, number][]; next: number[][]; block: (i: number) => boolean; frameMs: number; scale: number };
function build(count: number, reach: number, blockEvery: number, frameMs: number, scale: number): Net {
  const nodes: Vec[] = Array.from({ length: count }, (_, i) => {
    const y = 1 - (2 * (i + 0.5)) / count, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  });
  const links: [number, number][] = [], next: number[][] = nodes.map(() => []);
  for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
    if (Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1], nodes[i][2] - nodes[j][2]) < reach) {
      links.push([i, j]); next[i].push(j); next[j].push(i);
    }
  }
  return { nodes, links, next, block: i => i % blockEvery === 4, frameMs, scale };
}
let wideNet: Net | null = null, phoneNet: Net | null = null;
const netFor = (narrow: boolean): Net => narrow
  ? (phoneNet ??= build(84, 0.52, 8, 60, 1.5))     // ~16 frames a second, canvas at no more than 1.5x
  : (wideNet ??= build(140, 0.4, 9, 40, 2));       // ~25 frames a second, canvas at no more than 2x
const CUBE_EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];

/** The road of one streak: a walk over five links that never turns back on itself. */
function road(net: Net, seed: number): number[] {
  let at = Math.floor(chance(seed) * net.nodes.length);
  const path = [at];
  for (let hop = 0; hop < 5; hop++) {
    const next = net.next[at].filter(n => !path.includes(n));
    if (!next.length) break;
    at = next[Math.floor(chance(seed * 1.7 + hop * 3.3) * next.length)];
    path.push(at);
  }
  return path;
}

export function HeroNetwork() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let W = 0, H = 0, dpr = 1, frame = 0, last = 0, running = false, onScreen = true;
    let net = netFor(false);

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      W = box.width; H = box.height;
      net = netFor(W < 700);
      dpr = Math.min(net.scale, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
    };

    const draw = (t: number) => {
      if (W < 40 || H < 40) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round";

      // The sphere is as large as the block it stands in: a little wider than the block is tall, so it
      // reaches both sides and is cut slightly at the top and the bottom.
      const narrow = W < 700;
      const cx = W * 0.52, cy = H * 0.5;
      const R = Math.min(W, H) * 0.56;
      const project = (p: Vec) => { const s = 3.2 / (3.2 + p[2]); return [cx + p[0] * R * s, cy + p[1] * R * s, s] as const; };
      const near = (z: number) => 0.42 + 0.58 * (1 - (z + 1) / 2);   // 1 at the front of the sphere, ~0.4 at the back

      // How much of a mark survives at a point: thinned out behind the text block and at the top and bottom,
      // so the headline stays readable. Worked out per mark instead of painting a veil over the canvas: three
      // canvas-wide gradient fills a frame were most of this drawing's cost (measured, 12 Dec 2026).
      const tx = W * (narrow ? 0.42 : 0.4), ty = H * (narrow ? 0.5 : 0.6), reach = W * (narrow ? 0.7 : 0.46);
      const deep = narrow ? 0.86 : 0.76, mid = narrow ? 0.66 : 0.5;
      const keep = (x: number, y: number) => {
        const q = Math.hypot(x - tx, y - ty) / reach;
        let k = 1 - (q <= 0.6 ? deep + (mid - deep) * (q / 0.6) : q < 1 ? mid * (1 - (q - 0.6) / 0.4) : 0);
        const v = y / H;
        if (v < 0.1) k *= 1 - 0.45 * (1 - v / 0.1);
        if (v > 0.88) k *= 1 - 0.85 * Math.min(1, (v - 0.88) / 0.12);
        return k;
      };

      const turn = (TAU * t) / TURN_MS, tilt = 0.36 + 0.12 * Math.sin((TAU * t) / SWAY_MS);
      const P = net.nodes.map(q => rotX(rotY(q, turn), tilt));
      const S = P.map(project);

      // Links: gold at the front, graphite at the back, so the sphere reads as a volume.
      for (const [i, j] of net.links) {
        const d = near((P[i][2] + P[j][2]) / 2);
        const k = keep((S[i][0] + S[j][0]) / 2, (S[i][1] + S[j][1]) / 2);
        if (k < 0.04) continue;
        ctx.strokeStyle = rgba(mix(GRAPHITE, GOLD, Math.min(1, d * 1.15)), (0.1 + 0.4 * d) * k);
        ctx.lineWidth = 0.6 + 0.9 * d;
        ctx.beginPath(); ctx.moveTo(S[i][0], S[i][1]); ctx.lineTo(S[j][0], S[j][1]); ctx.stroke();
      }

      const dot = (x: number, y: number, r: number, colour: Rgb, strength: number) => {
        const alpha = strength * keep(x, y);
        if (alpha < 0.03) return;
        ctx.fillStyle = rgba(colour, alpha * 0.22); ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(colour, alpha); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      };

      P.forEach((q, i) => {
        const d = near(q[2]);
        if (net.block(i)) {
          // A block: a small wireframe cube turning on its own, a touch faster than the sphere.
          const e = 0.036, ay = turn * 3 + i, corners: (readonly [number, number, number])[] = [];
          for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
            const local = rotX(rotY([x * e, y * e, z * e], ay), tilt);
            corners.push(project([q[0] + local[0], q[1] + local[1], q[2] + local[2]]));
          }
          ctx.strokeStyle = rgba(GOLD_DEEP, (0.4 + 0.55 * d) * keep(S[i][0], S[i][1])); ctx.lineWidth = 1.15;
          for (const [a, b] of CUBE_EDGES) { ctx.beginPath(); ctx.moveTo(corners[a][0], corners[a][1]); ctx.lineTo(corners[b][0], corners[b][1]); ctx.stroke(); }
          dot(S[i][0], S[i][1], 1.5 * S[i][2], GOLD_BRIGHT, 0.5 + 0.4 * d);
        } else {
          // Nodes breathe a little, each on its own slow beat.
          const beat = 0.85 + 0.15 * Math.sin(t / 2600 + i * 1.7);
          dot(S[i][0], S[i][1], (i % 5 === 0 ? 2.6 : 1.7) * S[i][2], i % 4 === 0 ? INK : GOLD, (0.35 + 0.55 * d) * beat);
        }
      });

      // Streaks: a bright head with a fading tail runs along five links, slows, and burns out in a small ring.
      STREAKS.forEach(({ every, lasts }, k) => {
        const round = Math.floor(t / every), age = t - round * every;
        if (age > lasts) return;
        const f = age / lasts, path = road(net, round * 13.37 + k * 101.3);
        if (path.length < 3) return;
        const along = (u: number) => {
          const x = Math.max(0, Math.min(0.9999, u)) * (path.length - 1), i = Math.floor(x), m = x - i;
          const a = P[path[i]], b = P[path[i + 1]];
          const q: Vec = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m];
          return { s: project(q), d: near(q[2]) };
        };
        const head = 1 - Math.pow(1 - f, 2.4);                              // quick at first, slowing as it burns out
        const life = Math.min(1, f / 0.08) * Math.min(1, (1 - f) / 0.3);     // fades in, then fades away
        let prev = along(head);
        for (let j = 1; j <= 30; j++) {
          const u = head - j * 0.017; if (u < 0) break;
          const here = along(u), fade = 1 - j / 30;
          const strength = life * fade * fade * (0.55 + 0.45 * here.d) * keep(here.s[0], here.s[1]);
          // a wide faint stroke under a narrow bright one stands for the glow: canvas shadows cost too much to paint
          ctx.strokeStyle = rgba(GOLD_BRIGHT, 0.2 * strength); ctx.lineWidth = 3 + 9 * fade;
          ctx.beginPath(); ctx.moveTo(prev.s[0], prev.s[1]); ctx.lineTo(here.s[0], here.s[1]); ctx.stroke();
          ctx.strokeStyle = rgba(GOLD_BRIGHT, 0.9 * strength); ctx.lineWidth = 0.6 + 3.6 * fade;
          ctx.beginPath(); ctx.moveTo(prev.s[0], prev.s[1]); ctx.lineTo(here.s[0], here.s[1]); ctx.stroke();
          prev = here;
        }
        const tip = along(head);
        dot(tip.s[0], tip.s[1], 4.2, GOLD_BRIGHT, life * (0.65 + 0.35 * tip.d));
        if (f > 0.72) {
          const burn = (f - 0.72) / 0.28;
          ctx.strokeStyle = rgba(GOLD_BRIGHT, 0.5 * (1 - burn) * keep(tip.s[0], tip.s[1])); ctx.lineWidth = 1.2;
          ctx.beginPath(); ctx.arc(tip.s[0], tip.s[1], 4 + 16 * burn, 0, TAU); ctx.stroke();
        }
      });

    };

    const tick = (now: number) => {
      if (!running) return;
      if (now - last >= net.frameMs) { last = now; draw(now); }
      frame = window.requestAnimationFrame(tick);
    };
    const sync = () => {
      const want = onScreen && !document.hidden;
      if (want && !running) { running = true; frame = window.requestAnimationFrame(tick); }
      if (!want && running) { running = false; window.cancelAnimationFrame(frame); }
    };

    measure(); draw(performance.now());
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { measure(); draw(performance.now()); }) : null;
    resize?.observe(canvas);
    const seen = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync(); }) : null;
    seen?.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    sync();

    return () => {
      running = false;
      window.cancelAnimationFrame(frame);
      resize?.disconnect();
      seen?.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div className="qx-hero-net" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
