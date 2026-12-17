/**
 * Smoke Login. Designed & built by Aakash Mehra.
 *
 * A split sign-in page. The left half is a sheet of paper with live smoke drifting across it,
 * one WebGL fragment shader (domain-warped noise) with an blue vein running through the
 * plumes. Moving the pointer over it stirs the smoke. Two loose sheets sit underneath so it
 * reads as a small stack of paper, and a grain layer gives it tooth.
 *
 * The right half is the form, on plain paper. Sentence case, set in Inter.
 * It opens in dark mode; the light / dark switch top right eases the smoke between smoke-in-the-dark
 * and ink-on-paper.
 *
 * Adapted for UBI: hero blues, sign-in and sign-up with real fields, server errors shown,
 * and no social or password-reset buttons because the app has neither.
 *
 * The shader holds still under prefers-reduced-motion, and the entrance skips its blur.
 */
"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type ReactNode,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowRight, Eye, EyeOff, LoaderCircle, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

export type SmokeLoginProvider = "apple" | "google";
type Theme = "light" | "dark";

export type SmokeLoginProps = {
  logo: string;
  title: string;
  subtitle: string;
  submitLabel: string;
  /** Extra inputs above the email and below the password. */
  before?: ReactNode;
  after?: ReactNode;
  newPassword?: boolean;
  error?: string;
  switchPrompt: string;
  switchLabel: string;
  onSwitch: () => void;
  /** Called with every named field. */
  onSubmit: (values: Record<string, string>) => void | Promise<void>;
  defaultTheme?: Theme;
  className?: string;
};

const THEMES: Record<Theme, Record<string, string>> = {
  light: {
    "--bg": "#eef4fd", "--paper": "#f7faff", "--sheet": "#dbe6fb", "--ink": "#10224a", "--muted": "#66779c",
    "--line": "#d5e0f5", "--field": "#ffffff", "--accent": "#2456e6", "--btn": "#2456e6", "--btn-ink": "#ffffff",
    "--grain-blend": "multiply",
  },
  dark: {
    "--bg": "#070d24", "--paper": "#0b1433", "--sheet": "#132050", "--ink": "#eaf0ff", "--muted": "#93a3c9",
    "--line": "#22305c", "--field": "#0f1a3d", "--accent": "#4e9bff", "--btn": "#2a6bff", "--btn-ink": "#ffffff",
    "--grain-blend": "soft-light",
  },
};

const GRAIN =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .6 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

export function SmokeLogin({
  logo,
  title,
  subtitle,
  submitLabel,
  before,
  after,
  newPassword = false,
  error,
  switchPrompt,
  switchLabel,
  onSwitch,
  onSubmit,
  defaultTheme = "light",
  className,
}: SmokeLoginProps) {
  const [theme, setTheme] = useState(defaultTheme);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const reduce = useReducedMotion();
  const dark = theme === "dark";

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const values = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
    setBusy(true);
    try {
      await onSubmit(values);
    } finally {
      setBusy(false);
    }
  };

  // Each block drifts up out of a blur, one after another.
  const rise = (i: number) => ({
    initial: reduce ? { opacity: 0 } : { opacity: 0, y: 10, filter: "blur(10px)" },
    animate: { opacity: 1, y: 0, filter: "blur(0px)" },
    transition: { duration: 0.9, delay: 0.15 + i * 0.07, ease: [0.22, 1, 0.36, 1] as const },
  });

  return (
    <div
      style={THEMES[theme] as CSSProperties}
      className={cn(
        "relative grid min-h-dvh w-full grid-cols-[minmax(0,1fr)] gap-3 overflow-x-clip bg-[var(--bg)] p-3 font-sans text-[var(--ink)] transition-colors duration-700 lg:grid-cols-[1.08fr_1fr]",
        className,
      )}
    >
      {/* Paper tooth across the whole page. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 opacity-40"
        style={{ backgroundImage: GRAIN, mixBlendMode: "var(--grain-blend)" as CSSProperties["mixBlendMode"] }}
      />

      {/* ---- left: the smoke, on a small stack of paper ---- */}
      <section className="relative z-[1] min-h-[42vh] lg:min-h-0">
        <div aria-hidden className="absolute inset-0 rotate-[-1.4deg] rounded-[28px] bg-[var(--sheet)] shadow-[0_1px_2px_rgb(0_0_0/0.06)] transition-colors duration-700" />
        <div aria-hidden className="absolute inset-0 rotate-[0.9deg] rounded-[28px] bg-[var(--paper)] shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_24px_-12px_rgb(0_0_0/0.18)] transition-colors duration-700" />
        <div className="relative h-full overflow-hidden rounded-[28px] bg-[var(--paper)] shadow-[0_1px_0_rgb(255_255_255/0.6)_inset,0_1px_2px_rgb(0_0_0/0.08),0_24px_48px_-24px_rgb(0_0_0/0.35)] transition-colors duration-700">
          <SmokeCanvas dark={dark} />
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 opacity-60"
            style={{ backgroundImage: GRAIN, mixBlendMode: "var(--grain-blend)" as CSSProperties["mixBlendMode"] }}
          />

          <motion.a {...rise(0)} href="#" className="absolute left-6 top-6">
            <img src={logo} alt="UBI, Unified Business Interface" className="h-11 rounded-[10px] bg-white px-2.5 py-1.5" />
          </motion.a>

          <motion.div {...rise(1)} className="absolute inset-x-6 bottom-6 hidden max-w-[22rem] sm:block">
            <p className="text-[28px] font-medium leading-[1.1] tracking-[-0.035em]">Upload it once. Find the proof.</p>
            <p className="mt-2 text-[13px] text-[var(--muted)]">Answers that point to the file and page.</p>
          </motion.div>
        </div>
      </section>

      {/* ---- right: the form ---- */}
      <section className="relative z-[1] flex items-center justify-center px-5 py-16 sm:px-10">
        <ThemeSwitch theme={theme} onToggle={() => setTheme(dark ? "light" : "dark")} />

        <div className="w-full max-w-[360px]">
          <motion.h1 {...rise(2)} className="text-[34px] font-semibold leading-none tracking-[-0.045em]">
            {title}
          </motion.h1>
          <motion.p {...rise(3)} className="mt-3 text-[15px] text-[var(--muted)]">
            {subtitle}
          </motion.p>

          <form onSubmit={handleSubmit} className="mt-9 space-y-4">
            {before}
            <motion.div {...rise(4)}>
              <Label htmlFor="email">Email</Label>
              <input
                id="email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@firm.com"
                className={fieldCls}
              />
            </motion.div>

            <motion.div {...rise(5)}>
              <div className="flex items-baseline justify-between">
                <Label htmlFor="password">Password</Label>
              </div>
              <div className="relative">
                <input
                  id="password"
                  name="password"
                  type={showPw ? "text" : "password"}
                  required
                  autoComplete={newPassword ? "new-password" : "current-password"}
                  minLength={8}
                  placeholder="At least 8 characters"
                  className={cn(fieldCls, "pr-12")}
                />
                <button
                  type="button"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "Hide password" : "Show password"}
                  className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-[10px] text-[var(--muted)] transition-colors hover:text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                >
                  {showPw ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                </button>
              </div>
            </motion.div>

            {after}

            {error && (
              <p role="alert" className="rounded-[12px] bg-[#fdecee] px-3.5 py-2.5 text-[13px] text-[#a8202f]">
                {error}
              </p>
            )}

            <motion.div {...rise(6)} className="pt-2">
              <button
                type="submit"
                disabled={busy}
                className="group relative flex h-12 w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--btn)] text-[15px] font-medium text-[var(--btn-ink)] shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_1px_2px_rgb(0_0_0/0.2),0_10px_24px_-12px_rgb(0_0_0/0.5)] transition-[transform,background-color,box-shadow] duration-300 [transition-timing-function:cubic-bezier(.22,1,.36,1)] hover:shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_1px_2px_rgb(0_0_0/0.2),0_14px_30px_-12px_var(--accent)] active:scale-[0.985] disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                {busy ? (
                  <LoaderCircle className="size-[18px] animate-spin" />
                ) : (
                  <>
                    {submitLabel}
                    <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </>
                )}
              </button>
            </motion.div>
          </form>

          <motion.p {...rise(7)} className="mt-9 text-center text-[13px] text-[var(--muted)]">
            {switchPrompt}{" "}
            <button type="button" onClick={onSwitch} className="font-medium text-[var(--ink)] underline-offset-4 hover:underline">
              {switchLabel}
            </button>
          </motion.p>
        </div>
      </section>
    </div>
  );
}

export const fieldCls =
  "mt-2 h-12 w-full rounded-[14px] border border-[var(--line)] bg-[var(--field)] px-4 text-[15px] text-[var(--ink)] shadow-[0_1px_2px_rgb(0_0_0/0.04)_inset] outline-none transition-[border-color,box-shadow,background-color] duration-300 placeholder:text-[var(--muted)]/60 focus:border-[var(--accent)] focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--accent)_18%,transparent)]";

function Label({ htmlFor, children }: { htmlFor: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-[13px] font-medium text-[var(--ink)]">
      {children}
    </label>
  );
}

function ThemeSwitch({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const dark = theme === "dark";
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="absolute right-3 top-3 flex h-9 items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--field)] pl-2.5 pr-3.5 text-[13px] font-medium shadow-[0_1px_2px_rgb(0_0_0/0.05)] transition-[transform,background-color,border-color] duration-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:right-6 sm:top-6"
    >
      <span className="relative grid size-4 place-items-center">
        <AnimatePresence initial={false} mode="popLayout">
          <motion.span
            key={theme}
            initial={{ opacity: 0, rotate: -90, scale: 0.6, filter: "blur(4px)" }}
            animate={{ opacity: 1, rotate: 0, scale: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, rotate: 90, scale: 0.6, filter: "blur(4px)" }}
            transition={{ type: "spring", stiffness: 380, damping: 26 }}
            className="absolute"
          >
            {dark ? <Moon className="size-4" /> : <Sun className="size-4" />}
          </motion.span>
        </AnimatePresence>
      </span>
      {dark ? "Dark" : "Light"}
    </button>
  );
}

/* ---------------------------------------------------------------------------
 * Smoke
 * ------------------------------------------------------------------------- */

// Smoke is all soft gradients, so render small and let the browser upscale it.
const RENDER_SCALE = 0.4;

const VERT = `attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uDark;

float hash(vec2 p){ p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p), u = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p){
  float v = 0., a = .5;
  mat2 r = mat2(.8, .6, -.6, .8);
  for (int i = 0; i < 5; i++) { v += a * noise(p); p = r * p * 2.02 + vec2(1.7, 9.2); a *= .5; }
  return v;
}

void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  float ar = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * ar, uv.y) * 1.25;
  float t = uTime * .07;

  // The pointer stirs a slow eddy into the smoke.
  vec2 d = p - vec2(uMouse.x * ar, uMouse.y) * 1.25;
  float k = exp(-dot(d, d) * 1.6);
  p += vec2(-d.y, d.x) * k * .55;

  // Two rounds of domain warping: the classic recipe for curling, billowing plumes.
  vec2 q = vec2(fbm(p + vec2(0., t)), fbm(p + vec2(5.2, 1.3) - t * .8));
  vec2 r = vec2(fbm(p + 3. * q + vec2(1.7, 9.2) + t * 1.2), fbm(p + 3. * q + vec2(8.3, 2.8) - t));
  float f = fbm(p + 2.6 * r + vec2(t * .4, -t * .3));

  float smoke = smoothstep(.3, .85, f);
  smoke *= smoke;
  float wisp = smoothstep(.55, .75, f) * (1. - smoothstep(.75, .95, f)); // bright rims on the plumes
  float vein = (1. - smoothstep(.0, .04, abs(f - .58))) * smoothstep(.42, .62, r.y); // bright thread along a plume edge

  vec3 glow = vec3(.31, .61, 1.);

  // light: ink smoke on paper
  vec3 paper = vec3(.965, .978, 1.);
  vec3 lit = mix(paper, vec3(.12, .3, .85), smoke * .9);
  lit = mix(lit, vec3(.06, .13, .5), vein * .7);
  lit += (1. - smoke) * wisp * .03;

  // dark: pale smoke in the dark, green glowing through it
  vec3 night = mix(vec3(.02, .045, .14), vec3(.015, .03, .1), uv.y);
  vec3 drk = night + vec3(.5, .66, 1.) * smoke * .62 + vec3(.9) * wisp * .08;
  drk += glow * vein * .9;

  vec3 col = mix(lit, drk, uDark);
  col += (hash(gl_FragCoord.xy + fract(t)) - .5) / 255.; // dither against banding
  gl_FragColor = vec4(col, 1.);
}`;

function SmokeCanvas({ dark }: { dark: boolean }) {
  const ref = useRef(null as HTMLCanvasElement | null);
  const darkRef = useRef(dark ? 1 : 0);
  const redraw = useRef((() => {}) as () => void);

  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false, depth: false });
    if (!canvas || !gl) return; // The paper colour behind stands in.

    const shader = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const program = gl.createProgram()!;
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const uRes = gl.getUniformLocation(program, "uRes");
    const uTime = gl.getUniformLocation(program, "uTime");
    const uMouse = gl.getUniformLocation(program, "uMouse");
    const uDark = gl.getUniformLocation(program, "uDark");

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const start = performance.now();
    const mouse = { x: 0.7, y: 0.4, tx: 0.7, ty: 0.4 };
    let shade = darkRef.current;
    let time = 40; // start mid-drift so the first frame is already full of smoke
    let raf = 0;
    let last = 0;

    const draw = () => {
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, time);
      gl.uniform2f(uMouse, mouse.x, mouse.y);
      gl.uniform1f(uDark, shade);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < 1000 / 30 - 2) return; // slow smoke doesn't need more than 30fps
      const dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      time = 40 + (now - start) / 1000;
      // Ease the pointer and the theme so both glide rather than snap.
      mouse.x += (mouse.tx - mouse.x) * Math.min(1, dt * 2.2);
      mouse.y += (mouse.ty - mouse.y) * Math.min(1, dt * 2.2);
      shade += (darkRef.current - shade) * Math.min(1, dt * 3.5);
      draw();
    };
    const play = () => {
      cancelAnimationFrame(raf);
      if (reduce.matches) draw();
      else raf = requestAnimationFrame(loop);
    };
    // Under reduced motion there is no loop, so a theme change redraws once.
    redraw.current = () => {
      if (!reduce.matches) return;
      shade = darkRef.current;
      draw();
    };

    const onMove = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      mouse.tx = (e.clientX - b.left) / b.width;
      mouse.ty = 1 - (e.clientY - b.top) / b.height;
    };

    const ro = new ResizeObserver(() => {
      const s = Math.min(window.devicePixelRatio || 1, 2) * RENDER_SCALE;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * s));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * s));
      gl.viewport(0, 0, canvas.width, canvas.height);
      draw();
    });
    ro.observe(canvas);
    canvas.addEventListener("pointermove", onMove);
    reduce.addEventListener("change", play);
    play();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      reduce.removeEventListener("change", play);
    };
  }, []);

  useEffect(() => {
    darkRef.current = dark ? 1 : 0;
    redraw.current();
  }, [dark]);

  return <canvas ref={ref} aria-hidden className="absolute inset-0 size-full" />;
}
