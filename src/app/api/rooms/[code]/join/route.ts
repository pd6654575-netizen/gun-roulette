import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";
import { joinRoom } from "@/lib/roomStore";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;

  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      playerName?: string;
      character?: string;
    };
    const result = await joinRoom(
      code,
      body.playerName?.trim() || authCheck.user.name,
      body.character,
      authCheck.user.id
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
