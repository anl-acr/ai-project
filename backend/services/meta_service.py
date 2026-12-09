import os
import httpx
from typing import Dict, Any
from backend.services.audit_logger import log_event

async def send_meta_message(recipient_id: str, text: str, channel: str = "instagram") -> Dict[str, Any]:
    """
    Sends an outbound message to Instagram Direct or Facebook Messenger via Meta Graph API.
    """
    try:
        from backend.main import settings_db
        channels_cfg = settings_db.get("channels", {})
        
        token = channels_cfg.get("instagram_token", "").strip() if channel == "instagram" else channels_cfg.get("facebook_token", "").strip()
        if not token:
            token = channels_cfg.get("facebook_token", "").strip() or channels_cfg.get("instagram_token", "").strip()

        if not token:
            print(f"[Meta Service] {channel.capitalize()} Token bulunamadı. Mesaj gönderilemedi.")
            return {"status": "error", "message": f"{channel.capitalize()} Token is not configured."}

        url = "https://graph.facebook.com/v18.0/me/messages"
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json"
        }
        payload = {
            "recipient": {"id": recipient_id},
            "message": {"text": text}
        }

        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            res_data = response.json()

            if response.status_code == 200 and "message_id" in res_data:
                print(f"[Meta Service] {channel.capitalize()} mesajı gönderildi -> Recipient: {recipient_id}")
                await log_event(user_id="System", action="META_SENT", module="Meta", details=f"{channel.capitalize()} mesajı başarıyla yollandı: {recipient_id}")
                return {"status": "success", "response": res_data}
            else:
                err_msg = res_data.get("error", {}).get("message", "Unknown Meta API Error")
                print(f"[Meta Service Error] API Yanıtı ({response.status_code}): {err_msg}")
                await log_event(user_id="System", action="META_ERROR", module="Meta", details=f"Meta API hatası: {err_msg}")
                return {"status": "error", "message": err_msg}

    except Exception as e:
        print(f"[Meta Service Exception]: {e}")
        await log_event(user_id="System", action="META_EXCEPTION", module="Meta", details=f"Meta mesaj gönderme hatası: {e}")
        return {"status": "error", "message": str(e)}


async def send_meta_quick_replies(recipient_id: str, text: str, buttons: list, channel: str = "instagram") -> Dict[str, Any]:
    """
    Sends an Instagram Direct / Facebook Messenger message with Quick Reply buttons (e.g. CSAT survey).
    """
    try:
        from backend.main import settings_db
        channels_cfg = settings_db.get("channels", {})
        token = channels_cfg.get("instagram_token", "").strip() if channel == "instagram" else channels_cfg.get("facebook_token", "").strip()
        if not token:
            token = channels_cfg.get("facebook_token", "").strip() or channels_cfg.get("instagram_token", "").strip()
        if not token:
            return {"status": "error", "message": f"{channel.capitalize()} Token is not configured."}

        url = "https://graph.facebook.com/v18.0/me/messages"
        headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
        quick_replies = [
            {
                "content_type": "text",
                "title": str(b.get("title") or "")[:20],
                "payload": str(b.get("id") or b.get("title") or "")[:64],
            }
            for b in (buttons or [])[:5]
        ]
        payload = {
            "recipient": {"id": recipient_id},
            "message": {"text": text, "quick_replies": quick_replies},
        }
        async with httpx.AsyncClient(timeout=10.0) as client:
            response = await client.post(url, json=payload, headers=headers)
            res_data = response.json()
            if response.status_code == 200 and "message_id" in res_data:
                return {"status": "success", "response": res_data}
            return {"status": "error", "message": res_data.get("error", {}).get("message", "Meta quick reply error")}
    except Exception as e:
        print(f"[Meta Quick Replies Exception]: {e}")
        return {"status": "error", "message": str(e)}
