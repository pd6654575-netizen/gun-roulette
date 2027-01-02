import { NextRequest, NextResponse } from "next/server";
import { joinRoom } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerName?: string;
      character?: string;
    };
    const result = await joinRoom(
      code,
      body.playerName ?? "Pemain",
      body.character
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/join failed:", err);
    return NextResponse.json(
      { error: "Gagal bergabung ke room." },
      { status: 500 }
    );
  }
}
