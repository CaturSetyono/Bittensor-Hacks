"use client";

import { useEffect, useRef } from "react";

/** Animated halftone dot field for the hero panel. Dot size follows a slow moving wave; static when reduced motion is on. */
export function Halftone({ className = "", color = "#fff" }: { className?: string; color?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const GAP = 11;
    let raf = 0;
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      const s = t / 4200;
      for (let y = GAP / 2; y < h; y += GAP) {
        for (let x = GAP / 2; x < w; x += GAP) {
          const nx = x / w;
          const ny = y / h;
          // Brighter towards the right and bottom, where the headline is not.
          const base = Math.max(0, nx * 0.9 + ny * 0.5 - 0.35);
          const wave = Math.sin(nx * 7 + s) * Math.cos(ny * 5 - s * 0.8) * 0.5 + 0.5;
          const r = Math.min(GAP * 0.48, base * wave * GAP * 0.62);
          if (r < 0.35) continue;
          ctx.globalAlpha = Math.min(0.9, 0.25 + base * 0.6);
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };
    const loop = (t: number) => {
      draw(t);
      raf = requestAnimationFrame(loop);
    };
    resize();
    ctx.fillStyle = color;
    const ro = new ResizeObserver(() => {
      resize();
      ctx.fillStyle = color;
      if (still) draw(0);
    });
    ro.observe(canvas);
    if (still) draw(0);
    else raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [color]);
  return <canvas ref={ref} aria-hidden className={`pointer-events-none absolute inset-0 h-full w-full ${className}`} />;
}
