import { NextRequest, NextResponse } from "next/server";
import { setPlayerCharacter } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerId: number;
      token: string;
      character: string;
    };
    const result = await setPlayerCharacter(
      code,
      Number(body.playerId),
      String(body.token ?? ""),
      body.character
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch (err) {
    console.error("POST /api/rooms/[code]/character failed:", err);
    return NextResponse.json(
      { error: "Gagal mengubah karakter." },
      { status: 500 }
    );
  }
}
