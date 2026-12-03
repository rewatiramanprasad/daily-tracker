"""Sending Web Push notifications (VAPID). Swapped for a fake in tests."""

import json
import logging
from collections.abc import Awaitable, Callable
from typing import Annotated

from fastapi import Depends
from fastapi.concurrency import run_in_threadpool

from app.config import Settings, get_settings
from app.models import PushSubscription

log = logging.getLogger(__name__)

# Returns False when the subscription is gone (unsubscribed or expired) and should be deleted.
Sender = Callable[[PushSubscription, dict], Awaitable[bool]]


def get_sender(settings: Annotated[Settings, Depends(get_settings)]) -> Sender:
    from pywebpush import WebPushException, webpush

    async def send(sub: PushSubscription, payload: dict) -> bool:
        def _send() -> bool:
            try:
                webpush(
                    subscription_info={
                        "endpoint": sub.endpoint,
                        "keys": {"p256dh": sub.p256dh, "auth": sub.auth},
                    },
                    data=json.dumps(payload),
                    vapid_private_key=settings.vapid_private_key,
                    vapid_claims={"sub": settings.vapid_subject},
                    ttl=60 * 60,
                )
                return True
            except WebPushException as e:
                status = getattr(e.response, "status_code", None)
                if status in (404, 410):
                    return False
                log.warning("web push failed (%s): %s", status, e)
                return True

        return await run_in_threadpool(_send)

    return send


SenderDep = Annotated[Sender, Depends(get_sender)]
