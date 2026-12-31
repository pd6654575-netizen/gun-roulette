import { NextRequest, NextResponse } from "next/server";
import { joinRoom } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as { playerName?: string };
    const result = joinRoom(code, body.playerName ?? "Pemain");
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Gagal bergabung ke room." },
      { status: 400 }
    );
  }
}
