import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";
import { resolveSeatByUserId, sendRoomEmote } from "@/lib/roomStore";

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
    const body = (await req.json()) as { emote?: string };
    const result = await sendRoomEmote(
      code,
      seat.playerId,
      seat.token,
      String(body.emote ?? "")
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/emote failed:", err);
    return NextResponse.json(
      { error: "Gagal mengirim emote." },
      { status: 500 }
    );
  }
}
