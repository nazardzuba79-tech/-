import { useEffect, useRef } from "react";

/**
 * A slowly turning network of linked nodes behind the hero headline (owner, 12 Dec 2026: the look «мережа»
 * in graphite and gold, «більше жовтого, і щоб дуже помаленьку крутилось чи мінялось»).
 *
 * Decoration only: it reads no data, draws nothing that stands for a market or a result, and takes no input
 * (`pointer-events: none`, `aria-hidden`). One turn takes two and a half minutes; what the eye catches is the
 * gold pulses moving along the links. It stops while the hero is off screen or the tab is hidden, and for a
 * visitor who asked the system for reduced motion it is a still picture.
 */
const TAU = Math.PI * 2;
const TURN_MS = 150_000;   // one full turn of the sphere
const SWAY_MS = 96_000;    // one slow nod of its axis
const FRAME_MS = 33;       // draw at most ~30 times a second

type Vec = [number, number, number];
type Rgb = [number, number, number];
const GOLD: Rgb = [214, 156, 22];
const GOLD_BRIGHT: Rgb = [246, 190, 52];
const GOLD_DEEP: Rgb = [190, 132, 10];
const GRAPHITE: Rgb = [112, 116, 152];
const INK: Rgb = [40, 36, 84];

const rgba = (c: Rgb, a: number) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [0, 1, 2].map(i => Math.round(a[i] + (b[i] - a[i]) * t)) as Rgb;
const rotY = (p: Vec, a: number): Vec => [p[0] * Math.cos(a) + p[2] * Math.sin(a), p[1], -p[0] * Math.sin(a) + p[2] * Math.cos(a)];
const rotX = (p: Vec, a: number): Vec => [p[0], p[1] * Math.cos(a) - p[2] * Math.sin(a), p[1] * Math.sin(a) + p[2] * Math.cos(a)];

// 54 nodes spread evenly over a sphere, and a link between every two that are near each other.
const NODES: Vec[] = Array.from({ length: 54 }, (_, i) => {
  const y = 1 - (2 * (i + 0.5)) / 54, r = Math.sqrt(1 - y * y), a = i * 2.399963;
  return [Math.cos(a) * r, y, Math.sin(a) * r];
});
const LINKS: [number, number][] = [];
for (let i = 0; i < NODES.length; i++) for (let j = i + 1; j < NODES.length; j++) {
  if (Math.hypot(NODES[i][0] - NODES[j][0], NODES[i][1] - NODES[j][1], NODES[i][2] - NODES[j][2]) < 0.62) LINKS.push([i, j]);
}
const CUBE_EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
const isBlock = (i: number) => i % 6 === 4;

export function HeroNetwork() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    let W = 0, H = 0, dpr = 1, frame = 0, last = 0, running = false, onScreen = true;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      dpr = Math.min(2, window.devicePixelRatio || 1);
      W = box.width; H = box.height;
      canvas.width = Math.max(1, Math.round(W * dpr));
      canvas.height = Math.max(1, Math.round(H * dpr));
    };

    const draw = (t: number) => {
      if (W < 40 || H < 40) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = "round";

      // On a wide hero the figure sits to the right of the headline; on a phone it rides in the upper corner.
      const narrow = W < 700;
      const cx = W * (narrow ? 0.8 : 0.7), cy = H * (narrow ? 0.27 : 0.36);
      const R = narrow ? Math.min(W * 0.5, H * 0.36) : Math.min(W, H) * 0.36;
      const project = (p: Vec) => { const s = 3.2 / (3.2 + p[2]); return [cx + p[0] * R * s, cy + p[1] * R * s, s] as const; };
      const near = (z: number) => 0.42 + 0.58 * (1 - (z + 1) / 2);   // 1 at the front of the sphere, ~0.4 at the back

      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 1.1);
      glow.addColorStop(0, rgba(GOLD_BRIGHT, 0.2)); glow.addColorStop(0.6, rgba(GOLD_BRIGHT, 0.07)); glow.addColorStop(1, rgba(GOLD_BRIGHT, 0));
      ctx.fillStyle = glow; ctx.fillRect(cx - R * 1.2, cy - R * 1.2, R * 2.4, R * 2.4);

      const turn = (TAU * t) / TURN_MS, tilt = 0.38 + 0.12 * Math.sin((TAU * t) / SWAY_MS);
      const P = NODES.map(q => rotX(rotY(q, turn), tilt));
      const S = P.map(project);

      // Links: gold at the front, graphite at the back, so the sphere reads as a volume.
      for (const [i, j] of LINKS) {
        const d = near((P[i][2] + P[j][2]) / 2);
        ctx.strokeStyle = rgba(mix(GRAPHITE, GOLD, Math.min(1, d * 1.15)), 0.12 + 0.42 * d);
        ctx.lineWidth = 0.6 + 0.9 * d;
        ctx.beginPath(); ctx.moveTo(S[i][0], S[i][1]); ctx.lineTo(S[j][0], S[j][1]); ctx.stroke();
      }

      const dot = (x: number, y: number, r: number, colour: Rgb, alpha: number) => {
        ctx.fillStyle = rgba(colour, alpha * 0.22); ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(colour, alpha); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        ctx.fillStyle = `rgba(255,255,255,${(alpha * 0.85).toFixed(3)})`; ctx.beginPath(); ctx.arc(x, y, r * 0.42, 0, TAU); ctx.fill();
      };

      P.forEach((q, i) => {
        const d = near(q[2]);
        if (isBlock(i)) {
          // A block: a small wireframe cube turning on its own, a touch faster than the sphere.
          const e = 0.075, ay = turn * 3 + i, corners: (readonly [number, number, number])[] = [];
          for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
            const local = rotX(rotY([x * e, y * e, z * e], ay), tilt);
            corners.push(project([q[0] + local[0], q[1] + local[1], q[2] + local[2]]));
          }
          ctx.strokeStyle = rgba(GOLD_DEEP, 0.4 + 0.55 * d); ctx.lineWidth = 1.15;
          for (const [a, b] of CUBE_EDGES) { ctx.beginPath(); ctx.moveTo(corners[a][0], corners[a][1]); ctx.lineTo(corners[b][0], corners[b][1]); ctx.stroke(); }
          dot(S[i][0], S[i][1], 1.6 * S[i][2], GOLD_BRIGHT, 0.5 + 0.4 * d);
        } else {
          // Nodes breathe a little, each on its own slow beat.
          const beat = 0.85 + 0.15 * Math.sin(t / 2600 + i * 1.7);
          dot(S[i][0], S[i][1], (i % 5 === 0 ? 2.8 : 1.8) * S[i][2], i % 4 === 0 ? INK : GOLD, (0.35 + 0.55 * d) * beat);
        }
      });

      // Gold pulses crossing one link at a time, as if a block were being passed across the network.
      for (let k = 0; k < 5; k++) {
        const phase = t / (5200 + k * 1100) + k * 0.23, f = phase % 1;
        const [a, b] = LINKS[(k * 37 + Math.floor(phase) * 11) % LINKS.length];
        dot(S[a][0] + (S[b][0] - S[a][0]) * f, S[a][1] + (S[b][1] - S[a][1]) * f, 3, GOLD_BRIGHT, 0.95 * Math.sin(Math.PI * f));
      }

      // The headline stays readable: the drawing is thinned out behind the text block and at the top and bottom.
      ctx.globalCompositeOperation = "destination-out";
      const tx = W * (narrow ? 0.4 : 0.34), ty = H * (narrow ? 0.66 : 0.6);
      const veil = ctx.createRadialGradient(tx, ty, 0, tx, ty, Math.max(W, H) * (narrow ? 0.5 : 0.44));
      veil.addColorStop(0, "rgba(0,0,0,0.88)"); veil.addColorStop(0.55, "rgba(0,0,0,0.64)"); veil.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = veil; ctx.fillRect(0, 0, W, H);
      const edge = ctx.createLinearGradient(0, 0, 0, H);
      edge.addColorStop(0, "rgba(0,0,0,0.5)"); edge.addColorStop(0.12, "rgba(0,0,0,0)"); edge.addColorStop(0.86, "rgba(0,0,0,0)"); edge.addColorStop(1, "rgba(0,0,0,0.9)");
      ctx.fillStyle = edge; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    };

    const tick = (now: number) => {
      if (!running) return;
      if (now - last >= FRAME_MS) { last = now; draw(now); }
      frame = window.requestAnimationFrame(tick);
    };
    const sync = () => {
      const want = onScreen && !document.hidden && !still?.matches;
      if (want && !running) { running = true; frame = window.requestAnimationFrame(tick); }
      if (!want && running) { running = false; window.cancelAnimationFrame(frame); }
      if (!want) draw(performance.now());   // a still picture, never an empty hole
    };

    measure(); draw(performance.now());
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => { measure(); draw(performance.now()); }) : null;
    resize?.observe(canvas);
    const seen = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; sync(); }) : null;
    seen?.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    still?.addEventListener?.("change", sync);
    sync();

    return () => {
      running = false;
      window.cancelAnimationFrame(frame);
      resize?.disconnect();
      seen?.disconnect();
      document.removeEventListener("visibilitychange", sync);
      still?.removeEventListener?.("change", sync);
    };
  }, []);

  return (
    <div className="qx-hero-net" aria-hidden="true">
      <canvas ref={ref} />
    </div>
  );
}
