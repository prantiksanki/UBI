"use client";

import { useEffect, useRef } from "react";

// Scrolling lines of text drawn as particles that react to the pointer. It joins two
// snippets: the particle physics of a "text particle" and the looping motion of a marquee.

export type ParticleLine = {
  words: string;
  /** Canvas font without the size, e.g. { style: "italic", family: "serif" }. */
  family: string;
  style?: string;
  weight?: number;
  color: string;
  /** Pixels per second; negative scrolls to the left. */
  speed: number;
};

const REACH = 100; // how close the pointer must be to pull a particle

type Row = {
  xs: Float32Array;
  ys: Float32Array;
  width: number;
  copies: number;
  // how far each particle of each copy has been pulled from its place
  dx: Float32Array;
  dy: Float32Array;
};

export function ParticleMarquee({ lines, className = "" }: { lines: ParticleLine[]; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pointer = { x: -1e4, y: -1e4 };
    let rows: Row[] = [];
    let width = 0;
    let rowHeight = 0;
    let dot = 2;
    let frame = 0;
    let visible = true;
    let disposed = false;

    // Draw one repeat of a line off screen and keep the points that have ink.
    const sample = (line: ParticleLine, size: number, step: number): Row => {
      const scratch = document.createElement("canvas");
      const pen = scratch.getContext("2d", { willReadFrequently: true })!;
      const font = `${line.style ?? "normal"} ${line.weight ?? 400} ${size}px ${line.family}`;
      pen.font = font;
      scratch.width = Math.ceil(pen.measureText(`${line.words}  `).width);
      scratch.height = Math.ceil(rowHeight);
      pen.font = font;
      pen.textBaseline = "middle";
      pen.fillText(line.words, 0, rowHeight / 2);
      const data = pen.getImageData(0, 0, scratch.width, scratch.height).data;
      const xs: number[] = [];
      const ys: number[] = [];
      for (let y = 0; y < scratch.height; y += step) {
        for (let x = 0; x < scratch.width; x += step) {
          if (data[(y * scratch.width + x) * 4 + 3] > 128) {
            xs.push(x);
            ys.push(y);
          }
        }
      }
      const copies = Math.ceil(width / scratch.width) + 2;
      return {
        xs: Float32Array.from(xs),
        ys: Float32Array.from(ys),
        width: scratch.width,
        copies,
        dx: new Float32Array(xs.length * copies),
        dy: new Float32Array(xs.length * copies),
      };
    };

    const build = () => {
      width = canvas.parentElement!.clientWidth;
      const size = Math.max(34, Math.min(96, width * 0.062));
      const step = size < 60 ? 2 : 3;
      dot = step * 0.82;
      rowHeight = Math.round(size * 1.3);
      const height = rowHeight * lines.length;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      canvas.style.height = `${height}px`;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      rows = lines.map((line) => sample(line, size, step));
    };

    const draw = (time: number) => {
      ctx.clearRect(0, 0, width, rowHeight * lines.length);
      rows.forEach((row, r) => {
        const travelled = still ? 0 : (time / 1000) * lines[r].speed;
        const shift = (((travelled % row.width) + row.width) % row.width) - row.width;
        const top = r * rowHeight;
        ctx.fillStyle = lines[r].color;
        for (let copy = 0; copy < row.copies; copy++) {
          const left = shift + copy * row.width;
          if (left > width || left + row.width < 0) continue;
          for (let i = 0; i < row.xs.length; i++) {
            const baseX = left + row.xs[i];
            if (baseX < -dot || baseX > width) continue;
            const baseY = top + row.ys[i];
            const at = copy * row.xs.length + i;
            const x = baseX + row.dx[at];
            const y = baseY + row.dy[at];
            const awayX = pointer.x - x;
            const awayY = pointer.y - y;
            const distance = Math.hypot(awayX, awayY);
            // pulled towards the pointer, and always springing back home
            if (distance < REACH && distance > 1) {
              row.dx[at] += (awayX / distance) * 3;
              row.dy[at] += (awayY / distance) * 3;
            }
            row.dx[at] *= 0.95;
            row.dy[at] *= 0.95;
            ctx.fillRect(x, y, dot, dot);
          }
        }
      });
    };

    const loop = (time: number) => {
      draw(time);
      frame = visible ? requestAnimationFrame(loop) : 0;
    };

    const onMove = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = e.clientX - box.left;
      pointer.y = e.clientY - box.top;
    };
    const onLeave = () => {
      pointer.x = -1e4;
      pointer.y = -1e4;
    };
    const resize = () => width !== canvas.parentElement!.clientWidth && build();
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !frame && rows.length) frame = requestAnimationFrame(loop);
    });

    // The canvas would use a fallback font if it ran before the web fonts arrived.
    Promise.all(lines.map((l) => document.fonts.load(`${l.style ?? "normal"} 40px ${l.family}`))).finally(() => {
      if (disposed) return;
      build();
      frame = requestAnimationFrame(loop);
      seen.observe(canvas);
    });
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerleave", onLeave);
    window.addEventListener("resize", resize);

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("resize", resize);
    };
  }, [lines]);

  return (
    <>
      <p className="sr-only">{lines.map((l) => l.words).join(" ")}</p>
      <canvas ref={canvasRef} aria-hidden="true" className={`block w-full ${className}`} />
    </>
  );
}

export default ParticleMarquee;
