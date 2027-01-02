"use client";

import { useState } from "react";
import { Loader2, LogIn, ShieldCheck, UserPlus, X } from "lucide-react";
import { authClient } from "@/lib/auth/client";

export interface ClientAuthUser {
  id: string;
  email: string;
  name: string;
  role: "admin" | "user";
}

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (user: ClientAuthUser) => void;
  hint?: string;
}

function mapAuthError(raw?: { message?: string; code?: string } | null): string {
  const msg = (raw?.message ?? "").toLowerCase();
  const code = (raw?.code ?? "").toLowerCase();
  if (
    msg.includes("invalid") ||
    msg.includes("password") ||
    code.includes("invalid_email_or_password")
  ) {
    return "Email atau kata sandi salah.";
  }
  if (msg.includes("exist") || msg.includes("already") || code.includes("exists")) {
    return "Email tersebut sudah terdaftar. Silakan masuk.";
  }
  if (msg.includes("short") || msg.includes("8")) {
    return "Kata sandi minimal 8 karakter.";
  }
  return raw?.message || "Autentikasi gagal. Periksa kembali datamu.";
}

export function AuthModal({
  open,
  onClose,
  onAuthenticated,
  hint,
}: AuthModalProps) {
  const [tab, setTab] = useState<"signin" | "signup">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim();
    const cleanPass = password;
    if (!cleanEmail || !cleanPass) {
      setError("Email dan kata sandi wajib diisi.");
      return;
    }
    if (tab === "signup" && cleanPass.length < 8) {
      setError("Kata sandi minimal 8 karakter.");
      return;
    }
    if (tab === "signup" && !name.trim()) {
      setError("Nama pemain wajib diisi.");
      return;
    }

    setBusy(true);
    try {
      const result =
        tab === "signin"
          ? await authClient.signIn.email({
              email: cleanEmail,
              password: cleanPass,
            })
          : await authClient.signUp.email({
              name: name.trim().slice(0, 24),
              email: cleanEmail,
              password: cleanPass,
            });

      if (result.error) {
        setError(mapAuthError(result.error));
        return;
      }

      // Fetch normalized session profile from server endpoint
      const meRes = await fetch("/api/auth/me", { cache: "no-store" });
      if (meRes.ok) {
        const data = (await meRes.json()) as { user: ClientAuthUser };
        onAuthenticated(data.user);
      } else if (result.data?.user) {
        const u = result.data.user;
        onAuthenticated({
          id: u.id,
          email: u.email,
          name: u.name || u.email.split("@")[0] || "Pemain",
          role:
            String((u as { role?: unknown }).role ?? "").toLowerCase() === "admin"
              ? "admin"
              : "user",
        });
      }
      setPassword("");
      setError(null);
      onClose();
    } catch {
      setError("Tidak dapat terhubung ke server autentikasi.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Autentikasi Akun Gun Roulette"
        className="brass-card relative w-full max-w-md rounded-3xl p-6 text-stone-200"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-lg p-1.5 text-stone-400 transition hover:bg-stone-800 hover:text-stone-100"
          aria-label="Tutup login"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/45 bg-amber-500/15 text-amber-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold tracking-wide text-amber-100">
              {tab === "signin" ? "Masuk Akun" : "Daftar Akun"}
            </h2>
            <p className="text-xs text-stone-400">
              {hint || "Autentikasi aman Neon Auth untuk Multiplayer Online."}
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-black/45 p-1">
          <button
            type="button"
            onClick={() => {
              setTab("signin");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === "signin"
                ? "bg-amber-500/20 text-amber-200"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            <LogIn className="h-3.5 w-3.5" />
            Masuk
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("signup");
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              tab === "signup"
                ? "bg-amber-500/20 text-amber-200"
                : "text-stone-400 hover:text-stone-200"
            }`}
          >
            <UserPlus className="h-3.5 w-3.5" />
            Daftar
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3">
          {tab === "signup" && (
            <div>
              <label className="mb-1 block font-mono text-[10.5px] uppercase tracking-[0.16em] text-stone-400">
                Nama Pemain
              </label>
              <input
                type="text"
                maxLength={24}
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nama tampilanmu"
                className="w-full rounded-xl border border-stone-800 bg-black/50 px-3 py-2.5 text-sm text-stone-100 outline-none transition focus:border-amber-400/60"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block font-mono text-[10.5px] uppercase tracking-[0.16em] text-stone-400">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@email.com"
              className="w-full rounded-xl border border-stone-800 bg-black/50 px-3 py-2.5 text-sm text-stone-100 outline-none transition focus:border-amber-400/60"
            />
          </div>

          <div>
            <label className="mb-1 block font-mono text-[10.5px] uppercase tracking-[0.16em] text-stone-400">
              Kata Sandi {tab === "signup" ? "(min. 8 karakter)" : ""}
            </label>
            <input
              type="password"
              required
              autoComplete={tab === "signin" ? "current-password" : "new-password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-xl border border-stone-800 bg-black/50 px-3 py-2.5 text-sm text-stone-100 outline-none transition focus:border-amber-400/60"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/55 px-3 py-2 text-xs text-red-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            data-sfx="custom"
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 px-5 py-3 font-display text-sm font-bold tracking-[0.14em] text-stone-950 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55"
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : tab === "signin" ? (
              <LogIn className="h-4 w-4" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            {tab === "signin" ? "MASUK" : "BUAT AKUN"}
          </button>
        </form>

        <p className="mt-3 text-center text-[11px] text-stone-500">
          Mode Latihan, Lokal, Teamers Lokal & Vs Dealer tetap bisa dimainkan tanpa login.
        </p>
      </div>
    </div>
  );
}
