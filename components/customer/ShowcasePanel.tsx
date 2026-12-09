"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, X } from "lucide-react";
import SmartImage from "@/components/shared/SmartImage";

type PublicMedia = {
  id: string;
  type: "IMAGE" | "VIDEO";
  url: string;
  posterUrl?: string;
  caption?: string;
  sortOrder: number;
};

type PublicHighlight = {
  id: string;
  title: string;
  description?: string;
  sortOrder: number;
};

type PublicShowcase = {
  headline?: string;
  shortBody?: string;
  story?: string;
  heroImageUrl?: string;
  heroVideoUrl?: string;
  aboutPublished: boolean;
  galleryPublished: boolean;
  media: PublicMedia[];
  highlights: PublicHighlight[];
};

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const result = await response.json() as { success: boolean; data?: T; error?: string };
  if (!response.ok || !result.success) throw new Error(result.error ?? "Unable to load showcase.");
  return result.data as T;
}

export default function ShowcasePanel({
  restaurantSlug,
  restaurantName,
  onClose,
}: {
  restaurantSlug: string;
  restaurantName?: string;
  onClose: () => void;
}) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const [data, setData] = useState<PublicShowcase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [lightbox, setLightbox] = useState<PublicMedia | null>(null);
  const [storyExpanded, setStoryExpanded] = useState(false);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (lightbox) setLightbox(null);
        else onCloseRef.current();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener("keydown", onKeyDown);
      previous?.focus({ preventScroll: true });
    };
  }, [lightbox]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const next = await getJson<PublicShowcase | null>(`/api/public/showcase?slug=${encodeURIComponent(restaurantSlug)}`);
        if (!cancelled) setData(next);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Unable to load showcase.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [restaurantSlug]);

  const title = data?.headline?.trim() || restaurantName || "Our Story";

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-6">
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Our Story"
        className="flex max-h-[96dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-[#F7F3EC] shadow-2xl sm:max-h-[90vh] sm:rounded-[28px]"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#E7DFD4] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-2">
            <button type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-[#E7DFD4] bg-white text-neutral-700 sm:hidden" aria-label="Back">
              <ArrowLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7B62]">Our Story</p>
              <h2 className="truncate text-base font-semibold text-[#2D2926]">{title}</h2>
            </div>
          </div>
          <button ref={closeButtonRef} type="button" onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full border border-[#E7DFD4] bg-white text-neutral-700" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {loading ? (
            <div className="space-y-4 p-5">
              <div className="aspect-[16/10] animate-pulse rounded-2xl bg-[#E7DFD4]/70" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-[#E7DFD4]/70" />
              <div className="h-4 w-full animate-pulse rounded bg-[#E7DFD4]/70" />
            </div>
          ) : error ? (
            <p role="alert" className="p-5 text-sm text-rose-700">{error}</p>
          ) : !data ? (
            <p className="p-5 text-sm text-neutral-600">Our story is being prepared. Please check back soon.</p>
          ) : (
            <div className="pb-8">
              {(data.heroImageUrl || data.heroVideoUrl) ? (
                <div className="relative aspect-[16/10] overflow-hidden bg-[#2D2926]">
                  {data.heroVideoUrl ? (
                    <video
                      src={data.heroVideoUrl}
                      poster={data.heroImageUrl}
                      className="h-full w-full object-cover"
                      autoPlay
                      muted
                      loop
                      playsInline
                    />
                  ) : data.heroImageUrl ? (
                    <SmartImage src={data.heroImageUrl} alt="" sizes="(max-width: 768px) 100vw, 768px" className="object-cover" priority />
                  ) : null}
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
                  {data.aboutPublished && data.headline ? (
                    <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6">
                      <p className="max-w-xl font-display text-2xl font-semibold leading-tight text-white sm:text-3xl">{data.headline}</p>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {data.aboutPublished && (
                <div className="space-y-5 px-5 pt-5 sm:px-6">
                  {!data.heroImageUrl && !data.heroVideoUrl && data.headline ? (
                    <h3 className="font-display text-2xl font-semibold text-[#2D2926]">{data.headline}</h3>
                  ) : null}
                  {data.shortBody ? (
                    <p className="text-[15px] leading-relaxed text-[#4A433C]">{data.shortBody}</p>
                  ) : null}
                  {data.story ? (
                    <div>
                      <p className={`whitespace-pre-wrap text-sm leading-relaxed text-[#5C534C] ${storyExpanded ? "" : "line-clamp-6"}`}>
                        {data.story}
                      </p>
                      {data.story.length > 280 ? (
                        <button
                          type="button"
                          onClick={() => setStoryExpanded((value) => !value)}
                          className="mt-2 text-sm font-semibold text-[#9A7B62]"
                        >
                          {storyExpanded ? "Show less" : "Read the full story"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {data.highlights.length > 0 ? (
                    <ul className="grid gap-3 sm:grid-cols-2">
                      {data.highlights.map((item) => (
                        <li key={item.id} className="rounded-2xl border border-[#E7DFD4] bg-white/70 px-4 py-3.5">
                          <p className="text-sm font-semibold text-[#2D2926]">{item.title}</p>
                          {item.description ? (
                            <p className="mt-1 text-xs leading-relaxed text-[#6B6259]">{item.description}</p>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              )}

              {data.galleryPublished && data.media.length > 0 ? (
                <div className="mt-6 px-5 sm:px-6">
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#9A7B62]">Gallery</p>
                      <h3 className="text-lg font-semibold text-[#2D2926]">Inside the house</h3>
                    </div>
                    <p className="text-xs text-neutral-500">{data.media.length} pieces</p>
                  </div>
                  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {data.media.map((item) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => setLightbox(item)}
                          className="group relative aspect-square w-full overflow-hidden rounded-2xl bg-[#E7DFD4]"
                        >
                          {item.type === "IMAGE" ? (
                            <SmartImage src={item.url} alt={item.caption ?? ""} sizes="(max-width: 640px) 45vw, 220px" className="object-cover transition duration-500 group-hover:scale-[1.03]" />
                          ) : (
                            <video
                              src={item.url}
                              poster={item.posterUrl}
                              className="h-full w-full object-cover"
                              muted
                              playsInline
                              preload="metadata"
                            />
                          )}
                          {item.caption ? (
                            <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-2.5 pb-2 pt-6 text-left text-[11px] font-medium text-white opacity-0 transition group-hover:opacity-100">
                              {item.caption}
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </section>

      {lightbox ? (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-4" onClick={() => setLightbox(null)}>
          <button type="button" className="absolute right-4 top-4 grid h-10 w-10 place-items-center rounded-full bg-white/10 text-white" aria-label="Close media" onClick={() => setLightbox(null)}>
            <X className="h-5 w-5" />
          </button>
          <div className="max-h-[90vh] w-full max-w-4xl" onClick={(event) => event.stopPropagation()}>
            {lightbox.type === "IMAGE" ? (
              <div className="relative mx-auto aspect-[4/3] max-h-[80vh] w-full overflow-hidden rounded-2xl">
                <SmartImage src={lightbox.url} alt={lightbox.caption ?? ""} sizes="(max-width: 1024px) 100vw, 896px" className="object-contain" />
              </div>
            ) : (
              <video src={lightbox.url} poster={lightbox.posterUrl} controls autoPlay className="max-h-[80vh] w-full rounded-2xl bg-black" />
            )}
            {lightbox.caption ? <p className="mt-3 text-center text-sm text-white/85">{lightbox.caption}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
