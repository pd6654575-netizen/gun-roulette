import { createNeonAuth } from "@neon/auth/next/server";
import { NextResponse } from "next/server";

export const auth = createNeonAuth({
  baseUrl: process.env.NEON_AUTH_BASE_URL!,
  cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
  image?: string | null;
}

export function normalizeRole(raw: unknown): "admin" | "user" {
  return String(raw ?? "").toLowerCase() === "admin" ? "admin" : "user";
}

export async function getAuthenticatedUser(): Promise<AuthenticatedUser | null> {
  try {
    const { data: session } = await auth.getSession();
    const user = session?.user;
    if (!user?.id) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name?.trim() || user.email.split("@")[0] || "Pemain",
      role: normalizeRole((user as { role?: unknown }).role),
      image: (user as { image?: string | null }).image ?? null,
    };
  } catch {
    return null;
  }
}

export async function requireAuth(): Promise<
  | { user: AuthenticatedUser; response?: undefined }
  | { user?: undefined; response: NextResponse }
> {
  const user = await getAuthenticatedUser();
  if (!user) {
    return {
      response: NextResponse.json(
        { error: "Silakan masuk terlebih dahulu (401 Unauthorized)." },
        { status: 401 }
      ),
    };
  }
  return { user };
}

export async function requireAdmin(): Promise<
  | { user: AuthenticatedUser; response?: undefined }
  | { user?: undefined; response: NextResponse }
> {
  const check = await requireAuth();
  if (check.response) return check;
  if (check.user.role !== "admin") {
    return {
      response: NextResponse.json(
        { error: "Akses ditolak — khusus admin (403 Forbidden)." },
        { status: 403 }
      ),
    };
  }
  return check;
}
