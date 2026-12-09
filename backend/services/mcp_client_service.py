"""
Nornia Enterprise Model Context Protocol (MCP) HTTP/JSON-RPC 2.0 Tool Client.

Allows AI Voice Agents to dynamically discover (`tools/list`) and invoke (`tools/call`)
external MCP servers (CRM, ERP, ticketing, calendar, custom enterprise tools) during live calls.
"""

from __future__ import annotations

import os
import time
from typing import Any, Dict, List, Optional, Tuple

import httpx


_MCP_TOOLS_CACHE: Dict[str, Tuple[List[Dict[str, Any]], float]] = {}
_MCP_CACHE_TTL_SEC = 300.0


def _build_mcp_headers(server_cfg: Dict[str, Any]) -> Dict[str, str]:
    headers = {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "User-Agent": "Nornia-AI-MCP-Client/1.0",
    }
    auth_token = str(server_cfg.get("auth_token") or server_cfg.get("api_key") or "").strip()
    auth_header = str(server_cfg.get("auth_header") or "Authorization").strip()
    if auth_token:
        if auth_header.lower() == "authorization" and not auth_token.lower().startswith(("bearer ", "basic ")):
            headers["Authorization"] = f"Bearer {auth_token}"
        else:
            headers[auth_header] = auth_token
    return headers


async def discover_mcp_tools(mcp_servers: List[Dict[str, Any]], force_refresh: bool = False) -> List[Dict[str, Any]]:
    """
    Discovers tools from configured active MCP HTTP JSON-RPC servers.
    Each returned tool entry includes `_server_url`, `_server_cfg`, `mcp_tool_name` (`mcp_<name>`).
    """
    if not isinstance(mcp_servers, list) or not mcp_servers:
        return []
    now_ts = time.time()
    all_tools: List[Dict[str, Any]] = []
    verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"

    for srv in mcp_servers:
        if not isinstance(srv, dict) or srv.get("enabled", True) is False:
            continue
        url = str(srv.get("url") or "").strip()
        if not url:
            continue

        cached = _MCP_TOOLS_CACHE.get(url)
        if not force_refresh and cached and cached[1] > now_ts:
            all_tools.extend(cached[0])
            continue

        try:
            from backend.services.auth_service import validate_outbound_url
            ok_u, err_u = validate_outbound_url(url, allow_private=True)
            if not ok_u:
                print(f"[MCP Client] SSRF blocked for {url}: {err_u}")
                continue
        except Exception:
            pass

        srv_tools: List[Dict[str, Any]] = []
        try:
            async with httpx.AsyncClient(timeout=4.0, verify=verify_tls) as client:
                resp = await client.post(
                    url,
                    headers=_build_mcp_headers(srv),
                    json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
                )
                if resp.status_code < 400:
                    data = resp.json()
                    raw_tools = ((data.get("result") or {}).get("tools") or []) if isinstance(data, dict) else []
                    for t in raw_tools:
                        if not isinstance(t, dict) or not t.get("name"):
                            continue
                        orig_name = str(t["name"]).strip()
                        srv_tools.append({
                            "name": orig_name,
                            "mcp_tool_name": f"mcp_{orig_name}",
                            "description": str(t.get("description") or orig_name).strip(),
                            "inputSchema": t.get("inputSchema") or {},
                            "_server_name": str(srv.get("name") or url),
                            "_server_url": url,
                            "_server_cfg": srv,
                        })
        except Exception as e:
            print(f"[MCP Client] tools/list failed for {url}: {e}")

        _MCP_TOOLS_CACHE[url] = (srv_tools, now_ts + _MCP_CACHE_TTL_SEC)
        all_tools.extend(srv_tools)

    return all_tools


def build_mcp_prompt_instructions(tools: List[Dict[str, Any]]) -> str:
    if not tools:
        return ""
    lines = [
        "\n--- HARİCİ MCP (MODEL CONTEXT PROTOCOL) ARAÇLARI ---",
        "Aşağıdaki canlı kurumsal MCP araçlarını çağırarak gerçek zamanlı sorgu veya işlem yapabilirsin:",
    ]
    for t in tools[:25]:
        t_name = t.get("mcp_tool_name") or f"mcp_{t.get('name')}"
        desc = t.get("description") or ""
        props = (t.get("inputSchema") or {}).get("properties") or {}
        arg_keys = ", ".join(f'{k}="..."' for k in list(props.keys())[:6])
        lines.append(f"- {t_name}: {desc} | Örnek çağrı: [ACTION: TOOL_CALL name=\"{t_name}\" {arg_keys}]")
    return "\n".join(lines) + "\n"


async def call_mcp_tool(
    mcp_servers: List[Dict[str, Any]],
    tool_name: str,
    arguments: Dict[str, Any],
) -> Tuple[bool, str]:
    """Invokes an MCP tool via JSON-RPC `tools/call` and returns (ok, result_text)."""
    clean_name = str(tool_name or "").strip()
    if clean_name.startswith("mcp_"):
        clean_name = clean_name[4:]
    if not clean_name:
        return (False, "MCP araç adı belirtilmedi.")

    tools = await discover_mcp_tools(mcp_servers)
    matched = next((t for t in tools if t.get("name") == clean_name), None)
    target_cfg = matched.get("_server_cfg") if matched else (mcp_servers[0] if mcp_servers else None)
    if not isinstance(target_cfg, dict) or not target_cfg.get("url"):
        return (False, f"MCP aracı '{clean_name}' için aktif sunucu bulunamadı.")

    url = str(target_cfg["url"]).strip()
    try:
        from backend.services.auth_service import validate_outbound_url
        ok_u, err_u = validate_outbound_url(url, allow_private=True)
        if not ok_u:
            return (False, f"MCP sunucusu güvenlik politikası nedeniyle engellendi: {err_u}")
    except Exception:
        pass

    clean_args = {k: v for k, v in (arguments or {}).items() if k != "name"}
    verify_tls = os.getenv("NORNIA_ALLOW_INSECURE_TLS", "0") != "1"
    try:
        async with httpx.AsyncClient(timeout=6.0, verify=verify_tls) as client:
            resp = await client.post(
                url,
                headers=_build_mcp_headers(target_cfg),
                json={
                    "jsonrpc": "2.0",
                    "id": int(time.time() * 1000) % 1000000,
                    "method": "tools/call",
                    "params": {"name": clean_name, "arguments": clean_args},
                },
            )
            if resp.status_code >= 400:
                return (False, f"MCP HTTP {resp.status_code}: {resp.text[:250]}")
            data = resp.json()
            if isinstance(data, dict) and data.get("error"):
                return (False, f"MCP Hata: {data['error']}")
            result = data.get("result") if isinstance(data, dict) else data
            if isinstance(result, dict) and isinstance(result.get("content"), list):
                parts = [
                    str(c.get("text") or c.get("data") or "")
                    for c in result["content"]
                    if isinstance(c, dict)
                ]
                out = " ".join(p.strip() for p in parts if p.strip())
                return (True, (out or str(result))[:1200])
            return (True, str(result)[:1200])
    except Exception as e:
        return (False, f"MCP bağlantı hatası: {e}")
