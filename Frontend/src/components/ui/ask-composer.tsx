"use client";

// Ask composer. Its look (rounded card, expanding "+ Add files" pill, glass popover with
// check marks, round send button) is adapted from the "AI prompt composer with model
// selector" component. The coding-assistant parts (models, effort, modes, recording, upgrade
// banner, theme switch) are left out, and the model picker became a document picker.

import * as React from "react";
import { Check, ChevronDown, FileText, LoaderCircle, Plus, Search } from "lucide-react";

export interface ComposerDocument {
  id: string;
  filename: string;
}

export interface AskComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy?: boolean;
  documents: ComposerDocument[];
  /** "" means every ready document. */
  scope: string;
  onScope: (id: string) => void;
  /** Files chosen with "+ Add files". The parent uploads them. */
  onFiles: (files: File[]) => void;
  uploading?: boolean;
  placeholder?: string;
}

const CSS = `
.ac-card { position: relative; width: 100%; background: #fff; border: 1px solid rgba(16, 34, 74, .08); border-radius: 24px; padding: 18px 16px 14px;
  box-shadow: 0 24px 48px -26px rgba(16, 40, 120, .4), 0 1px 0 #fff inset; transition: border-color .2s, box-shadow .25s; }
.ac-card:focus-within { border-color: rgba(36, 86, 230, .45); box-shadow: 0 24px 48px -26px rgba(16, 40, 120, .5), 0 0 0 4px rgba(36, 86, 230, .1); }
.ac-input { display: block; width: 100%; min-height: 28px; max-height: 150px; margin: 0 0 16px; padding: 0 4px; border: 0; outline: 0; resize: none; background: transparent;
  font: inherit; font-size: 16px; line-height: 1.5; letter-spacing: -.011em; color: #10224a; user-select: text; }
.ac-input::placeholder { color: #8a98b8; }
.ac-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ac-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
.ac-pill { height: 38px; display: inline-flex; align-items: center; gap: 8px; border-radius: 99px; border: 1px solid rgba(16, 34, 74, .1); background: #f3f6fd; color: #10224a;
  font: inherit; font-size: 14.5px; font-weight: 500; letter-spacing: -.011em; cursor: pointer; overflow: hidden; white-space: nowrap;
  box-shadow: 0 1px 0 #fff inset; transition: width .28s cubic-bezier(.22, 1, .36, 1), background-color .18s, border-color .18s, transform .12s; }
.ac-pill:hover { background: #e9effc; border-color: rgba(36, 86, 230, .25); }
.ac-pill:active { transform: scale(.98); }
.ac-pill:disabled { cursor: wait; opacity: .7; }
.ac-add { width: 38px; padding: 0 10px; justify-content: flex-start; }
.ac-add:hover, .ac-add:focus-visible { width: 118px; padding: 0 14px 0 11px; }
.ac-add span { opacity: 0; transform: translateX(-6px); transition: opacity .2s, transform .24s cubic-bezier(.22, 1, .36, 1); pointer-events: none; }
.ac-add:hover span, .ac-add:focus-visible span { opacity: 1; transform: none; }
.ac-scope { max-width: min(260px, 52vw); padding: 0 12px 0 12px; }
.ac-scope .ac-name { overflow: hidden; text-overflow: ellipsis; }
.ac-send { width: 38px; height: 38px; display: inline-flex; align-items: center; justify-content: center; flex: none; border: 0; border-radius: 50%; background: #e4eaf7; color: #8a98b8; cursor: pointer; transition: all .18s; }
.ac-send.ready { background: linear-gradient(145deg, #2a6bff, #1a3fc4); color: #fff; box-shadow: 0 12px 22px -12px #1a3fc4; }
.ac-send:disabled { cursor: not-allowed; }
.ac-send.ready:active { transform: scale(.94); }
.ac-pop { position: absolute; left: 12px; bottom: 64px; z-index: 30; width: 290px; max-width: calc(100% - 24px); padding: 8px; border-radius: 20px;
  background: linear-gradient(160deg, #fff, #f5f8ff); border: 1px solid rgba(16, 34, 74, .1);
  box-shadow: 0 26px 50px -14px rgba(16, 40, 120, .35), 0 1px 0 #fff inset; -webkit-backdrop-filter: blur(18px); backdrop-filter: blur(18px);
  transform-origin: bottom left; transition: opacity .18s, transform .2s cubic-bezier(.22, 1, .36, 1); }
.ac-pop.closed { opacity: 0; transform: translateY(6px) scale(.97); pointer-events: none; }
.ac-search { display: flex; align-items: center; gap: 8px; height: 34px; margin-bottom: 4px; padding: 0 10px; color: #66779c; }
.ac-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14px; color: #10224a; }
.ac-list { display: grid; gap: 2px; max-height: 260px; overflow-y: auto; }
.ac-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 38px; padding: 0 11px; border: 0; border-radius: 12px; background: transparent;
  font: inherit; font-size: 14.5px; font-weight: 500; letter-spacing: -.011em; color: #10224a; text-align: left; cursor: pointer; transition: background-color .14s; }
.ac-item:hover { background: rgba(36, 86, 230, .08); }
.ac-item .ac-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ac-item svg { flex: none; }
.ac-empty { padding: 10px 12px; font-size: 13.5px; color: #66779c; }
@media (prefers-reduced-motion: reduce) { .ac-pill, .ac-pop, .ac-add span { transition: none; } }
`;

export function AskComposer({
  value, onChange, onSubmit, busy = false, documents, scope, onScope, onFiles, uploading = false, placeholder = "Ask a question…",
}: AskComposerProps) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const fileRef = React.useRef(null as HTMLInputElement | null);
  const textRef = React.useRef(null as HTMLTextAreaElement | null);
  const current = documents.find((d) => d.id === scope);
  const ready = value.trim().length > 0 && !busy;
  const shown = documents.filter((d) => d.filename.toLowerCase().includes(search.trim().toLowerCase()));

  // Clicking anywhere else closes the picker.
  React.useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [open]);

  // The box grows with what is typed, up to a limit.
  React.useEffect(() => {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 150)}px`;
  }, [value]);

  const pick = (id: string) => {
    onScope(id);
    setOpen(false);
    setSearch("");
  };

  return (
    <div className="ac-card">
      <style>{CSS}</style>
      <input
        ref={fileRef}
        type="file"
        hidden
        multiple
        accept=".pdf,.png,.jpg,.jpeg,.zip"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />

      <div className={`ac-pop ${open ? "" : "closed"}`} aria-hidden={!open} onClick={(e) => e.stopPropagation()}>
        {documents.length > 6 && (
          <label className="ac-search">
            <Search size={15} />
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search documents" aria-label="Search documents" />
          </label>
        )}
        <div className="ac-list" role="listbox" aria-label="Where to look">
          <button type="button" role="option" aria-selected={!scope} className="ac-item" onClick={() => pick("")}>
            <span className="ac-name">All ready documents</span>
            {!scope && <Check size={16} />}
          </button>
          {shown.map((d) => (
            <button key={d.id} type="button" role="option" aria-selected={d.id === scope} className="ac-item" onClick={() => pick(d.id)}>
              <FileText size={15} />
              <span className="ac-name">{d.filename}</span>
              {d.id === scope && <Check size={16} />}
            </button>
          ))}
          {!documents.length && <p className="ac-empty">No ready documents yet. Use “Add files”.</p>}
          {documents.length > 0 && !shown.length && <p className="ac-empty">No matching documents</p>}
        </div>
      </div>

      <textarea
        ref={textRef}
        rows={1}
        value={value}
        maxLength={500}
        className="ac-input"
        placeholder={placeholder}
        aria-label="Question"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            if (ready) onSubmit();
          }
        }}
      />

      <div className="ac-row">
        <div className="ac-left">
          <button type="button" className="ac-pill ac-add" disabled={uploading} aria-label="Add files" onClick={() => fileRef.current?.click()}>
            {uploading ? <LoaderCircle size={16} className="spin" style={{ flex: "none" }} /> : <Plus size={16} style={{ flex: "none" }} />}
            <span>{uploading ? "Uploading" : "Add files"}</span>
          </button>
          <button
            type="button"
            className="ac-pill ac-scope"
            aria-haspopup="listbox"
            aria-expanded={open}
            onClick={(e) => {
              e.stopPropagation();
              setOpen((o) => !o);
            }}
          >
            <FileText size={15} style={{ flex: "none", color: "#2456e6" }} />
            <span className="ac-name">{current ? current.filename : "All ready documents"}</span>
            <ChevronDown size={14} style={{ flex: "none", color: "#66779c" }} />
          </button>
        </div>
        <button type="button" className={`ac-send ${ready ? "ready" : ""}`} disabled={!ready} aria-label="Ask" onClick={onSubmit}>
          {busy ? <LoaderCircle size={17} className="spin" /> : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
              <path d="M8 12.8V3.2M8 3.2L3.8 7.4M8 3.2L12.2 7.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>
      </div>
    </div>
  );
}

export default AskComposer;
