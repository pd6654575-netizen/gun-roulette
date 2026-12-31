import { NextRequest, NextResponse } from "next/server";
import { togglePlayerReady } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerId: number;
      token: string;
      ready?: boolean;
    };
    const result = togglePlayerReady(
      code,
      Number(body.playerId),
      String(body.token ?? ""),
      body.ready
    );
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "Gagal mengubah status siap." },
      { status: 400 }
    );
  }
}
