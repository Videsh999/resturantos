import { NextResponse } from "next/server";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { requireRestaurantFeature } from "@/lib/feature-access";
import { restaurantService } from "@/lib/services/restaurant.service";
import { showcaseService, ShowcaseServiceError } from "@/lib/services/showcase.service";
import { updateRestaurantShowcaseSchema } from "@/lib/validations";

export async function GET() {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  const feature = requireRestaurantFeature(restaurant, "SHOWCASE");
  if (!feature.allowed) return NextResponse.json({ success: false, error: feature.reason }, { status: 403 });

  try {
    const data = await showcaseService.getOrCreate(admin.restaurantId);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ success: false, error: "Unable to load showcase." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  const feature = requireRestaurantFeature(restaurant, "SHOWCASE");
  if (!feature.allowed) return NextResponse.json({ success: false, error: feature.reason }, { status: 403 });

  try {
    const input = updateRestaurantShowcaseSchema.parse(await request.json());
    const data = await showcaseService.update(admin.restaurantId, input);
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const validation = err && typeof err === "object" && "issues" in err;
    return NextResponse.json(
      {
        success: false,
        error: validation
          ? "Invalid showcase details."
          : err instanceof ShowcaseServiceError
            ? err.message
            : "Unable to save showcase.",
      },
      {
        status: validation ? 400 : err instanceof ShowcaseServiceError ? err.statusCode : 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
