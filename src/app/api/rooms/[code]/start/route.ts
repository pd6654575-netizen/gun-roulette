import { NextRequest, NextResponse } from "next/server";
import { startRoomMatch } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as { playerId: number; token: string };
    const result = await startRoomMatch(
      code,
      Number(body.playerId),
      String(body.token ?? "")
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/start failed:", err);
    return NextResponse.json(
      { error: "Gagal memulai permainan." },
      { status: 500 }
    );
  }
}
