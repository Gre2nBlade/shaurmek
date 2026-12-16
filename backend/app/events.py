import asyncio
import itertools
import json
import threading
import uuid
from datetime import datetime
from decimal import Decimal

from pydantic import BaseModel

from app import clock

EVENT_TYPES = ("stock.updated", "batch.expiring", "batch.expired", "stoplist.updated",
               "hot_offers.updated", "order.created", "order.rejected")


def _enc(o):
    if isinstance(o, Decimal):
        return float(o)
    if isinstance(o, datetime):
        return clock.iso(o)
    if isinstance(o, uuid.UUID):
        return str(o)
    if isinstance(o, BaseModel):
        return o.model_dump(mode="json")
    if hasattr(o, "value"):
        return o.value
    raise TypeError(f"not serializable: {type(o)}")


def _put(q: asyncio.Queue, item) -> None:
    try:
        q.put_nowait(item)
    except asyncio.QueueFull:
        pass


class EventBus:
    def __init__(self) -> None:
        self._subs: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()
        self._lock = threading.Lock()
        self._seq = itertools.count(1)

    def subscribe(self) -> asyncio.Queue:
        q: asyncio.Queue = asyncio.Queue(maxsize=1000)
        with self._lock:
            self._subs.add((asyncio.get_running_loop(), q))
        return q

    def unsubscribe(self, q: asyncio.Queue) -> None:
        with self._lock:
            self._subs = {s for s in self._subs if s[1] is not q}

    def publish(self, type_: str, data: dict) -> None:
        with self._lock:
            subs = list(self._subs)
        if not subs:
            return
        msg_id = next(self._seq)
        payload = json.dumps({"id": msg_id, "type": type_, "at": clock.now(), "data": data},
                             default=_enc, ensure_ascii=False)
        for loop, q in subs:
            try:
                loop.call_soon_threadsafe(_put, q, (type_, msg_id, payload))
            except RuntimeError:
                self.unsubscribe(q)


bus = EventBus()
