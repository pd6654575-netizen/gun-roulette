import { NextRequest } from "next/server";
import { getRoomMeta, getRoomState, subscribeRoom } from "@/lib/roomStore";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const playerIdParam = req.nextUrl.searchParams.get("playerId");
  const token = req.nextUrl.searchParams.get("token");
  const playerId = playerIdParam !== null ? Number(playerIdParam) : null;
  const validId = Number.isFinite(playerId) ? playerId : null;

  const initial = await getRoomState(code, validId, token);
  if ("error" in initial) {
    return new Response(JSON.stringify({ error: initial.error }), {
      status: initial.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      let syncing = false;
      let lastVersion = -1;
      const startedAt = Date.now();

      const closeStream = () => {
        if (closed) return;
        closed = true;
        cleanup();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      };

      const pushFullSnapshot = async () => {
        if (closed || syncing) return;
        syncing = true;
        try {
          const meta = await getRoomMeta(code);
          if (!meta.exists) {
            controller.enqueue(
              encoder.encode(
                `event: closed\ndata: ${JSON.stringify({ error: "Room telah ditutup." })}\n\n`
              )
            );
            closeStream();
            return;
          }
          const latest = await getRoomState(code, validId, token);
          if ("error" in latest) {
            controller.enqueue(
              encoder.encode(
                `event: closed\ndata: ${JSON.stringify({ error: latest.error })}\n\n`
              )
            );
            closeStream();
            return;
          }
          lastVersion = meta.version;
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(latest)}\n\n`));
        } catch {
          // Retry on next tick
        } finally {
          syncing = false;
        }
      };

      // Initial snapshot
      void (async () => {
        try {
          const meta = await getRoomMeta(code);
          lastVersion = meta.version;
        } catch {
          lastVersion = -1;
        }
        if (!closed) {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(initial)}\n\n`));
        }
      })();

      // Instant push for same-instance updates
      const unsubscribe = subscribeRoom(code, () => {
        void pushFullSnapshot();
      });

      // Lightweight cross-instance DB version check (also flushes timed pending transitions)
      const dbTick = setInterval(() => {
        if (closed) return;
        if (Date.now() - startedAt > 50_000) {
          // Graceful close so Vercel serverless never hard-kills mid-write; EventSource reconnects
          closeStream();
          return;
        }
        if (syncing) return;
        void (async () => {
          try {
            const meta = await getRoomMeta(code);
            if (!meta.exists) {
              controller.enqueue(
                encoder.encode(
                  `event: closed\ndata: ${JSON.stringify({ error: "Room telah ditutup." })}\n\n`
                )
              );
              closeStream();
              return;
            }
            const pendingDue =
              meta.pendingAt !== null && Date.now() >= meta.pendingAt;
            if (meta.version !== lastVersion || pendingDue) {
              await pushFullSnapshot();
            }
          } catch {
            // Silent retry next tick
          }
        })();
      }, 850);

      const keepAlive = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          closeStream();
        }
      }, 15_000);

      cleanup = () => {
        unsubscribe();
        clearInterval(dbTick);
        clearInterval(keepAlive);
      };

      req.signal.addEventListener("abort", closeStream);
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
