import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";
import { leaveRoom, resolveSeatByUserId } from "@/lib/roomStore";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;

  try {
    const { code } = await context.params;
    const seat = await resolveSeatByUserId(code, authCheck.user.id);
    if ("error" in seat) {
      if (seat.status === 404) return NextResponse.json({ ok: true });
      return NextResponse.json({ error: seat.error }, { status: seat.status });
    }
    const result = await leaveRoom(code, seat.playerId, seat.token);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/leave failed:", err);
    return NextResponse.json(
      { error: "Gagal keluar dari room." },
      { status: 500 }
    );
  }
}
