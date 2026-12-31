import { NextRequest, NextResponse } from "next/server";
import { createRoom, listPublicRooms } from "@/lib/roomStore";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rooms = await listPublicRooms();
    return NextResponse.json({ rooms });
  } catch (err) {
    console.error("GET /api/rooms failed:", err);
    return NextResponse.json({ error: "Gagal memuat daftar room." }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      hostName?: string;
      maxPlayers?: number;
      maxHp?: number;
      isPublic?: boolean;
    };
    const result = await createRoom({
      hostName: body.hostName ?? "Host",
      maxPlayers: Number(body.maxPlayers ?? 4),
      maxHp: Number(body.maxHp ?? 4),
      isPublic: body.isPublic !== false,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    console.error("POST /api/rooms failed:", err);
    return NextResponse.json(
      { error: "Gagal membuat room." },
      { status: 500 }
    );
  }
}
