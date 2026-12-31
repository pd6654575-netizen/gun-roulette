import { NextRequest, NextResponse } from "next/server";
import { getRoomState } from "@/lib/roomStore";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const playerIdParam = req.nextUrl.searchParams.get("playerId");
    const token = req.nextUrl.searchParams.get("token");
    const playerId = playerIdParam !== null ? Number(playerIdParam) : null;

    const result = await getRoomState(
      code,
      Number.isFinite(playerId) ? playerId : null,
      token
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("GET /api/rooms/[code] failed:", err);
    return NextResponse.json({ error: "Gagal mengambil state room." }, { status: 500 });
  }
}
