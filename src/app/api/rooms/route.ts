import { NextRequest, NextResponse } from "next/server";
import { createRoom } from "@/lib/roomStore";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      hostName?: string;
      maxPlayers?: number;
      maxHp?: number;
    };
    const result = createRoom({
      hostName: body.hostName ?? "Host",
      maxPlayers: Number(body.maxPlayers ?? 2),
      maxHp: Number(body.maxHp ?? 4),
    });
    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Gagal membuat room." },
      { status: 400 }
    );
  }
}
