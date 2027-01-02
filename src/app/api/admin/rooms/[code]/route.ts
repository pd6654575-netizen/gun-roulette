import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth/server";
import { forceDeleteRoom } from "@/lib/roomStore";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const authCheck = await requireAdmin();
  if (authCheck.response) return authCheck.response;

  try {
    const { code } = await context.params;
    const result = await forceDeleteRoom(code);
    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, deleted: code.toUpperCase() });
  } catch (err) {
    console.error("DELETE /api/admin/rooms/[code] failed:", err);
    return NextResponse.json(
      { error: "Gagal menghapus room." },
      { status: 500 }
    );
  }
}
