"use client";
import { useEffect, useId, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useI18n } from "@/components/providers";
import { href } from "@/i18n/config";
import { SearchIcon } from "@/components/ui/icons";

type Suggestion = { type: "product" | "boutique" | "category" | "history" | "query"; label: string; path: string; sub?: string };

export function SearchBox() {
  const { locale, dict } = useI18n();
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [items, setItems] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const listId = useId();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    if (!open) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search/suggest?locale=${locale}&q=${encodeURIComponent(q)}`);
        if (res.ok) setItems((await res.json()).items);
      } catch {}
    }, 160);
    return () => clearTimeout(timer.current);
  }, [q, open, locale]);

  function go(path: string) {
    setOpen(false);
    router.push(path);
  }
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (active >= 0 && items[active]) return go(items[active].path);
    go(href(locale, `/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`));
  }

  return (
    <form role="search" onSubmit={submit} className="relative">
      <label htmlFor={`${listId}-input`} className="sr-only">{dict.common.search}</label>
      <SearchIcon size={18} className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-muted" />
      <input
        id={`${listId}-input`}
        className="input rounded-full ps-10"
        type="search"
        value={q}
        placeholder={dict.nav.searchPlaceholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && items.length > 0}
        aria-controls={listId}
        aria-autocomplete="list"
        onChange={(e) => { setQ(e.target.value); setActive(-1); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, items.length - 1)); }
          if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, -1)); }
          if (e.key === "Escape") setOpen(false);
        }}
        maxLength={100}
      />
      {open && items.length > 0 && (
        <ul id={listId} role="listbox" className="card absolute inset-x-0 top-full z-50 mt-2 max-h-96 overflow-auto p-1.5">
          {items.map((it, i) => (
            <li key={`${it.type}-${it.path}-${i}`} role="option" aria-selected={i === active}>
              <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => go(it.path)}
                className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-start text-sm ${i === active ? "bg-sand" : "hover:bg-sand/60"}`}>
                <span className="truncate">{it.label}</span>
                <span className="shrink-0 text-[11px] uppercase tracking-wide text-muted">
                  {it.type === "history" ? dict.search.recent : it.type === "boutique" ? dict.search.boutiques : it.type === "category" ? dict.search.categories : it.sub ?? ""}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
