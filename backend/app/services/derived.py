import threading

from sqlalchemy.orm import Session

from app import clock
from app.events import bus
from app.services.hot_offers import compute_hot_offers
from app.services.stoplist import stoplist_items

_lock = threading.Lock()
_snapshots: dict[str, object] = {"stoplist": None, "hot": None}


def reset_snapshots() -> None:
    with _lock:
        _snapshots.update(stoplist=None, hot=None)


def refresh_derived(db: Session) -> None:
    now = clock.now()
    stop = stoplist_items(db, now)
    hot = compute_hot_offers(db, now)
    stop_key = tuple(sorted((str(i["dish_id"]), tuple(sorted(str(m["product_id"]) for m in i["missing"])))
                            for i in stop))
    hot_key = tuple((str(o["dish_id"]), round(o["priority"])) for o in hot)
    with _lock:
        stop_changed = _snapshots["stoplist"] != stop_key
        hot_changed = _snapshots["hot"] != hot_key
        _snapshots["stoplist"], _snapshots["hot"] = stop_key, hot_key
    if stop_changed:
        bus.publish("stoplist.updated", {"count": len(stop), "items": stop})
    if hot_changed:
        bus.publish("hot_offers.updated", {"count": len(hot), "items": hot})
