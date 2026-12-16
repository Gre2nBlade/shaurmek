import asyncio

from fastapi import APIRouter, Request
from fastapi.responses import StreamingResponse

from app.config import settings
from app.events import EVENT_TYPES, bus

router = APIRouter(tags=["Real-time"])


@router.get("/events", response_class=StreamingResponse,
            description="Server-Sent Events. Типы событий: " + ", ".join(EVENT_TYPES))
async def events(request: Request):
    queue = bus.subscribe()

    async def stream():
        try:
            yield "retry: 3000\n\n: connected\n\n"
            while True:
                if await request.is_disconnected():
                    break
                try:
                    type_, msg_id, payload = await asyncio.wait_for(
                        queue.get(), timeout=settings.sse_keepalive_seconds)
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"
                    continue
                yield f"id: {msg_id}\nevent: {type_}\ndata: {payload}\n\n"
        finally:
            bus.unsubscribe(queue)

    return StreamingResponse(stream(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
