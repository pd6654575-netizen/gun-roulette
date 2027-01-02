import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/server";
import { listAllRoomsForAdmin } from "@/lib/roomStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const authCheck = await requireAdmin();
  if (authCheck.response) return authCheck.response;

  try {
    const rooms = await listAllRoomsForAdmin();
    return NextResponse.json({ rooms, admin: authCheck.user.email });
  } catch (err) {
    console.error("GET /api/admin/rooms failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat daftar room admin." },
      { status: 500 }
    );
  }
}
