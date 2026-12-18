#!/usr/bin/env python3
"""
Lấy token Vexere trên VPS rồi gửi lên huephongnhabus.com.

Vexere chặn IP Cloudflare ở trang chủ (HTTP 403), nên trang web không tự lấy token được.
Script này chạy trên VPS (IP Vexere không chặn):
  1. Tải https://vexere.com?v=<số ngẫu nhiên> (tránh bản cache có token cũ), lấy
     "serverAuthorization":{"accessToken":"..."}. Token sắp hết hạn (dưới 60 giây) thì tải lại.
  2. POST token lên <URL>/api/vexere/token với khoá ở /admin/vexere/.
  3. Trang lưu token và lấy chuyến Huế ⇄ Phong Nha 7 ngày tới ngay lúc đó (bỏ bằng --no-run).

Chỉ dùng thư viện chuẩn của Python 3.

Cách chạy:
    VEXERE_PUSH_URL=https://huephongnhabus.com VEXERE_PUSH_KEY=<khoá> python3 vexere_token_push.py
    python3 vexere_token_push.py --url https://huephongnhabus.com --key <khoá> [--no-run]

Cron gợi ý (2 tiếng một lần, phút 5 để tránh giờ chẵn):
    5 */2 * * * VEXERE_PUSH_URL=https://huephongnhabus.com VEXERE_PUSH_KEY=<khoá> /usr/bin/python3 /opt/vexere/vexere_token_push.py >> /var/log/vexere_token_push.log 2>&1

Mã thoát: 0 ổn, 1 không lấy được token, 2 gửi lên lỗi, 3 gửi được nhưng cập nhật chuyến lỗi.
"""

import argparse
import base64
import json
import os
import random
import re
import sys
import time
import urllib.error
import urllib.request

UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/120 Safari/537.36")
VEXERE_HOME = "https://vexere.com"
MIN_LEFT_SEC = 60  # token còn ít hơn chừng này là bản cache cũ, tải lại
TOKEN_RE = re.compile(r'"serverAuthorization":\{"accessToken":"([^"]+)"')


def now():
    return time.strftime("%Y-%m-%d %H:%M:%S")


def scrape_token(home):
    """Tải trang chủ Vexere, lấy JWT ngắn hạn của web."""
    # Trang chủ hay bị cache và trả token cũ, nên thêm tham số ngẫu nhiên.
    url = f"{home}{'&' if '?' in home else '?'}v={random.randint(10**8, 10**9)}"
    req = urllib.request.Request(url, headers={
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "vi-VN,vi;q=0.9,en;q=0.8",
        "Cache-Control": "no-cache",
        "Pragma": "no-cache",
    })
    with urllib.request.urlopen(req, timeout=30) as r:
        html = r.read().decode("utf-8", "ignore")
    m = TOKEN_RE.search(html)
    if not m:
        raise RuntimeError("Không thấy serverAuthorization.accessToken trong trang chủ vexere.com")
    return m.group(1)


def token_exp(tok):
    try:
        p = tok.split(".")[1]
        p += "=" * (-len(p) % 4)
        return int(json.loads(base64.urlsafe_b64decode(p)).get("exp", 0)) or None
    except Exception:
        return None


def push(url, key, token, run, timeout):
    body = json.dumps({"token": token, "run": run}).encode()
    req = urllib.request.Request(
        url.rstrip("/") + "/api/vexere/token", data=body, method="POST",
        headers={"Content-Type": "application/json", "Authorization": "Bearer " + key,
                 "User-Agent": "vexere-token-push/1"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return r.status, r.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode("utf-8", "ignore")


def main():
    ap = argparse.ArgumentParser(description="Lấy token Vexere và gửi lên huephongnhabus.com")
    ap.add_argument("--url", default=os.environ.get("VEXERE_PUSH_URL", "https://huephongnhabus.com"),
                    help="Địa chỉ trang (mặc định lấy từ VEXERE_PUSH_URL)")
    ap.add_argument("--key", default=os.environ.get("VEXERE_PUSH_KEY", ""),
                    help="Khoá gửi token, xem ở /admin/vexere/ (mặc định lấy từ VEXERE_PUSH_KEY)")
    ap.add_argument("--no-run", action="store_true", help="Chỉ gửi token, không cập nhật chuyến ngay")
    ap.add_argument("--home", default=VEXERE_HOME, help=argparse.SUPPRESS)
    ap.add_argument("--retries", type=int, default=3, help="Số lần thử lấy token (mặc định 3)")
    args = ap.parse_args()

    if not args.key:
        print(f"[{now()}] Thiếu khoá: đặt VEXERE_PUSH_KEY hoặc --key (xem ở /admin/vexere/)", file=sys.stderr)
        return 2

    token, last_err = None, None
    for i in range(max(1, args.retries)):
        try:
            tok = scrape_token(args.home)
            exp = token_exp(tok)
            if exp and exp - time.time() < MIN_LEFT_SEC:
                raise RuntimeError(f"token cũ, chỉ còn {int(exp - time.time())} giây (trang chủ trả bản cache)")
            token = tok
            break
        except Exception as e:  # mạng chập chờn, Vexere trả lỗi tạm, token cũ
            last_err = e
            if i + 1 < args.retries:
                time.sleep(5 * (i + 1))
    if not token:
        print(f"[{now()}] Không lấy được token: {last_err}", file=sys.stderr)
        return 1

    exp = token_exp(token)
    ttl = f"{exp - int(time.time())} giây" if exp else "không rõ"
    print(f"[{now()}] Đã lấy token, còn hạn {ttl}. Gửi lên {args.url} ...")

    status, text = push(args.url, args.key, token, not args.no_run, timeout=120)
    try:
        data = json.loads(text)
    except ValueError:
        data = None
    if data is None or "ok" not in data:
        print(f"[{now()}] Gửi lên lỗi HTTP {status}: {text[:300]}", file=sys.stderr)
        return 2
    if status in (400, 401, 405):
        print(f"[{now()}] Trang từ chối token (HTTP {status}): {data.get('error')}", file=sys.stderr)
        return 2

    upd = data.get("update")
    if not upd:
        print(f"[{now()}] Trang đã nhận token (còn {data.get('token_secs_left')} giây).")
        return 0
    msg = f"lưu {upd.get('trips_saved')} chuyến, {upd.get('requests')} lần gọi Vexere"
    if data.get("ok"):
        warn = f". Cảnh báo: {'; '.join(upd['warnings'])}" if upd.get("warnings") else ""
        print(f"[{now()}] Cập nhật xong: {msg}{warn}")
        return 0
    print(f"[{now()}] Trang nhận token nhưng cập nhật chuyến lỗi ({msg}): {'; '.join(upd.get('errors') or [])}",
          file=sys.stderr)
    return 3


if __name__ == "__main__":
    sys.exit(main())
