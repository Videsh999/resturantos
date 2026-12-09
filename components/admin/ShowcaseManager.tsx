"use client";

import { FormEvent, useMemo, useState } from "react";
import type { RestaurantShowcase, ShowcaseHighlight, ShowcaseMediaItem, ShowcasePublishStatus } from "@/types";
import { ImagePlus, RefreshCw, Sparkles, Trash2, Video } from "lucide-react";
import MediaPicker from "@/components/admin/MediaPicker";
import SmartImage from "@/components/shared/SmartImage";

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const result = await response.json() as { success: boolean; data?: T; error?: string };
  if (!response.ok || !result.success) throw new Error(result.error ?? "Request failed");
  return result.data as T;
}

function statusLabel(status: ShowcasePublishStatus) {
  return status === "PUBLISHED" ? "Published" : "Draft";
}

export default function ShowcaseManager({
  initialShowcase,
  initialEnabled,
  restaurantId,
  mediaLibraryEnabled,
}: {
  initialShowcase: RestaurantShowcase;
  initialEnabled: boolean;
  restaurantId: string;
  mediaLibraryEnabled: boolean;
}) {
  const [showcase, setShowcase] = useState(initialShowcase);
  const [enabled, setEnabled] = useState(initialEnabled);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [mediaPickerType, setMediaPickerType] = useState<"IMAGE" | "VIDEO" | null>(null);
  const [mediaPickerTarget, setMediaPickerTarget] = useState<"hero" | "gallery">("gallery");

  const [form, setForm] = useState({
    headline: showcase.headline ?? "",
    shortBody: showcase.shortBody ?? "",
    story: showcase.story ?? "",
    heroImageUrl: showcase.heroImageUrl ?? "",
    heroVideoUrl: showcase.heroVideoUrl ?? "",
    aboutStatus: showcase.aboutStatus,
    galleryStatus: showcase.galleryStatus,
    highlightsText: (showcase.highlights ?? [])
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => (item.description ? `${item.title} — ${item.description}` : item.title))
      .join("\n"),
  });
  const [media, setMedia] = useState<ShowcaseMediaItem[]>(
    (showcase.media ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder),
  );

  const stats = useMemo(() => ({
    mediaCount: media.length,
    highlightCount: form.highlightsText.split("\n").map((line) => line.trim()).filter(Boolean).length,
    aboutReady: Boolean(form.headline.trim() || form.shortBody.trim() || form.story.trim()),
  }), [media.length, form.highlightsText, form.headline, form.shortBody, form.story]);

  const refresh = async () => {
    setMessage("");
    try {
      const [next, settings] = await Promise.all([
        request<RestaurantShowcase>("/api/showcase"),
        request<{ enabled: boolean }>("/api/admin/showcase-settings"),
      ]);
      setShowcase(next);
      setEnabled(settings.enabled);
      setForm({
        headline: next.headline ?? "",
        shortBody: next.shortBody ?? "",
        story: next.story ?? "",
        heroImageUrl: next.heroImageUrl ?? "",
        heroVideoUrl: next.heroVideoUrl ?? "",
        aboutStatus: next.aboutStatus,
        galleryStatus: next.galleryStatus,
        highlightsText: (next.highlights ?? [])
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map((item) => (item.description ? `${item.title} — ${item.description}` : item.title))
          .join("\n"),
      });
      setMedia((next.media ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to refresh showcase.");
    }
  };

  const toggleEnabled = async (next: boolean) => {
    setToggling(true);
    setMessage("");
    try {
      const settings = await request<{ enabled: boolean }>("/api/admin/showcase-settings", {
        method: "PATCH",
        body: JSON.stringify({ enabled: next }),
      });
      setEnabled(settings.enabled);
      setMessage(settings.enabled
        ? "Gallery & Our Story is ON — guests will see it on the QR menu."
        : "Gallery & Our Story is OFF — hidden from guests. Your content is kept.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update Gallery & Story setting.");
    } finally {
      setToggling(false);
    }
  };

  const parseHighlights = (): ShowcaseHighlight[] =>
    form.highlightsText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) => {
        const [titlePart, ...rest] = line.split("—");
        const title = (titlePart ?? line).trim();
        const description = rest.join("—").trim();
        return {
          id: showcase.highlights[index]?.id ?? `highlight-${index + 1}`,
          title,
          description: description || undefined,
          sortOrder: index,
        };
      });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const saved = await request<RestaurantShowcase>("/api/showcase", {
        method: "PUT",
        body: JSON.stringify({
          headline: form.headline,
          shortBody: form.shortBody,
          story: form.story,
          heroImageUrl: form.heroImageUrl,
          heroVideoUrl: form.heroVideoUrl,
          aboutStatus: form.aboutStatus,
          galleryStatus: form.galleryStatus,
          media: media.map((item, index) => ({ ...item, sortOrder: index })),
          highlights: parseHighlights(),
        }),
      });
      setShowcase(saved);
      setMedia((saved.media ?? []).slice().sort((a, b) => a.sortOrder - b.sortOrder));
      setMessage("Showcase saved.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save showcase.");
    } finally {
      setSaving(false);
    }
  };

  const addMediaFromUrl = (type: "IMAGE" | "VIDEO") => {
    const url = window.prompt(type === "IMAGE" ? "Image URL" : "Video URL");
    if (!url?.trim()) return;
    setMedia((current) => [
      ...current,
      {
        id: `media-${Date.now()}`,
        type,
        url: url.trim(),
        sortOrder: current.length,
      },
    ]);
  };

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-neutral-900 sm:text-3xl">Gallery & Our Story</h1>
          <p className="mt-1 max-w-2xl text-sm text-neutral-500">
            Publish your story and a calm, premium gallery for guests — separate from menu and events.
          </p>
        </div>
        <button type="button" onClick={() => void refresh()} aria-label="Refresh showcase" className="grid h-10 w-10 place-items-center rounded-xl border border-neutral-300 text-neutral-700">
          <RefreshCw className="h-4 w-4" />
        </button>
      </header>

      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
        <div>
          <h2 className="text-sm font-bold text-neutral-900">Show on guest QR menu</h2>
          <p className="mt-1 text-sm text-neutral-500">
            When ON, guests see Our Story & Gallery on the QR menu. When OFF, it stays hidden but your content is kept.
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          disabled={toggling}
          onClick={() => void toggleEnabled(!enabled)}
          className={`relative h-8 w-14 rounded-full transition ${enabled ? "bg-emerald-600" : "bg-neutral-300"} disabled:opacity-50`}
        >
          <span className={`absolute top-1 h-6 w-6 rounded-full bg-white transition ${enabled ? "left-7" : "left-1"}`} />
        </button>
      </section>

      <section className="grid gap-3 sm:grid-cols-3">
        {[
          { label: "Gallery items", value: stats.mediaCount },
          { label: "Pride points", value: stats.highlightCount },
          { label: "About draft ready", value: stats.aboutReady ? "Yes" : "No" },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{card.label}</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-neutral-900">{card.value}</p>
          </div>
        ))}
      </section>

      {message && <p role="alert" className="text-sm text-neutral-700">{message}</p>}

      <form onSubmit={save} className="space-y-6">
        <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-neutral-700" />
              <h2 className="text-sm font-bold text-neutral-900">Our Story</h2>
            </div>
            <label className="text-xs text-neutral-500">
              Visibility
              <select
                value={form.aboutStatus}
                onChange={(e) => setForm({ ...form, aboutStatus: e.target.value as ShowcasePublishStatus })}
                className="ml-2 h-9 rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm"
              >
                <option value="DRAFT">{statusLabel("DRAFT")}</option>
                <option value="PUBLISHED">{statusLabel("PUBLISHED")}</option>
              </select>
            </label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-neutral-500 sm:col-span-2">Headline
              <input value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} maxLength={160} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="A house of hospitality since 1987" />
            </label>
            <label className="text-xs text-neutral-500 sm:col-span-2">Short body
              <textarea value={form.shortBody} onChange={(e) => setForm({ ...form, shortBody: e.target.value })} rows={2} maxLength={400} className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm" placeholder="One or two lines guests read first." />
            </label>
            <label className="text-xs text-neutral-500 sm:col-span-2">Longer story (optional)
              <textarea value={form.story} onChange={(e) => setForm({ ...form, story: e.target.value })} rows={5} maxLength={6000} className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm" placeholder="Heritage, craft, and the people behind the experience." />
            </label>
            <label className="text-xs text-neutral-500">Hero image URL
              <div className="mt-1 flex gap-2">
                <input value={form.heroImageUrl} onChange={(e) => setForm({ ...form, heroImageUrl: e.target.value })} className="h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="https://..." />
                {mediaLibraryEnabled ? (
                  <button type="button" onClick={() => { setMediaPickerTarget("hero"); setMediaPickerType("IMAGE"); }} className="shrink-0 rounded-xl border border-neutral-300 px-3 text-sm font-semibold text-neutral-700">Library</button>
                ) : null}
              </div>
            </label>
            <label className="text-xs text-neutral-500">Hero video URL (optional)
              <input value={form.heroVideoUrl} onChange={(e) => setForm({ ...form, heroVideoUrl: e.target.value })} className="mt-1 h-10 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm" placeholder="https://..." />
            </label>
            <label className="text-xs text-neutral-500 sm:col-span-2">Pride points / highlights (one per line — use “Title — detail”)
              <textarea value={form.highlightsText} onChange={(e) => setForm({ ...form, highlightsText: e.target.value })} rows={4} className="mt-1 w-full rounded-xl border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm" placeholder={"Chef’s tasting legacy — curated seasonal menus\nPrivate dining — quiet rooms for celebrations"} />
            </label>
          </div>
          {form.heroImageUrl ? (
            <div className="relative aspect-[21/9] overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50">
              <SmartImage src={form.heroImageUrl} alt="" sizes="(max-width: 1024px) 100vw, 960px" className="object-cover" />
            </div>
          ) : null}
        </section>

        <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-neutral-900">Gallery</h2>
            <label className="text-xs text-neutral-500">
              Visibility
              <select
                value={form.galleryStatus}
                onChange={(e) => setForm({ ...form, galleryStatus: e.target.value as ShowcasePublishStatus })}
                className="ml-2 h-9 rounded-xl border border-neutral-300 bg-neutral-50 px-3 text-sm"
              >
                <option value="DRAFT">{statusLabel("DRAFT")}</option>
                <option value="PUBLISHED">{statusLabel("PUBLISHED")}</option>
              </select>
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            {mediaLibraryEnabled ? (
              <>
                <button type="button" onClick={() => { setMediaPickerTarget("gallery"); setMediaPickerType("IMAGE"); }} className="inline-flex h-10 items-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm font-semibold text-neutral-800">
                  <ImagePlus className="h-4 w-4" /> Add photo
                </button>
                <button type="button" onClick={() => { setMediaPickerTarget("gallery"); setMediaPickerType("VIDEO"); }} className="inline-flex h-10 items-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm font-semibold text-neutral-800">
                  <Video className="h-4 w-4" /> Add video
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => addMediaFromUrl("IMAGE")} className="inline-flex h-10 items-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm font-semibold text-neutral-800">
                  <ImagePlus className="h-4 w-4" /> Add photo URL
                </button>
                <button type="button" onClick={() => addMediaFromUrl("VIDEO")} className="inline-flex h-10 items-center gap-2 rounded-xl border border-neutral-300 px-3 text-sm font-semibold text-neutral-800">
                  <Video className="h-4 w-4" /> Add video URL
                </button>
              </>
            )}
          </div>

          {media.length === 0 ? (
            <p className="rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-8 text-center text-sm text-neutral-500">
              No gallery media yet. Add photos or short clips that feel true to your space.
            </p>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {media.map((item) => (
                <li key={item.id} className="overflow-hidden rounded-2xl border border-neutral-200 bg-neutral-50">
                  <div className="relative aspect-[4/3] bg-neutral-200">
                    {item.type === "IMAGE" ? (
                      <SmartImage src={item.url} alt={item.caption ?? ""} sizes="(max-width: 640px) 50vw, 280px" className="object-cover" />
                    ) : (
                      <div className="grid h-full place-items-center text-sm font-semibold text-neutral-600">
                        <Video className="mb-2 h-6 w-6" /> Video
                      </div>
                    )}
                  </div>
                  <div className="space-y-2 p-3">
                    <input
                      value={item.caption ?? ""}
                      onChange={(e) => setMedia((current) => current.map((entry) => entry.id === item.id ? { ...entry, caption: e.target.value } : entry))}
                      className="h-9 w-full rounded-lg border border-neutral-300 bg-white px-2 text-sm"
                      placeholder="Caption (optional)"
                    />
                    <button
                      type="button"
                      onClick={() => setMedia((current) => current.filter((entry) => entry.id !== item.id))}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-neutral-300 px-2.5 text-xs font-semibold text-neutral-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className="inline-flex h-11 items-center rounded-xl bg-neutral-900 px-5 text-sm font-bold text-white disabled:opacity-50">
            {saving ? "Saving…" : "Save Gallery & Story"}
          </button>
          <p className="text-xs text-neutral-500">
            Draft content stays private. Only Published story/gallery appears for guests when this module is ON for the QR menu.
          </p>
        </div>
      </form>

      {mediaLibraryEnabled && mediaPickerType ? (
        <MediaPicker
          open
          mediaType={mediaPickerType}
          restaurantId={restaurantId}
          onClose={() => setMediaPickerType(null)}
          onSelect={(picked) => {
            if (mediaPickerTarget === "hero") {
              setForm((current) => ({ ...current, heroImageUrl: picked.url }));
            } else {
              setMedia((current) => [
                ...current,
                {
                  id: `media-${Date.now()}`,
                  type: picked.type,
                  url: picked.url,
                  sortOrder: current.length,
                },
              ]);
            }
            setMediaPickerType(null);
          }}
        />
      ) : null}
    </div>
  );
}
