import { randomUUID } from "node:crypto";
import type { RestaurantShowcase } from "@/types";
import { RestaurantShowcaseModel } from "@/lib/db/models";
import { connectToDatabase } from "@/lib/db/mongodb";
import { toDomain } from "@/lib/db/mongo-mappers";

const toShowcase = (value: unknown) => toDomain<RestaurantShowcase>(value);

export class ShowcaseRepository {
  async findByRestaurant(restaurantId: string): Promise<RestaurantShowcase | null> {
    await connectToDatabase();
    const record = await RestaurantShowcaseModel.findOne({ restaurantId }).lean();
    return record ? toShowcase(record) : null;
  }

  async getOrCreate(restaurantId: string): Promise<RestaurantShowcase> {
    await connectToDatabase();
    const existing = await RestaurantShowcaseModel.findOne({ restaurantId }).lean();
    if (existing) return toShowcase(existing);

    const now = new Date().toISOString();
    try {
      const [record] = await RestaurantShowcaseModel.create([
        {
          restaurantId,
          headline: "",
          shortBody: "",
          story: "",
          aboutStatus: "DRAFT",
          galleryStatus: "DRAFT",
          media: [],
          highlights: [],
          id: `showcase-${randomUUID()}`,
          createdAt: now,
          updatedAt: now,
        },
      ]);
      return toShowcase(record.toObject());
    } catch {
      const raced = await RestaurantShowcaseModel.findOne({ restaurantId }).lean();
      if (raced) return toShowcase(raced);
      throw new Error("Unable to create showcase.");
    }
  }

  async upsert(restaurantId: string, patch: Partial<RestaurantShowcase>): Promise<RestaurantShowcase> {
    await connectToDatabase();
    const current = await this.getOrCreate(restaurantId);
    const now = new Date().toISOString();
    const updated = await RestaurantShowcaseModel.findOneAndUpdate(
      { restaurantId, id: current.id },
      { $set: { ...patch, updatedAt: now } },
      { new: true },
    ).lean();
    if (!updated) throw new Error("Unable to save showcase.");
    return toShowcase(updated);
  }
}

export const showcaseRepository = new ShowcaseRepository();
