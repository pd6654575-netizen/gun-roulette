import { NextRequest } from "next/server";
import { getRoomState, subscribeRoom } from "@/lib/roomStore";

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

  const initial = getRoomState(code, validId, token);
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

      const sendSnapshot = () => {
        if (closed) return;
        const latest = getRoomState(code, validId, token);
        if ("error" in latest) {
          controller.enqueue(
            encoder.encode(`event: closed\ndata: ${JSON.stringify({ error: latest.error })}\n\n`)
          );
          closed = true;
          cleanup();
          controller.close();
          return;
        }
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(latest)}\n\n`)
        );
      };

      sendSnapshot();
      const unsubscribe = subscribeRoom(code, sendSnapshot);
      const keepAlive = setInterval(() => {
        if (closed) return;
        controller.enqueue(encoder.encode(": ping\n\n"));
      }, 15000);

      cleanup = () => {
        unsubscribe();
        clearInterval(keepAlive);
      };

      req.signal.addEventListener("abort", () => {
        closed = true;
        cleanup();
        try {
          controller.close();
        } catch {
          // Already closed
        }
      });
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
