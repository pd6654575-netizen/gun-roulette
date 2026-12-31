import { NextRequest, NextResponse } from "next/server";
import { leaveRoom } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as { playerId: number; token: string };
    const result = await leaveRoom(
      code,
      Number(body.playerId),
      String(body.token ?? "")
    );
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
