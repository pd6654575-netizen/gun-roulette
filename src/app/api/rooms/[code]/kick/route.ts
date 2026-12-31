import { NextRequest, NextResponse } from "next/server";
import { kickPlayerFromRoom } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerId: number;
      token: string;
      targetPlayerId: number;
    };
    const result = await kickPlayerFromRoom(
      code,
      Number(body.playerId),
      String(body.token ?? ""),
      Number(body.targetPlayerId)
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/kick failed:", err);
    return NextResponse.json(
      { error: "Gagal mengeluarkan pemain." },
      { status: 500 }
    );
  }
}
