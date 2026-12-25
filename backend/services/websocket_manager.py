import asyncio
import json
from typing import Dict, List, Optional
from fastapi import WebSocket


def _norm_ws_tid(tid: Optional[str]) -> str:
    s = str(tid or "tenant-default").strip().lower()
    if s in ("", "default", "tenant-default"):
        return "tenant-default"
    return s


class ConnectionManager:
    def __init__(self):
        # Maps call_id -> list of WebSockets (agents viewing the call)
        self.active_connections: Dict[str, List[WebSocket]] = {}
        # Maps WebSocket -> tenant_id ("tenant-default", "tenant-acme", or "all" for provider-root global monitor)
        self.omnichannel_connections: Dict[WebSocket, str] = {}

    async def connect(self, call_id: str, websocket: WebSocket):
        await websocket.accept()
        if call_id not in self.active_connections:
            self.active_connections[call_id] = []
        self.active_connections[call_id].append(websocket)

    def disconnect(self, call_id: str, websocket: WebSocket):
        if call_id in self.active_connections:
            if websocket in self.active_connections[call_id]:
                self.active_connections[call_id].remove(websocket)
            if not self.active_connections[call_id]:
                del self.active_connections[call_id]

    async def broadcast_transcript(self, call_id: str, speaker: str, text: str, publish_remote: bool = True):
        """Sends new transcript turn to all subscribed agent panels (and peer HA nodes via Redis if enabled)."""
        if call_id in self.active_connections:
            message = {
                "type": "transcript",
                "call_id": call_id,
                "speaker": speaker,
                "text": text,
            }
            for connection in list(self.active_connections[call_id]):
                try:
                    await connection.send_json(message)
                except Exception:
                    pass
        if publish_remote:
            try:
                from backend.services.cluster_bus import CHANNEL_WS_TRANSCRIPT, is_cluster_enabled, publish_event
                if is_cluster_enabled():
                    await publish_event(
                        CHANNEL_WS_TRANSCRIPT,
                        {"call_id": call_id, "speaker": speaker, "text": text},
                    )
            except Exception:
                pass

    async def connect_omnichannel(self, websocket: WebSocket, tenant_id: str = "tenant-default"):
        await websocket.accept()
        self.omnichannel_connections[websocket] = _norm_ws_tid(tenant_id)

    def disconnect_omnichannel(self, websocket: WebSocket):
        self.omnichannel_connections.pop(websocket, None)

    async def broadcast_omnichannel_event(self, event: dict, tenant_id: Optional[str] = None, publish_remote: bool = True):
        """Sends a JSON event ONLY to connected omnichannel clients belonging to the same tenant."""
        ev_tid = _norm_ws_tid(
            tenant_id
            or (event.get("tenant_id") if isinstance(event, dict) else None)
            or ((event.get("session") or {}).get("tenant_id") if isinstance(event, dict) and isinstance(event.get("session"), dict) else None)
        )
        targets = [
            connection
            for connection, sock_tid in list(self.omnichannel_connections.items())
            if sock_tid in ("all", "global") or sock_tid == ev_tid
        ]
        if targets:
            try:
                payload_text = json.dumps(event, ensure_ascii=False, default=str)
            except Exception:
                payload_text = None

            async def _safe_send(conn: WebSocket):
                try:
                    if payload_text is not None:
                        await asyncio.wait_for(conn.send_text(payload_text), timeout=1.5)
                    else:
                        await asyncio.wait_for(conn.send_json(event), timeout=1.5)
                    return None
                except Exception:
                    return conn

            results = await asyncio.gather(*(_safe_send(c) for c in targets), return_exceptions=False)
            for dead in results:
                if dead is not None:
                    self.omnichannel_connections.pop(dead, None)
        if publish_remote:
            try:
                from backend.services.cluster_bus import CHANNEL_WS_OMNICHANNEL, is_cluster_enabled, publish_event
                if is_cluster_enabled():
                    await publish_event(
                        CHANNEL_WS_OMNICHANNEL,
                        {"event": event, "tenant_id": ev_tid},
                    )
            except Exception:
                pass


# Singleton manager
ws_manager = ConnectionManager()
