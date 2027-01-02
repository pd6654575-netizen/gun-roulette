import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";
import { getRoomState, resolveSeatByUserId } from "@/lib/roomStore";

export const dynamic = "force-dynamic";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;

  try {
    const { code } = await context.params;
    const seat = await resolveSeatByUserId(code, authCheck.user.id);
    if ("error" in seat) {
      if (authCheck.user.role === "admin" && seat.status === 403) {
        const adminState = await getRoomState(code, null, null);
        if ("error" in adminState) {
          return NextResponse.json(
            { error: adminState.error },
            { status: adminState.status }
          );
        }
        return NextResponse.json(adminState);
      }
      return NextResponse.json({ error: seat.error }, { status: seat.status });
    }

    const result = await getRoomState(code, seat.playerId, seat.token);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("GET /api/rooms/[code] failed:", err);
    return NextResponse.json(
      { error: "Gagal mengambil state room." },
      { status: 500 }
    );
  }
}
