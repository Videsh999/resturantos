import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminRestaurantFeature } from "@/lib/admin-api";
import { tableSessionService, TableSessionServiceError } from "@/lib/services/table-session.service";

const bodySchema = z
  .object({
    confirmUnpaid: z.boolean().optional(),
  })
  .strict();

/** Free a table — paid visits reuse captain close; unpaid needs confirmUnpaid. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ tableId: string }> },
) {
  const auth = await requireAdminRestaurantFeature("TABLE_MANAGEMENT");
  if (!auth.ok) return auth.response;
  const { tableId } = await params;
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ success: false, error: "Invalid free-table request" }, { status: 400 });
  }

  const actor = {
    role: "RESTAURANT_ADMIN" as const,
    id: auth.accountId,
    email: auth.email,
  };

  try {
    const data = await tableSessionService.freeTable(auth.restaurantId, tableId, actor, {
      confirmUnpaid: parsed.data.confirmUnpaid,
      organizationId: auth.restaurant.organizationId,
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    const status = error instanceof TableSessionServiceError ? error.statusCode : 409;
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Unable to free table" },
      { status },
    );
  }
}
