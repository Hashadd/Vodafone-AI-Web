"""Vodafone AI prototype server. Run: .venv/bin/python -m server.app"""
from __future__ import annotations

import argparse
import json
import logging
import mimetypes
import re
import secrets
import time
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from . import actions
from .agent_mock import MockAgent
from .session import Session

log = logging.getLogger("ava")
WEB = (Path(__file__).resolve().parent.parent / "web").resolve()
# Licensed fonts are read from this Mac and never copied into the project.
FONT_DIRS = [Path.home() / "Library/Fonts", Path("/Library/Fonts")]
FONTS = {"Vodafone_Rg.ttf", "Vodafone_Md.ttf", "Vodafone_SBd.ttf", "Vodafone_Bd.ttf"}
SESSIONS = {}
MAX_SESSIONS, MAX_BODY, MAX_TEXT = 200, 16384, 2000
AGENT = MockAgent()


class Handler(BaseHTTPRequestHandler):
    server_version = "VodafoneAI"

    def log_message(self, fmt, *args):
        log.debug(fmt, *args)

    # ---- helpers ---------------------------------------------------------
    def local(self):
        """Only answer requests addressed to this machine (blocks DNS rebinding)."""
        host = re.sub(r":\d+$", "", self.headers.get("Host", ""))
        return host in ("localhost", "127.0.0.1", "[::1]")

    def send(self, code, body, ctype="application/json; charset=utf-8", extra=()):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-cache")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'")
        for k, v in extra:
            self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def json(self, code, obj, extra=()):
        self.send(code, json.dumps(obj, ensure_ascii=False).encode(), extra=extra)

    def session(self):
        c = SimpleCookie(self.headers.get("Cookie", "")).get("ava")
        s = SESSIONS.get(c.value) if c else None
        if s:
            s.touched = time.time()
        return s

    # ---- GET -------------------------------------------------------------
    def do_GET(self):
        if not self.local():
            return self.json(403, {"error": "local only"})
        path = self.path.split("?")[0]
        if path.startswith("/fonts/"):
            name = path[7:]
            f = next((d / name for d in FONT_DIRS if name in FONTS and (d / name).is_file()), None)
        else:
            f = (WEB / (path.lstrip("/") or "index.html")).resolve()
            if WEB not in f.parents or not f.is_file():
                f = None
        if not f:
            return self.send(404, b"Not found", "text/plain")
        ctype = {".js": "text/javascript", ".ttf": "font/ttf"}.get(f.suffix) or mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        if ctype.startswith("text/"):
            ctype += "; charset=utf-8"
        self.send(200, f.read_bytes(), ctype)

    do_HEAD = do_GET

    # ---- POST ------------------------------------------------------------
    def do_POST(self):
        if not self.local() or "application/json" not in self.headers.get("Content-Type", ""):
            return self.json(403, {"error": "refused"})
        try:
            n = int(self.headers.get("Content-Length", 0))
            if not 0 <= n <= MAX_BODY:
                return self.json(413, {"error": "too large"})
            body = json.loads(self.rfile.read(n) or b"{}")
            if not isinstance(body, dict):
                raise ValueError
        except ValueError:
            return self.json(400, {"error": "bad request"})

        if self.path == "/api/session":
            if len(SESSIONS) >= MAX_SESSIONS:
                del SESSIONS[min(SESSIONS, key=lambda k: SESSIONS[k].touched)]
            sid = secrets.token_urlsafe(24)
            SESSIONS[sid] = Session()
            return self.json(200, {"agent": AGENT.name, "name": SESSIONS[sid].account.name,
                                   "home": SESSIONS[sid].account.home()},
                             [("Set-Cookie", "ava=%s; HttpOnly; SameSite=Strict; Path=/" % sid)])
        s = self.session()
        if not s:
            return self.json(401, {"error": "no session"})
        if self.path == "/api/chat":
            return self.chat(s, body)
        if not s.lock.acquire(timeout=10):
            return self.json(409, {"error": "busy"})
        try:
            if self.path == "/api/new-chat":
                s.new_chat()
                return self.json(200, {"home": s.account.home()})
            if self.path == "/api/propose":
                args = body.get("args")
                if not isinstance(args, dict):
                    return self.json(400, {"error": "bad request"})
                view = actions.propose(s, body.get("kind"), args)
                s.note("The customer opened a confirmation for %s from a card: %s" % (view["kind"], json.dumps(args)))
                return self.json(200, view)
            if self.path == "/api/confirm":
                return self.json(200, actions.confirm(s, body.get("action_id"), body.get("method")))
            if self.path == "/api/cancel":
                actions.cancel(s, body.get("action_id"))
                return self.json(200, {"ok": True})
        except actions.ActionError as e:
            return self.json(409, {"message": e.text})
        except (TypeError, KeyError, AttributeError):
            return self.json(400, {"error": "bad request"})
        finally:
            s.lock.release()
        self.json(404, {"error": "not found"})

    def chat(self, s, body):
        text = body.get("text")
        if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
            return self.json(400, {"error": "bad request"})
        if not s.lock.acquire(timeout=10):
            return self.json(409, {"error": "busy"})
        turn = None
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            turn = AGENT.run(s, text.strip(), "ar" if re.search(r"[\u0600-\u06FF]", text) else "en")
            for ev in turn:
                self.emit(ev)
            self.emit({"type": "done"})
        except (BrokenPipeError, ConnectionResetError):
            pass     # the customer pressed stop or closed the page
        except Exception:
            log.exception("chat turn failed")
            try:
                self.emit({"type": "error", "code": "server"})
            except OSError:
                pass
        finally:
            if turn:
                turn.close()
            s.lock.release()

    def emit(self, ev):
        self.wfile.write(b"data: " + json.dumps(ev, ensure_ascii=False).encode() + b"\n\n")
        self.wfile.flush()


def choose_agent(mode):
    if mode == "scripted":
        return MockAgent()
    from .agent_claude import ClaudeAgent
    agent = ClaudeAgent()
    if mode == "claude" or agent.signed_in():
        return agent
    return MockAgent()


def main():
    global AGENT
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8040)
    ap.add_argument("--agent", choices=["auto", "claude", "scripted"], default="auto",
                    help="auto uses Claude when a sign-in or key is found, otherwise scripted answers")
    a = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    AGENT = choose_agent(a.agent)
    log.info("Vodafone AI on http://localhost:%d  (answers: %s)", a.port, AGENT.name)
    ThreadingHTTPServer.request_queue_size = 128     # a page asks for dozens of files at once; the default of 5 refuses some
    ThreadingHTTPServer(("127.0.0.1", a.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
