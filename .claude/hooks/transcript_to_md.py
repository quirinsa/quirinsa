#!/usr/bin/env python3
"""Stop hook: render the session transcript (JSONL) as readable Markdown.

Reads the hook payload from stdin ({"transcript_path": ...}), or takes the transcript path as
argv[1] for manual runs. Writes galaxy-wars/docs/conversation-log.md, overwriting it each time
(atomic replace), so the file always mirrors the whole session and never duplicates.
Only user/assistant prose is kept: no tool calls, tool output, thinking or system reminders.
"""
import json
import os
import re
import sys
import tempfile

PROJECT_DIR = os.environ.get("CLAUDE_PROJECT_DIR") or os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(PROJECT_DIR, "galaxy-wars", "docs", "conversation-log.md")

REMINDER = re.compile(r"<(system-reminder|ip_reminder)\b[^>]*>.*?</\1>", re.S)


def clean_user(text: str) -> str:
    return REMINDER.sub("", text).strip()


def load_transcript_path() -> str:
    if len(sys.argv) > 1:
        return sys.argv[1]
    raw = sys.stdin.read()
    return json.loads(raw).get("transcript_path", "") if raw.strip() else ""


def render(path: str) -> str:
    turns = []  # list of [role, text]
    ask_ids = set()  # tool_use ids of AskUserQuestion (their answers are the user's words)

    def add(role, text):
        text = text.strip()
        if not text:
            return
        if turns and turns[-1][0] == role:
            turns[-1][1] += "\n\n" + text
        else:
            turns.append([role, text])

    with open(path, encoding="utf-8") as f:
        for line in f:
            try:
                d = json.loads(line)
            except json.JSONDecodeError:
                continue
            if d.get("isSidechain") or d.get("isMeta"):
                continue
            t = d.get("type")

            # messages the user typed while Claude was working
            if t == "attachment":
                a = d.get("attachment") or {}
                if a.get("type") == "queued_command" and (a.get("origin") or {}).get("kind") == "human":
                    add("You", clean_user(str(a.get("prompt", ""))))
                continue

            msg = d.get("message") or {}
            content = msg.get("content")
            if t == "user":
                if isinstance(content, str):
                    add("You", clean_user(content))
                elif isinstance(content, list):
                    for b in content:
                        if not isinstance(b, dict):
                            continue
                        if b.get("type") == "text":
                            add("You", clean_user(b.get("text", "")))
                        elif b.get("type") == "tool_result" and b.get("tool_use_id") in ask_ids:
                            c = b.get("content")
                            txt = c if isinstance(c, str) else " ".join(x.get("text", "") for x in c or [] if isinstance(x, dict))
                            txt = clean_user(txt)
                            txt = re.sub(r"\s*Read the answers carefully.*$", "", txt, flags=re.S)
                            add("You", "*(answering Claude's question)*\n\n" + txt)
            elif t == "assistant" and isinstance(content, list):
                for b in content:
                    if not isinstance(b, dict):
                        continue
                    if b.get("type") == "text":
                        add("Claude", b.get("text", ""))
                    elif b.get("type") == "tool_use" and b.get("name") == "AskUserQuestion":
                        ask_ids.add(b.get("id"))
                        qs = (b.get("input") or {}).get("questions") or []
                        lines = []
                        for q in qs:
                            opts = ", ".join(o.get("label", "") for o in q.get("options", []))
                            lines.append(f"- **{q.get('question', '')}** ({opts})")
                        if lines:
                            add("Claude", "*(asked)*\n" + "\n".join(lines))

    out = ["# Galaxy Wars — conversation log", "", "_Auto-generated from the Claude Code session transcript after every reply. Do not edit by hand._", ""]
    for role, text in turns:
        out += [f"## {role}", "", text, ""]
    return "\n".join(out).rstrip() + "\n"


def main():
    path = load_transcript_path()
    if not path or not os.path.exists(path):
        return
    md = render(path)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(OUT), prefix=".conversation-log.", suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8") as f:
        f.write(md)
    os.replace(tmp, OUT)


if __name__ == "__main__":
    main()
