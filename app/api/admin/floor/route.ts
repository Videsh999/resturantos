import { NextResponse } from "next/server";
import { requireAdminRestaurantFeature } from "@/lib/admin-api";
import { tableSessionService } from "@/lib/services/table-session.service";

/** Live floor snapshot: every table with party / bill / free status. */
export async function GET() {
  const auth = await requireAdminRestaurantFeature("TABLE_MANAGEMENT");
  if (!auth.ok) return auth.response;
  const data = await tableSessionService.listFloor(auth.restaurantId);
  return NextResponse.json({ success: true, data }, { headers: { "Cache-Control": "no-store" } });
}
