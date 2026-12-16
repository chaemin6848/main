"""The tools offered to Qwen3 in one conversation: web and/or a connected folder."""

from __future__ import annotations

import web
import workspace


class Toolset:
    def __init__(self, web_on: bool = False, ws: workspace.Workspace | None = None):
        self.web_on = web_on
        self.ws = ws

    @property
    def schemas(self) -> list:
        return (web.TOOLS if self.web_on else []) + (workspace.TOOLS if self.ws else [])

    @property
    def names(self) -> tuple:
        return tuple(t["function"]["name"] for t in self.schemas)

    @property
    def max_rounds(self) -> int:
        # looking through files and editing takes more steps than a web search
        return 8 if self.ws else 4

    def guidance(self, today: str) -> str:
        parts = []
        if self.web_on:
            parts.append(web.guidance(today))
        else:
            parts.append(f"Today is {today}.")
        if self.ws:
            parts.append(
                f'The user connected a folder named "{self.ws.name}". Use list_files, search_files and '
                "read_file to look at it; paths are relative to that folder. To change files, use "
                "edit_file (old_text copied exactly from read_file, without line numbers) or write_file. "
                "Your changes are shown to the user as proposals"
                + (" and saved right away." if self.ws.auto_apply else ", who applies them.")
                + " Read a file before editing it. After editing, briefly say what you changed."
            )
        return " ".join(parts)

    def run(self, name: str, args: dict) -> tuple[str, str, dict]:
        """Returns (text for the model, short summary for the screen, extra event data)."""
        if name in ("web_search", "open_url"):
            if not self.web_on:
                return "Web tools are off.", "웹 검색 꺼짐", {}
            text, summary = web.run_tool(name, args)
            return text, summary, {}
        if self.ws and name in {t["function"]["name"] for t in workspace.TOOLS}:
            try:
                return self.ws.run(name, args)
            except workspace.WsError as e:
                return f"Error: {e}", str(e)[:80], {"error": True}
            except (OSError, ValueError, TypeError) as e:
                return f"Error: {e}", "오류", {"error": True}
        return f"Unknown tool: {name}", "알 수 없는 도구", {"error": True}
