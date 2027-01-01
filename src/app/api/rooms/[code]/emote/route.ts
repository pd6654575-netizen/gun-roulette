import { NextRequest, NextResponse } from "next/server";
import { sendRoomEmote } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerId: number;
      token: string;
      emote: string;
    };
    const result = await sendRoomEmote(
      code,
      Number(body.playerId),
      String(body.token ?? ""),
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
