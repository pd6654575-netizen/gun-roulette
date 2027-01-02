import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const authCheck = await requireAuth();
  if (authCheck.response) return authCheck.response;
  return NextResponse.json({ user: authCheck.user });
}
