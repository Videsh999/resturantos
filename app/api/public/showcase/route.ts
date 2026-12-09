import { NextResponse } from "next/server";
import { isShowcaseGuestEnabled } from "@/lib/features";
import { restaurantService } from "@/lib/services/restaurant.service";
import { showcaseService } from "@/lib/services/showcase.service";

export async function GET(request: Request) {
  const slug = new URL(request.url).searchParams.get("slug")?.trim();
  if (!slug) return NextResponse.json({ success: false, error: "Restaurant slug is required." }, { status: 400 });

  const restaurant = await restaurantService.getBySlug(slug);
  if (!restaurant || restaurant.isActive === false) {
    return NextResponse.json({ success: false, error: "Restaurant not found" }, { status: 404 });
  }
  if (!isShowcaseGuestEnabled(restaurant)) {
    return NextResponse.json({ success: false, error: "Showcase is not enabled for this restaurant." }, { status: 403 });
  }

  try {
    const showcase = await showcaseService.getOrCreate(restaurant.id);
    const data = showcaseService.toPublicShowcase(showcase);
    if (!data) {
      return NextResponse.json({ success: true, data: null }, { headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ success: false, error: "Unable to load showcase." }, { status: 500 });
  }
}
