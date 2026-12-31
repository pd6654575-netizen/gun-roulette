"use client";

import { useState } from "react";
import { MessageSquare, Send } from "lucide-react";
import type { ChatMessage } from "@/lib/types";

interface RoomChatProps {
  messages: ChatMessage[];
  myPlayerId: number;
  onSend: (text: string) => void;
  compact?: boolean;
}

const QUICK_PHRASES = ["Gas!", "Awas!", "Haha", "Mantap", "GG"];

export function RoomChat({
  messages,
  myPlayerId,
  onSend,
  compact = false,
}: RoomChatProps) {
  const [text, setText] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setText("");
  };

  return (
    <div className="rounded-2xl border border-stone-800/90 bg-black/35 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.18em] text-stone-400">
          <MessageSquare className="h-3.5 w-3.5 text-amber-300/80" />
          <span>Obrolan Meja</span>
        </div>
        <div className="flex flex-wrap gap-1">
          {QUICK_PHRASES.map((phrase) => (
            <button
              key={phrase}
              type="button"
              onClick={() => onSend(phrase)}
              className="rounded-full border border-stone-700/80 bg-stone-900/70 px-2 py-0.5 text-[10px] font-medium text-stone-300 transition hover:border-amber-400/50 hover:text-amber-200"
            >
              {phrase}
            </button>
          ))}
        </div>
      </div>

      <div
        className={`space-y-1 overflow-y-auto pr-1 text-xs ${
          compact ? "max-h-24" : "max-h-32"
        }`}
      >
        {messages.length === 0 ? (
          <p className="py-1.5 text-[11px] text-stone-500">
            Belum ada pesan — sapa pemain lain!
          </p>
        ) : (
          messages.slice(-12).map((m) => (
            <div key={m.id} className="leading-snug">
              <span
                className={`font-semibold ${
                  m.playerId === myPlayerId
                    ? "text-amber-300"
                    : "text-sky-300"
                }`}
              >
                {m.sender}:
              </span>{" "}
              <span className="text-stone-200">{m.text}</span>
            </div>
          ))
        )}
      </div>

      <form onSubmit={submit} className="mt-2 flex gap-1.5">
        <input
          type="text"
          maxLength={140}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Tulis pesan singkat..."
          className="min-w-0 flex-1 rounded-xl border border-stone-800 bg-black/55 px-3 py-1.5 text-xs text-stone-100 outline-none transition focus:border-amber-400/60"
        />
        <button
          type="submit"
          disabled={!text.trim()}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/90 text-stone-950 transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Kirim pesan"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </div>
  );
}
