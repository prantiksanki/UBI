"use client";

import * as React from "react";
import { ArrowUpRight, Check, FileText, LayoutGrid, Monitor, PanelRightClose, Plus, Search, Star } from "lucide-react";
import { cn } from "@/lib/utils";

/* ──────────────────────────────────────────────────────────────────────────
   Clipboard Hero — a landing hero with a working product demo inside it.

   Sky-gradient hero with a notch-style nav hanging from the top edge, a
   sans + italic-serif headline, and a glass "desktop" with a black panel
   docked in the middle. The panel is real: search filters the cards, tabs
   switch collections, clicking a card copies it to your clipboard, new
   cards arrive live, the strip scrolls with drag or wheel, and
   ⌘/Ctrl + Shift + V hides and shows it.
   ────────────────────────────────────────────────────────────────────────── */

export type ClipKind = "image" | "text" | "link" | "color" | "file" | "code";

export type Clip = {
  id: string;
  kind: ClipKind;
  /** Text to copy. */
  value: string;
  /** Short label shown on the card. */
  title?: string;
  source: string;
  /** Hue for the source badge. */
  hue: number;
  collection: string;
  size?: string;
  /** For images: two gradient colours used to draw a thumbnail. */
  tint?: [string, string];
  addedAgo: number;
};

export type ClipboardHeroProps = {
  brand?: string;
  /** Image shown in the nav instead of the mark and name. */
  logo?: string;
  eyebrow?: string;
  title?: string;
  titleAccent?: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
  navCtaLabel?: string;
  searchLabel?: string;
  notes?: string[];
  navLinks?: { label: string; href: string }[];
  clips?: Clip[];
  /** Cards that arrive one by one while `live` is on. */
  incoming?: Omit<Clip, "id" | "addedAgo">[];
  /** Content of the glass windows beside the panel, and of the strip under it. */
  leftPanel?: React.ReactNode;
  rightPanel?: React.ReactNode;
  dockNote?: React.ReactNode;
  collections?: string[];
  /** Add a new card every few seconds. */
  live?: boolean;
  watermark?: boolean;
  watermarkHref?: string;
  onCopy?: (clip: Clip) => void;
  className?: string;
  style?: React.CSSProperties;
};

const COLLECTIONS = ["History", "Snippets", "Colors", "Assets", "Moodboard"];

export const DEMO_CLIPS: Clip[] = [
  { id: "c1", kind: "image", value: "sunset-portrait.jpg", title: "sunset-portrait.jpg", source: "Photos", hue: 32, collection: "Assets", size: "3.1 MB", tint: ["#ffb36b", "#3a1d5c"], addedAgo: 4 },
  { id: "c2", kind: "text", value: "Studio 4B, 118 Harbour Lane\nBrightwater, CA 94110", title: "Studio 4B, 118 Harbour Lane, Brightwater, CA 94110", source: "Mail", hue: 210, collection: "History", addedAgo: 9 },
  { id: "c3", kind: "link", value: "https://mouseui.21st.dev", title: "mouseui.21st.dev", source: "Browser", hue: 200, collection: "Moodboard", addedAgo: 21 },
  { id: "c4", kind: "color", value: "#2F6BFF", title: "#2F6BFF", source: "Figma", hue: 280, collection: "Colors", addedAgo: 34 },
  { id: "c5", kind: "code", value: "const clip = await clipboard.read();", title: "const clip = await clipboard.read();", source: "Editor", hue: 250, collection: "Snippets", addedAgo: 41 },
  { id: "c6", kind: "file", value: "Q4-roadmap.pdf", title: "Q4-roadmap.pdf", source: "Finder", hue: 195, collection: "Assets", size: "418 KB", addedAgo: 58 },
];

const INCOMING: Omit<Clip, "id" | "addedAgo">[] = [
  { kind: "color", value: "#8B5CF6", title: "#8B5CF6", source: "Figma", hue: 280, collection: "Colors" },
  { kind: "text", value: "Thanks! Let's sync Thursday at 4.", title: "Thanks! Let's sync Thursday at 4.", source: "Slack", hue: 320, collection: "History" },
  { kind: "link", value: "https://example.com/inspo", title: "example.com/inspo", source: "Browser", hue: 200, collection: "Moodboard" },
];

/* ── small pieces ──────────────────────────────────────────────────────── */

const ago = (m: number) => (m < 1 ? "just now" : m < 60 ? `${Math.round(m)} min ago` : `${Math.round(m / 60)} h ago`);

function AppBadge({ hue, label }: { hue: number; label: string }) {
  return (
    <span title={label} className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-[4px] text-[8px] font-bold text-white" style={{ background: `linear-gradient(140deg,hsl(${hue} 85% 62%),hsl(${(hue + 30) % 360} 80% 46%))`, boxShadow: "inset 0 0 0 .5px rgba(255,255,255,.4)" }}>
      {label[0]}
    </span>
  );
}

function Thumb({ c }: { c: Clip }) {
  const [a, b] = c.tint ?? ["#7cc4ff", "#1b3a8a"];
  return (
    <svg viewBox="0 0 120 90" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <linearGradient id={"t" + c.id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={a} />
          <stop offset="1" stopColor={b} />
        </linearGradient>
      </defs>
      <rect width="120" height="90" fill={`url(#t${c.id})`} />
      <circle cx="84" cy="30" r="14" fill="#fff" opacity=".55" />
      <path d="M0 90 L0 62 Q30 48 58 60 T120 54 L120 90 Z" fill={b} opacity=".85" />
      <path d="M0 90 L0 74 Q40 62 80 74 T120 70 L120 90 Z" fill="#000" opacity=".25" />
    </svg>
  );
}

function ClipCard({ c, copied, onClick, fresh }: { c: Clip; copied: boolean; onClick: () => void; fresh: boolean }) {
  const light = c.kind === "file";
  let body: React.ReactNode;
  if (c.kind === "image") body = <Thumb c={c} />;
  else if (c.kind === "color")
    body = (
      <div className="absolute inset-0" style={{ background: c.value }}>
        <span className="absolute left-2.5 top-[42%] text-[10.5px] font-semibold text-white/95">{c.value}</span>
      </div>
    );
  else if (c.kind === "file")
    body = (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-white px-2 text-[#111]">
        <FileText size={26} strokeWidth={1.6} aria-hidden />
        <span className="w-full truncate text-center text-[9.5px] font-semibold">{c.title}</span>
      </div>
    );
  else if (c.kind === "link")
    body = (
      <div className="absolute inset-0 overflow-hidden" style={{ background: "linear-gradient(160deg,#f3f6fb,#dfe7f3)" }}>
        <div className="absolute inset-x-2.5 top-2.5 h-2 rounded-full bg-black/10" />
        <div className="absolute left-2.5 top-6 h-1.5 w-[60%] rounded-full bg-black/10" />
        <div className="absolute bottom-0 right-0 h-[58%] w-[70%] rounded-tl-[10px]" style={{ background: "linear-gradient(140deg,#2f6bff,#7c5cff)" }} />
        <span className="absolute bottom-[34%] left-2.5 max-w-[80%] truncate text-[10px] font-semibold text-[#1b2a4a]">{c.title}</span>
      </div>
    );
  else
    body = (
      <div className="absolute inset-0 bg-[#2a2a2e] p-2.5">
        <div className={cn("line-clamp-3 text-[10.5px] font-medium leading-[1.3] text-white/90", c.kind === "code" && "font-mono text-[9.5px] text-[#9fe7c4]")}>{c.title ?? c.value}</div>
      </div>
    );
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Copy ${c.title ?? c.value}`}
      className="group relative h-full w-[clamp(118px,15vw,152px)] shrink-0 overflow-hidden rounded-[12px] text-left outline-none transition-transform duration-300 hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/70"
      style={{ animation: fresh ? "ch-in .5s cubic-bezier(.2,.9,.25,1.2) both" : undefined }}
    >
      {body}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-1.5 px-2 pb-1.5 pt-5" style={{ background: light ? "linear-gradient(transparent, rgba(255,255,255,.95) 55%)" : "linear-gradient(transparent, rgba(0,0,0,.6) 60%)" }}>
        <AppBadge hue={c.hue} label={c.source} />
        <span className={cn("truncate text-[8.5px]", light ? "text-black/55" : "text-white/70")}>{ago(c.addedAgo)}</span>
        {c.size && <span className={cn("ml-auto shrink-0 text-[8.5px]", light ? "text-black/45" : "text-white/60")}>{c.size}</span>}
      </div>
      <div className={cn("pointer-events-none absolute inset-0 grid place-items-center rounded-[12px] transition-opacity duration-200", copied ? "opacity-100" : "opacity-0 group-hover:opacity-100")} style={{ background: copied ? "rgba(47,107,255,.55)" : "rgba(0,0,0,.28)", boxShadow: "inset 0 0 0 2px rgba(255,255,255,.85)" }}>
        <span className="flex items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-black shadow">
          {copied ? (
            <>
              <Check size={10} strokeWidth={3.4} />
              Copied
            </>
          ) : (
            "Copy"
          )}
        </span>
      </div>
    </button>
  );
}

/* ── mouseui watermark ─────────────────────────────────────────────────── */

function Watermark({ href }: { href: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Made with MouseUI"
      className="absolute bottom-4 left-4 z-40 flex items-center gap-1 rounded-full bg-black/45 px-3 py-1.5 text-[12px] font-semibold text-white no-underline backdrop-blur-md"
    >
      MouseUI <ArrowUpRight size={12} />
    </a>
  );
}

function BrandMark({ size = 26 }: { size?: number }) {
  return (
    <span className="relative grid shrink-0 place-items-center overflow-hidden text-white" style={{ width: size, height: size, borderRadius: size * 0.28, background: "linear-gradient(180deg,#8fd0ff 0%,#2f6bff 55%,#1534b8 100%)", boxShadow: "inset 0 1px 0 rgba(255,255,255,.6), inset 0 -2px 4px rgba(0,0,0,.25), 0 2px 6px rgba(0,30,120,.35)" }}>
      <FileText size={size * 0.56} strokeWidth={2.4} aria-hidden />
    </span>
  );
}

/* ══════════════════════════════════════════════════════════════════════════ */

export function ClipboardHero({
  brand = "Clipdeck",
  logo,
  eyebrow = "Clipboard manager",
  title = "Copy it once.",
  titleAccent = "Find it forever.",
  description = "Clipdeck keeps everything you copy — text, links, colours, files and screenshots — in a beautiful visual shelf, sorted by app and collection, so you can search and paste it back in a second.",
  ctaLabel = "Download for desktop",
  ctaHref = "#",
  navCtaLabel = "Download",
  searchLabel = "Search clipboard",
  notes = ["Pay once, own it", "Works offline", "Private by default"],
  navLinks = [
    { label: "Features", href: "#features" },
    { label: "FAQ", href: "#faq" },
    { label: "Pricing", href: "#pricing" },
  ],
  clips = DEMO_CLIPS,
  incoming = INCOMING,
  leftPanel,
  rightPanel,
  dockNote,
  collections = COLLECTIONS,
  live = true,
  watermark = true,
  watermarkHref = "https://mouseui.21st.dev",
  onCopy,
  className,
  style,
}: ClipboardHeroProps) {
  const [items, setItems] = React.useState(clips);
  const [tab, setTab] = React.useState(collections[0]);
  const [q, setQ] = React.useState("");
  const [copied, setCopied] = React.useState("");
  const [fresh, setFresh] = React.useState("");
  const [open, setOpen] = React.useState(true);
  const [pinned, setPinned] = React.useState(false);
  const stripRef = React.useRef(null as HTMLDivElement | null);
  const inc = React.useRef(0);

  /* live capture + aging */
  React.useEffect(() => {
    if (!live || !incoming.length) return;
    const t = setInterval(() => {
      const base = incoming[inc.current++ % incoming.length];
      const c: Clip = { ...base, id: "n" + Date.now(), addedAgo: 0 };
      setItems((xs) => [c, ...xs.map((x) => ({ ...x, addedAgo: x.addedAgo + 0.1 }))].slice(0, 24));
      setFresh(c.id);
      stripRef.current?.scrollTo({ left: 0, behavior: "smooth" });
    }, 6500);
    return () => clearInterval(t);
  }, [live, incoming]);

  /* hotkey */
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /* wheel → horizontal */
  React.useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const max = el.scrollWidth - el.clientWidth;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  /* drag scroll */
  const drag = React.useRef({ on: false, x: 0, sl: 0, moved: 0 });
  const onDown = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || !stripRef.current) return;
    drag.current = { on: true, x: e.clientX, sl: stripRef.current.scrollLeft, moved: 0 };
  };
  const onMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d.on || !stripRef.current) return;
    const dx = e.clientX - d.x;
    d.moved = Math.max(d.moved, Math.abs(dx));
    if (d.moved > 4) stripRef.current.scrollLeft = d.sl - dx;
  };
  const onUp = () => (drag.current.on = false);

  const copy = async (c: Clip) => {
    if (drag.current.moved > 4) return;
    try {
      await navigator.clipboard?.writeText(c.value);
    } catch (err) {
      void err;
    }
    setCopied(c.id);
    setTimeout(() => setCopied((x) => (x === c.id ? "" : x)), 1400);
    if (!pinned) setItems((xs) => [{ ...c, addedAgo: 0 }, ...xs.filter((x) => x.id !== c.id)]);
    onCopy?.(c);
  };

  const counts = React.useMemo(() => {
    const o: { [k: string]: number } = {};
    collections.forEach((k) => (o[k] = k === collections[0] ? items.length : items.filter((c) => c.collection === k).length));
    return o;
  }, [items, collections]);

  const shown = items.filter((c) => (tab === collections[0] || c.collection === tab) && (!q || (c.title ?? c.value).toLowerCase().includes(q.toLowerCase()) || c.source.toLowerCase().includes(q.toLowerCase())));

  const css = `
@keyframes ch-in{from{opacity:0;transform:translateX(-24px) scale(.9)}to{opacity:1;transform:none}}
@keyframes ch-rise{from{opacity:0;transform:translateY(14px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
@keyframes ch-drop{from{transform:translateY(-110%)}to{transform:none}}
@keyframes ch-cloud{from{transform:translateX(-10%)}to{transform:translateX(10%)}}
.ch-strip::-webkit-scrollbar{display:none}
@media (prefers-reduced-motion: reduce){.ch-root *{animation-duration:1ms!important;transition-duration:1ms!important}}
`;

  const glass: React.CSSProperties = { background: "linear-gradient(180deg, rgba(255,255,255,.82), rgba(255,255,255,.62))", boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,.55), 0 30px 60px -30px rgba(10,40,120,.35)", backdropFilter: "blur(10px) saturate(1.3)", WebkitBackdropFilter: "blur(10px) saturate(1.3)" };

  return (
    <section className={cn("ch-root relative isolate w-full overflow-hidden rounded-[22px] text-white", className)} style={{ fontFamily: '"Geist Variable", Geist, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif', background: "linear-gradient(180deg,#1f3fd9 0%,#2a6bff 22%,#4e9bff 42%,#8cc8ff 62%,#bfe4ff 80%,#d6eefc 100%)", ...style }}>
      <style>{css}</style>
      {/* sky details */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute inset-x-0 top-0 h-[38%]" style={{ background: "radial-gradient(70% 100% at 50% 0%, rgba(10,20,120,.45), transparent 70%)" }} />
        {[
          [8, 52, 260, 0.35, 40],
          [70, 46, 320, 0.3, 55],
          [38, 64, 240, 0.25, 48],
        ].map(([l, t, w, o, d], i) => (
          <div key={i} className="absolute" style={{ left: l + "%", top: t + "%", width: w, height: w * 0.32, opacity: o, animation: `ch-cloud ${d}s ease-in-out ${i * -7}s infinite alternate` }}>
            <div className="h-full w-full rounded-full bg-white" style={{ filter: "blur(22px)" }} />
          </div>
        ))}
        {/* hill */}
        <svg className="absolute bottom-0 left-1/2 h-[30%] w-[130%] -translate-x-1/2" viewBox="0 0 1300 300" preserveAspectRatio="none">
          <defs>
            <radialGradient id="ch-hill" cx="50%" cy="0%" r="90%">
              <stop offset="0" stopColor="#c6d86a" />
              <stop offset="0.35" stopColor="#7e9a36" />
              <stop offset="1" stopColor="#3d5a1d" />
            </radialGradient>
            <linearGradient id="ch-haze" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#d6eefc" stopOpacity=".6" />
              <stop offset="1" stopColor="#d6eefc" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d="M0 300 L0 250 Q340 210 520 140 Q650 92 780 140 Q960 210 1300 250 L1300 300 Z" fill="url(#ch-hill)" />
          <path d="M0 300 L0 250 Q340 210 520 140 Q650 92 780 140 Q960 210 1300 250 L1300 300 Z" fill="url(#ch-haze)" />
        </svg>
      </div>

      {/* notch nav */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center">
        <nav className="pointer-events-auto relative flex items-center gap-2 whitespace-nowrap rounded-b-[18px] bg-black py-2 pl-2.5 pr-2 shadow-[0_10px_30px_-10px_rgba(0,0,0,.6)] sm:gap-4" style={{ animation: "ch-drop .7s cubic-bezier(.2,.9,.25,1.1) both" }}>
          <span className="pointer-events-none absolute -left-[14px] top-0 h-[14px] w-[14px]" style={{ background: "radial-gradient(circle at 0 100%, transparent 13.5px, #000 14px)" }} />
          <span className="pointer-events-none absolute -right-[14px] top-0 h-[14px] w-[14px]" style={{ background: "radial-gradient(circle at 100% 100%, transparent 13.5px, #000 14px)" }} />
          <a href="#" className="flex items-center gap-2 pr-2 text-[14px] font-semibold tracking-[-0.01em] text-white no-underline">
            {logo ? (
              <img src={logo} alt={brand} className="h-8 rounded-[8px] bg-white px-2 py-1" />
            ) : (
              <>
                <BrandMark />
                {brand}
              </>
            )}
          </a>
          <div className="flex items-center gap-4">
            {navLinks.map((l) => (
              <a key={l.label} href={l.href} className="text-[12.5px] text-white/65 no-underline transition-colors hover:text-white">
                {l.label}
              </a>
            ))}
          </div>
          <a href={ctaHref} className="ml-2 flex h-8 items-center gap-1.5 rounded-[9px] bg-white px-3 text-[12px] font-semibold text-black no-underline transition-transform active:scale-95">
            <Monitor size={13} aria-hidden />
            {navCtaLabel}
          </a>
        </nav>
      </div>

      {/* copy */}
      <div className="relative z-10 mx-auto flex max-w-[720px] flex-col items-center px-5 pt-[104px] text-center sm:pt-[118px]">
        <div className="flex items-center gap-2 text-[15px] font-medium text-white/95" style={{ animation: "ch-rise .7s .1s both" }}>
          <Monitor size={17} aria-hidden />
          {eyebrow}
        </div>
        <h1 className="mt-5 text-[clamp(44px,7.2vw,76px)] font-semibold leading-[.95] tracking-[-0.045em]" style={{ animation: "ch-rise .8s .18s both", textShadow: "0 2px 30px rgba(20,40,160,.25)" }}>
          {title}
          <span className="block pt-1 text-[1.04em] font-normal italic tracking-[-0.035em]" style={{ fontFamily: '"Instrument Serif", "Playfair Display", Georgia, "Times New Roman", serif' }}>
            {titleAccent}
          </span>
        </h1>
        <p className="mt-6 max-w-[470px] text-[15px] leading-[1.45] text-white/92 sm:text-[16px]" style={{ animation: "ch-rise .8s .28s both" }}>
          {description}
        </p>
        <a href={ctaHref} className="mt-7 flex h-[42px] items-center gap-2 rounded-[13px] bg-black px-5 text-[14px] font-semibold text-white no-underline shadow-[0_12px_30px_-10px_rgba(0,0,30,.6)] transition-transform hover:-translate-y-px active:scale-[.98]" style={{ animation: "ch-rise .8s .36s both" }}>
          <ArrowUpRight size={15} aria-hidden />
          {ctaLabel}
        </a>
        <div className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] text-[#1d3b7a]/70" style={{ animation: "ch-rise .8s .44s both" }}>
          {notes.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
      </div>

      {/* desktop: the live panel with a glass window on each side */}
      <div className="relative z-10 mx-auto mt-12 w-[min(1120px,94%)] pb-[90px] sm:mt-14" style={{ animation: "ch-rise 1s .5s both" }}>
        <div className="relative flex flex-col items-center gap-3 lg:block lg:h-[250px]">
          {leftPanel && (
            <div className="order-2 w-full max-w-[560px] rounded-[22px] p-4 text-left lg:absolute lg:inset-y-0 lg:left-0 lg:w-[calc((100%-560px)/2-16px)]" style={glass}>
              {leftPanel}
            </div>
          )}
          {rightPanel && (
            <div className="order-3 w-full max-w-[560px] rounded-[22px] p-4 text-left lg:absolute lg:inset-y-0 lg:right-0 lg:w-[calc((100%-560px)/2-16px)]" style={glass}>
              {rightPanel}
            </div>
          )}

          {/* the panel */}
          <div
            className="relative order-1 w-full max-w-[560px] overflow-hidden lg:absolute lg:left-1/2 lg:top-0 lg:z-10 lg:-translate-x-1/2 rounded-b-[20px] bg-black shadow-[0_30px_60px_-20px_rgba(0,10,60,.6)] transition-[clip-path,opacity] duration-500 ease-[cubic-bezier(.2,.9,.25,1)]"
            style={{ clipPath: open ? "inset(0 0 0 0 round 0 0 20px 20px)" : "inset(0 0 calc(100% - 6px) 0 round 0 0 20px 20px)" }}
          >
            <div className="flex items-center gap-2 px-3 pt-3">
              <label className="flex flex-1 items-center gap-2 text-white/50">
                <Search size={13} />
                <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" aria-label={searchLabel} className="w-full bg-transparent text-[12px] text-white outline-none placeholder:text-white/45" />
              </label>
              {[
                { k: "pin", t: pinned ? "Unpin order" : "Pin order", on: pinned, f: () => setPinned((p) => !p), Icon: Star },
                { k: "grid", t: "Collections", on: false, f: () => setTab(collections[0]), Icon: LayoutGrid },
                { k: "hide", t: "Hide (Ctrl+Shift+V)", on: false, f: () => setOpen(false), Icon: PanelRightClose },
              ].map((b) => (
                <button key={b.k} type="button" title={b.t} aria-label={b.t} onClick={b.f} className="grid h-7 w-7 place-items-center rounded-full outline-none transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/60" style={{ background: b.on ? "#fff" : "rgba(255,255,255,.12)", color: b.on ? "#000" : "#fff" }}>
                  <b.Icon size={12} />
                </button>
              ))}
            </div>
            <div className="ch-strip flex gap-1.5 overflow-x-auto px-3 pt-3" style={{ scrollbarWidth: "none" }}>
              {collections.map((k) => (
                <button key={k} type="button" onClick={() => setTab(k)} aria-pressed={tab === k} className="flex h-7 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-white/60" style={tab === k ? { background: "#fff", color: "#000" } : { background: "rgba(255,255,255,.12)", color: "rgba(255,255,255,.85)" }}>
                  {k}
                  <span style={{ opacity: 0.45 }}>{counts[k]}</span>
                </button>
              ))}
              <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/85" style={{ background: "rgba(255,255,255,.12)" }}>
                <Plus size={12} strokeWidth={2.6} />
              </span>
            </div>
            <div
              ref={stripRef}
              className="ch-strip flex h-[clamp(106px,11vw,112px)] cursor-grab gap-2 overflow-x-auto px-3 pb-3 pt-3 active:cursor-grabbing"
              style={{ scrollbarWidth: "none", maskImage: "linear-gradient(90deg,#000 92%,transparent)", WebkitMaskImage: "linear-gradient(90deg,#000 92%,transparent)" }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerLeave={onUp}
            >
              {shown.length ? (
                shown.map((c) => <ClipCard key={c.id} c={c} copied={copied === c.id} fresh={fresh === c.id} onClick={() => copy(c)} />)
              ) : (
                <div className="grid h-full w-full place-items-center text-[12px] text-white/45">Nothing matches “{q}”</div>
              )}
            </div>
          </div>

          {!open && (
            <div className="pointer-events-none absolute inset-x-0 top-3 z-20 flex justify-center">
              <button type="button" onClick={() => setOpen(true)} className="pointer-events-auto rounded-full bg-black/80 px-3 py-1.5 text-[11px] font-medium text-white backdrop-blur" style={{ animation: "ch-rise .4s both" }}>
                Press Ctrl+Shift+V or click to open
              </button>
            </div>
          )}
          {dockNote && (
            <div className="order-4 w-full max-w-[560px] rounded-[18px] p-3 lg:absolute lg:bottom-0 lg:left-1/2 lg:-translate-x-1/2" style={glass}>
              {dockNote}
            </div>
          )}
        </div>
      </div>

      {copied && (
        <div className="pointer-events-none absolute inset-x-0 bottom-5 z-30 flex justify-center">
          <div role="status" className="rounded-full bg-black/85 px-3.5 py-1.5 text-[12px] font-medium text-white shadow-lg backdrop-blur" style={{ animation: "ch-rise .3s both" }}>
            Copied to clipboard
          </div>
        </div>
      )}
      {watermark && <Watermark href={watermarkHref} />}
    </section>
  );
}

export default ClipboardHero;
