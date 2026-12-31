import { NextRequest, NextResponse } from "next/server";
import { sendRoomChat } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerId: number;
      token: string;
      text: string;
    };
    const result = await sendRoomChat(
      code,
      Number(body.playerId),
      String(body.token ?? ""),
      String(body.text ?? "")
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/chat failed:", err);
    return NextResponse.json(
      { error: "Gagal mengirim pesan." },
      { status: 500 }
    );
  }
}
