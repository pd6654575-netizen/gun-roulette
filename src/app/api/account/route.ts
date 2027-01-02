import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";
import {
  getMatchHistory,
  getOrCreateAccount,
  updateAccountDisplayName,
} from "@/lib/accountStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;

  try {
    const [account, history] = await Promise.all([
      getOrCreateAccount(authCheck.user.id, authCheck.user.name),
      getMatchHistory(authCheck.user.id, 20),
    ]);
    return NextResponse.json({ account, history, user: authCheck.user });
  } catch (err) {
    console.error("GET /api/account failed:", err);
    return NextResponse.json(
      { error: "Gagal memuat profil akun." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;

  try {
    const body = (await req.json()) as { displayName?: string };
    const raw = (body.displayName ?? "").trim();
    if (raw.length < 2 || raw.length > 24) {
      return NextResponse.json(
        { error: "Nama tampilan harus 2–24 karakter." },
        { status: 400 }
      );
    }
    const account = await updateAccountDisplayName(
      authCheck.user.id,
      raw,
      authCheck.user.name
    );
    return NextResponse.json({ account });
  } catch (err) {
    console.error("PATCH /api/account failed:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui profil akun." },
      { status: 500 }
    );
  }
}
