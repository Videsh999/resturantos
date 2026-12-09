import { NextResponse } from "next/server";
import { requireRestaurantAdmin } from "@/lib/auth-server";
import { canManageShowcase } from "@/lib/features";
import { restaurantService } from "@/lib/services/restaurant.service";
import { updateShowcaseSettingsSchema } from "@/lib/validations";

export async function GET() {
  const { admin, error } = await requireRestaurantAdmin();
  if (error) return error;
  const restaurant = await restaurantService.getById(admin.restaurantId);
  if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  if (!canManageShowcase(restaurant)) {
    return NextResponse.json({ success: false, error: "Showcase is not available on your plan." }, { status: 403 });
  }
  return NextResponse.json({
    success: true,
    data: {
      enabled: restaurant.showcaseSettings?.enabled === true,
      entitled: true,
    },
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: Request) {
  try {
    const { admin, error } = await requireRestaurantAdmin();
    if (error) return error;
    const restaurant = await restaurantService.getById(admin.restaurantId);
    if (!restaurant) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
    if (!canManageShowcase(restaurant)) {
      return NextResponse.json({ success: false, error: "Showcase is not available on your plan." }, { status: 403 });
    }

    const input = updateShowcaseSettingsSchema.parse(await request.json());
    const updated = await restaurantService.update(admin.restaurantId, {
      showcaseSettings: {
        ...(restaurant.showcaseSettings ?? {}),
        enabled: input.enabled,
      },
    });
    if (!updated) return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });

    return NextResponse.json({
      success: true,
      data: { enabled: updated.showcaseSettings?.enabled === true },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    const validation = err && typeof err === "object" && "issues" in err;
    return NextResponse.json(
      { success: false, error: validation ? "Invalid showcase setting." : "Unable to update showcase setting." },
      { status: validation ? 400 : 500 },
    );
  }
}
