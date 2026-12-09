"""Trusted, prefix-bound R2 signer. The sandboxed app receives no AWS keys."""

import argparse
import datetime
import hashlib
import hmac
import json
import os
import re
import stat
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

MAX_BODY = 2 * 1024 * 1024


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args):
        raise ValueError()


def sign(method, url, body, credential, content_type=None, immutable=False):
    target = urllib.parse.urlsplit(url)
    now = datetime.datetime.now(datetime.UTC)
    date = now.strftime("%Y%m%d")
    stamp = now.strftime("%Y%m%dT%H%M%SZ")
    digest = hashlib.sha256(body).hexdigest()
    headers = {
        "host": target.netloc,
        "x-amz-date": stamp,
        "x-amz-content-sha256": digest,
    }
    if content_type:
        headers["content-type"] = content_type
    if immutable:
        headers["if-none-match"] = "*"
    names = ";".join(sorted(headers))
    canonical = "".join(k + ":" + headers[k].strip() + "\n" for k in sorted(headers))
    request = f"{method}\n{target.path}\n{target.query}\n{canonical}\n{names}\n{digest}"
    scope = date + "/auto/s3/aws4_request"
    text = "\n".join(
        ["AWS4-HMAC-SHA256", stamp, scope, hashlib.sha256(request.encode()).hexdigest()]
    )
    key = ("AWS4" + credential["secret_access_key"]).encode()
    for part in [date, "auto", "s3", "aws4_request"]:
        key = hmac.new(key, part.encode(), hashlib.sha256).digest()
    signature = hmac.new(key, text.encode(), hashlib.sha256).hexdigest()
    headers["authorization"] = (
        "AWS4-HMAC-SHA256 Credential="
        + credential["access_key_id"]
        + "/"
        + scope
        + ", SignedHeaders="
        + names
        + ", Signature="
        + signature
    )
    return headers


class Bridge:
    def __init__(self, p, upstream=None):
        self.p = p
        self.upstream = upstream

    def credential(self, raw):
        if not hmac.compare_digest(
            hashlib.sha256(raw.encode()).hexdigest(), self.p["credential_sha256"]
        ):
            raise PermissionError()
        c = json.loads(raw)
        if (
            set(c)
            != {"account_id", "bucket", "prefix", "access_key_id", "secret_access_key"}
            or not re.fullmatch("[a-f0-9]{32}", c["account_id"])
            or not re.fullmatch("[A-Za-z0-9_-]{16,128}", c["access_key_id"])
            or not 20 <= len(c["secret_access_key"]) <= 128
        ):
            raise PermissionError()
        if c["prefix"] != self.p["prefix"] or not re.fullmatch(
            "[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]", c["bucket"]
        ):
            raise PermissionError()
        return c

    def call(self, mode, data, credential):
        c = self.credential(credential)
        base = (
            self.upstream or "https://" + c["account_id"] + ".r2.cloudflarestorage.com"
        )
        body = b""
        mime = None
        immutable = False
        method = "GET"
        if mode == "check":
            if data != {}:
                raise ValueError()
            url = base + "/" + c["bucket"] + "?list-type=2&max-keys=0"
        else:
            expected = {"key", "body", "contentType"} if mode == "put" else {"key"}
            if not isinstance(data, dict) or set(data) != expected:
                raise ValueError()
            key = data["key"]
            if (
                not isinstance(key, str)
                or not key.startswith(c["prefix"])
                or not re.fullmatch(
                    "[A-Za-z0-9_-]{6,128}[.]json", key[len(c["prefix"]) :]
                )
            ):
                raise PermissionError()
            url = base + "/" + c["bucket"] + "/" + urllib.parse.quote(key, safe="/-_.~")
            if mode == "put":
                if data["contentType"] not in [
                    "application/json",
                    "application/json; charset=utf-8",
                ] or not isinstance(data["body"], str):
                    raise ValueError()
                body = data["body"].encode()
                mime = data["contentType"]
                method = "PUT"
                immutable = True
                if len(body) > MAX_BODY:
                    raise ValueError()
                json.loads(body)
        headers = sign(method, url, body, c, mime, immutable)
        request = urllib.request.Request(
            url, method=method, data=body if method == "PUT" else None, headers=headers
        )
        try:
            with urllib.request.build_opener(
                urllib.request.ProxyHandler({}), NoRedirect()
            ).open(request, timeout=20) as response:
                raw = response.read(MAX_BODY + 1)
                if len(raw) > MAX_BODY:
                    raise ValueError()
                if mode == "get":
                    return {"ok": True, "value": raw.decode()}
                return {
                    "ok": True,
                    "read_only": mode == "check",
                    "credential_mode": "public-placeholder",
                }
        except urllib.error.HTTPError as e:
            if e.code == 404 and mode == "get":
                return {"ok": True, "value": None}
            raise PermissionError() from None


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, p, upstream=None):
        bridge = Bridge(p, upstream)

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_args):
                pass

            def do_POST(self):
                try:
                    if (
                        self.headers.get("Host")
                        != f"127.0.0.1:{self.server.server_port}"
                        or self.headers.get("Origin")
                        or self.headers.get("Cookie")
                        or self.headers.get("Transfer-Encoding")
                    ):
                        raise PermissionError()
                    mode = self.path.removeprefix("/v1/r2/")
                    if self.path != "/v1/r2/" + mode or mode not in [
                        "check",
                        "get",
                        "put",
                    ]:
                        raise PermissionError()
                    n = self.headers.get("Content-Length", "")
                    if not n.isdecimal() or int(n) > MAX_BODY * 2:
                        raise ValueError()
                    keys = self.headers.get_all("Aipit-R2-Credential", [])
                    if len(keys) != 1:
                        raise PermissionError()
                    data = json.loads(self.rfile.read(int(n)))
                    value = bridge.call(mode, data, keys[0])
                    status = 200
                except PermissionError:
                    status = 403
                    value = {
                        "ok": False,
                        "reason": "Storage authorization or scope rejected",
                    }
                except Exception:  # noqa: BLE001 -- never expose credential-bearing provider errors
                    status = 400
                    value = {
                        "ok": False,
                        "reason": "Storage operation failed; details withheld",
                    }
                raw = json.dumps(value).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(raw)))
                self.send_header("Cache-Control", "no-store")
                self.end_headers()
                self.wfile.write(raw)

        super().__init__(("127.0.0.1", p["listen_port"]), Handler)

    def get_request(self):
        s, a = super().get_request()
        s.settimeout(25)
        return s, a

    def handle_error(self, *_args):
        pass


def main():
    ap = argparse.ArgumentParser(allow_abbrev=False)
    ap.add_argument("--profile", type=Path, required=True)
    args = ap.parse_args()
    s = args.profile.lstat()
    if not stat.S_ISREG(s.st_mode) or s.st_uid != os.getuid() or s.st_mode & 0o077:
        raise ValueError()
    p = json.loads(args.profile.read_text())
    if (
        set(p) != {"version", "listen_port", "prefix", "credential_sha256"}
        or p["version"] != 1
        or type(p["listen_port"]) is not int
        or not 1024 <= p["listen_port"] <= 65535
        or not re.fullmatch("[a-f0-9]{64}", p["credential_sha256"])
        or not re.fullmatch(r"(?:[A-Za-z0-9_-]+/)+", p["prefix"])
    ):
        raise ValueError()
    server = Server(p)
    print(
        json.dumps({"ready": True, "host": "127.0.0.1", "port": p["listen_port"]}),
        flush=True,
    )
    server.serve_forever()


if __name__ == "__main__":
    try:
        main()
    except Exception:  # noqa: BLE001 -- never expose credential-bearing provider errors
        print('{"ok":false,"reason":"Trusted R2 relay failed; details withheld"}')
        raise SystemExit(1)
