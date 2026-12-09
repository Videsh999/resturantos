import { randomUUID } from "node:crypto";
import type { RestaurantShowcase, ShowcaseHighlight, ShowcaseMediaItem } from "@/types";
import { showcaseRepository } from "@/lib/repositories/showcase.repository";
import type { UpdateRestaurantShowcaseInput } from "@/lib/validations";

export class ShowcaseServiceError extends Error {
  constructor(message: string, readonly statusCode = 400) {
    super(message);
  }
}

function normalizeMedia(items: UpdateRestaurantShowcaseInput["media"] = []): ShowcaseMediaItem[] {
  return items.map((item, index) => ({
    id: item.id?.trim() || `media-${randomUUID()}`,
    type: item.type,
    url: item.url.trim(),
    posterUrl: item.posterUrl?.trim() || undefined,
    caption: item.caption?.trim() || undefined,
    sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : index,
  })).sort((a, b) => a.sortOrder - b.sortOrder);
}

function normalizeHighlights(items: UpdateRestaurantShowcaseInput["highlights"] = []): ShowcaseHighlight[] {
  return items.map((item, index) => ({
    id: item.id?.trim() || `highlight-${randomUUID()}`,
    title: item.title.trim(),
    description: item.description?.trim() || undefined,
    sortOrder: typeof item.sortOrder === "number" ? item.sortOrder : index,
  })).sort((a, b) => a.sortOrder - b.sortOrder);
}

export class ShowcaseService {
  async getOrCreate(restaurantId: string) {
    return showcaseRepository.getOrCreate(restaurantId);
  }

  async update(restaurantId: string, input: UpdateRestaurantShowcaseInput) {
    const patch: Partial<RestaurantShowcase> = {};
    if (input.headline !== undefined) patch.headline = input.headline.trim();
    if (input.shortBody !== undefined) patch.shortBody = input.shortBody.trim();
    if (input.story !== undefined) patch.story = input.story.trim();
    if (input.heroImageUrl !== undefined) patch.heroImageUrl = input.heroImageUrl.trim() || undefined;
    if (input.heroVideoUrl !== undefined) patch.heroVideoUrl = input.heroVideoUrl.trim() || undefined;
    if (input.aboutStatus !== undefined) patch.aboutStatus = input.aboutStatus;
    if (input.galleryStatus !== undefined) patch.galleryStatus = input.galleryStatus;
    if (input.media !== undefined) patch.media = normalizeMedia(input.media);
    if (input.highlights !== undefined) patch.highlights = normalizeHighlights(input.highlights);
    return showcaseRepository.upsert(restaurantId, patch);
  }

  /**
   * Public guest payload — never leaks draft about/gallery content.
   * Returns null when there is nothing publishable to show.
   */
  toPublicShowcase(showcase: RestaurantShowcase) {
    const aboutPublished = showcase.aboutStatus === "PUBLISHED";
    const galleryPublished = showcase.galleryStatus === "PUBLISHED";
    if (!aboutPublished && !galleryPublished) return null;

    const media = galleryPublished
      ? showcase.media
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map(({ id, type, url, posterUrl, caption, sortOrder }) => ({
            id,
            type,
            url,
            posterUrl,
            caption,
            sortOrder,
          }))
      : [];

    const highlights = aboutPublished
      ? showcase.highlights
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map(({ id, title, description, sortOrder }) => ({
            id,
            title,
            description,
            sortOrder,
          }))
      : [];

    return {
      headline: aboutPublished ? showcase.headline || undefined : undefined,
      shortBody: aboutPublished ? showcase.shortBody || undefined : undefined,
      story: aboutPublished ? showcase.story || undefined : undefined,
      heroImageUrl: aboutPublished ? showcase.heroImageUrl || undefined : (galleryPublished ? showcase.heroImageUrl || undefined : undefined),
      heroVideoUrl: aboutPublished ? showcase.heroVideoUrl || undefined : undefined,
      aboutPublished,
      galleryPublished,
      media,
      highlights,
    };
  }
}

export const showcaseService = new ShowcaseService();
