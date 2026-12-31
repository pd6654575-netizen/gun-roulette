import { NextRequest, NextResponse } from "next/server";
import { OnlineActionBody, performRoomAction } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerId: number;
      token: string;
      action: OnlineActionBody;
    };
    const result = performRoomAction(
      code,
      Number(body.playerId),
      String(body.token ?? ""),
      body.action
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Aksi tidak valid." },
      { status: 400 }
    );
  }
}
