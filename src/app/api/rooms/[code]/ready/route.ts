import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";
import { resolveSeatByUserId, togglePlayerReady } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;

  try {
    const { code } = await context.params;
    const seat = await resolveSeatByUserId(code, authCheck.user.id);
    if ("error" in seat) {
      return NextResponse.json({ error: seat.error }, { status: seat.status });
    }
    const body = (await req.json()) as { ready?: boolean };
    const result = await togglePlayerReady(
      code,
      seat.playerId,
      seat.token,
      body.ready
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/ready failed:", err);
    return NextResponse.json(
      { error: "Gagal mengubah status siap." },
      { status: 500 }
    );
  }
}
