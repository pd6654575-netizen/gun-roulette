import { NextRequest, NextResponse } from "next/server";
import { createRoom, listPublicRooms } from "@/lib/roomStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const rooms = listPublicRooms();
  return NextResponse.json({ rooms });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      hostName?: string;
      maxPlayers?: number;
      maxHp?: number;
      isPublic?: boolean;
    };
    const result = createRoom({
      hostName: body.hostName ?? "Host",
      maxPlayers: Number(body.maxPlayers ?? 4),
      maxHp: Number(body.maxHp ?? 4),
      isPublic: body.isPublic !== false,
    });
    return NextResponse.json(result, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Gagal membuat room." },
      { status: 400 }
    );
  }
}
