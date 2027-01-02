import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";
import { sanitizeCharacter } from "@/lib/engine";
import { createRoom, listPublicRooms } from "@/lib/roomStore";
import type { Difficulty, OnlineRoomMode } from "@/lib/types";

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
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;

  try {
    const body = (await req.json()) as {
      hostName?: string;
      maxPlayers?: number;
      maxHp?: number;
      isPublic?: boolean;
      roomMode?: OnlineRoomMode;
      difficulty?: Difficulty;
      character?: string;
    };
    const roomMode: OnlineRoomMode =
      body.roomMode === "teamers" ? "teamers" : "pvp";
    const difficulty: Difficulty =
      body.difficulty === "rookie" ||
      body.difficulty === "sharp" ||
      body.difficulty === "high_roller"
        ? body.difficulty
        : "sharp";
    const result = await createRoom({
      hostName: body.hostName?.trim() || authCheck.user.name,
      maxPlayers: Number(body.maxPlayers ?? 4),
      maxHp: Number(body.maxHp ?? 4),
      isPublic: body.isPublic !== false,
      roomMode,
      difficulty,
      character: sanitizeCharacter(body.character),
      ownerUserId: authCheck.user.id,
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
