"""Lay chuyen cua MOI nha xe tren VeXeRe cho huephongnhabus.com: Hue <-> Phong Nha (tuyen chinh) va cac chieu giua
Hoi An, Da Nang, Hue, Phong Nha, Ninh Binh. Ghi huephongnhabus_DD-MM-YYYY.json (15 ngay toi, moi ngay mot file,
moi chieu mot muc trong "chieu").

Dat file nay trong /root/tao_klook, canh vexere.py, tao_json.py, cap_nhat.py. Khong sua file nao cua
job Klook. Chay: cd /root/tao_klook && python3 huephongnha.py
(Mac dinh ghi vao /var/www/klook, thu muc nginx phuc vu, giong cron cua cap_nhat.py. Dat KLOOK_OUT_DIR
neu muon thu muc khac.)
Cron 2 tieng mot lan, dung chung khoa /tmp/klook.lock voi cap_nhat.py de hai job khong goi VeXeRe cung luc:
5 */2 * * * cd /root/tao_klook && KLOOK_OUT_DIR=/var/www/klook flock -w 600 /tmp/klook.lock /usr/bin/python3 huephongnha.py >> /var/log/huephongnha.log 2>&1
Lay nhieu hon mot luot (vd. lan dau, ngoai gio cao diem): python3 huephongnha.py --max 120
Chi lay mot vai chieu: python3 huephongnha.py --dir phongnha-hoian,hoian-phongnha --max 30

Dung chung voi job Klook (cap_nhat.py):
- Token: units/token.json (dung lai den khi con duoi 3 phut; lay moi thi ghi lai cho ca hai job).
- Bi chan: units/cooldown.json. Dang nghi thi luot nay khong goi VeXeRe; bi chan thi ghi cooldown
  de job Klook cung nghi.
- Gian cach goi 10-12 giay (vexere.make_pacer), 401 thi lay token moi mot lan (vexere.route_get).

Khac job Klook: khong loc nha xe (lay moi nha xe).
Lich lay: moi chieu cua moi ngay co han lay lai (CADENCE_H), tinh tu luc lay lan truoc (fetched_at trong file):
- Tuyen chinh Hue <-> Phong Nha: ngay 0-2 6 tieng, ngay 3-6 12 tieng, ngay 7-14 24 tieng (nhu truoc).
- Chieu khac: ngay 0-2 12 tieng, ngay 3-6 24 tieng, ngay 7-14 48 tieng.
Moi luot chi goi toi da MAX_CALLS = 30 lan (khoang 6 phut, duoi 10 phut cho cua flock cua job Klook).
Chieu chua co du lieu lay truoc, roi chieu qua han lau nhat (tinh theo ti le), ngay gan truoc.
Ca ngay khoang 280 lan goi (truoc day 56), chia ra 12 luot.

Ghi vao cung thu muc voi klook_DD-MM-YYYY.json (tao_json.OUT_DIR), ghi tron tung file (.tmp roi doi
ten). Chieu nao cua ngay nao loi hoac chua toi luot thi giu du lieu cu cua chieu do. Xoa file cua nhung ngay da qua.
Ma thoat: 0 on (hoac dang nghi vi bi chan, hoac khong co gi toi han), 1 co loi.
"""
import json
import os
import re
import sys
import time
import urllib.parse
from datetime import datetime, timedelta, timezone

sys.dont_write_bytecode = True
# Thu muc nginx phuc vu (giong cron cua cap_nhat.py). Dat truoc khi import tao_json vi OUT_DIR doc luc import.
os.environ.setdefault("KLOOK_OUT_DIR", "/var/www/klook")
import cap_nhat
import tao_json as t
import vexere

# Ma diem VeXeRe. 24, 42, 57, 15, 580 lay tu tao_json.py cua job Klook (dang chay that); 114261 tu job nay.
CITY = {"hue": 57, "phongnha": 114261, "danang": 15, "hoian": 580, "ninhbinh": 42}
NAME = {"hue": "Huế", "phongnha": "Phong Nha", "danang": "Đà Nẵng", "hoian": "Hội An", "ninhbinh": "Ninh Bình"}
MAIN = ("hue", "phongnha")
# Cac cap diem (ca hai chieu). Bo Da Nang <-> Hoi An (30 km, khach di taxi, Grab). Them cap: them mot dong.
PAIRS = [
    ("hue", "phongnha"),
    ("hue", "danang"), ("hue", "hoian"), ("hue", "ninhbinh"),
    ("phongnha", "danang"), ("phongnha", "hoian"), ("phongnha", "ninhbinh"),
    ("danang", "ninhbinh"), ("hoian", "ninhbinh"),
]
DIRECTIONS = [
    {"dir": f"{a}-{b}", "label": f"{NAME[a]} → {NAME[b]}", "from": CITY[a], "to": CITY[b],
     "main": {a, b} == set(MAIN)}
    for x, y in PAIRS for a, b in ((x, y), (y, x))
]
HUE, PHONG_NHA = CITY["hue"], CITY["phongnha"]
DAYS = 15                   # hom nay + 14 ngay
MAX_PAGES = 5
MAX_CALLS = 30              # toi da so lan goi VeXeRe moi luot (tru khi chay --max)
NEAR_DAYS, MID_DAYS = 3, 7  # ngay 0-2 / 3-6 / 7-14
CADENCE_H = {True: (6, 12, 24), False: (12, 24, 48)}   # main -> (gan, giua, xa), so tieng
SLACK_SEC = 30 * 60         # lay som hon han 30 phut, de luot cron sau khong bi lo
PREFIX = "huephongnhabus_"
DATED_FILE = re.compile(r"^huephongnhabus_(\d{2}-\d{2}-\d{4})\.json$")
VERSION = 1


def log(message):
    print(f"{datetime.now():%Y-%m-%d %H:%M:%S} [huephongnha] {message}", flush=True)


def route_url(from_city, to_city, date_iso, page):
    """Giong vexere.build_route_url nhung KHONG loc nha xe."""
    query = {
        "filter[from]": from_city,
        "filter[to]": to_city,
        "filter[date]": vexere.filter_date(date_iso),
        "filter[available_seat][min]": 0,
        "filter[available_seat][max]": 50,
        "filter[fare][min]": 0,
        "filter[fare][max]": 2000000,
        "page": page,
        "pagesize": vexere.PAGE_SIZE,
    }
    return vexere.ROUTE_API + "?" + urllib.parse.urlencode(query, safe="")


def fetch_day(direction, date_iso, box, pace):
    items, page = [], 1
    while True:
        data = vexere.route_get(route_url(direction["from"], direction["to"], date_iso, page), box, pace)
        items += data.get("data") or []
        if page >= (data.get("total_pages", 1) or 1) or page >= MAX_PAGES:
            return items
        page += 1


def first(*values):
    for v in values:
        if v not in (None, ""):
            return v
    return None


def lowest_fare(group):
    fares = [f for f in (group or {}).get("fare") or [] if isinstance(f, (int, float)) and f > 0]
    return int(min(fares)) if fares else None


def hhmm(value):
    """'2026-12-20T07:30...' hoac '07:30:00' -> '07:30'."""
    if not value:
        return None
    s = str(value)
    if "T" in s:
        s = s.split("T", 1)[1]
    return s[:5] if len(s) >= 5 and s[2] == ":" else None


def as_dict(v):
    return v if isinstance(v, dict) else {}


def reduce_item(item):
    """Mot chuyen VeXeRe -> cac chuyen gon cho trang web (moi lich chay mot dong).
    Chua chac ten truong nha xe va gia, nen lay nhieu cho va giu them vai truong goc."""
    r = as_dict(item.get("route"))
    company = as_dict(first(item.get("company"), r.get("company")))
    groups = as_dict(as_dict(item.get("available_seat_info")).get("seat_group"))
    seat_groups = {}
    for name, g in groups.items():
        g = as_dict(g)
        seat_groups[name] = {"con": int(g.get("total_available_seat") or 0), "gia": lowest_fare(g)}
    open_prices = [g["gia"] for g in seat_groups.values() if g["gia"] and g["con"] > 0]
    any_prices = [g["gia"] for g in seat_groups.values() if g["gia"]]
    schedules = [as_dict(s) for s in r.get("schedules") or []] or [{}]
    out = []
    for si, s in enumerate(schedules):
        fare = as_dict(s.get("fare"))
        seats = s.get("available_seats")
        pickup = str(s.get("pickup_date") or "")
        dep = hhmm(pickup) or (f"{int(s['hour']):02d}:{int(s.get('minute') or 0):02d}" if s.get("hour") not in (None, "") else hhmm(r.get("departure_time")))
        price = first(min(open_prices) if open_prices else None, fare.get("discount"), fare.get("final"),
                      fare.get("price"), fare.get("original"), min(any_prices) if any_prices else None)
        key = str(first(item.get("idIndex"), f"{r.get('id')}|{r.get('departure_date', '')[:10]}|{r.get('departure_time')}"))
        if len(schedules) > 1:
            key += f"#{si}"
        out.append({
            "key": key,
            "nha_xe": first(company.get("name"), company.get("label"), item.get("company_name"), r.get("company_name")),
            "nha_xe_id": first(company.get("id"), item.get("company_id"), r.get("company_id")),
            "tuyen_id": r.get("id"),
            "tuyen": r.get("name"),
            "ngay_di": (pickup[:10] or str(r.get("departure_date") or "")[:10]) or None,
            "gio_di": dep,
            "gio_den": first(hhmm(s.get("arrival_date")), hhmm(s.get("arrival_time")), hhmm(r.get("arrival_time"))),
            "gio_xuat_ben": hhmm(r.get("departure_time")),
            "diem_don": as_dict(r.get("from")).get("name"),
            "diem_tra": as_dict(r.get("to")).get("name"),
            "loai_xe": s.get("vehicle_type"),
            "gia": price,
            "gia_goc": first(fare.get("original"), max(any_prices) if any_prices else None),
            "con_cho": seats if isinstance(seats, int) else None,
            "tong_cho": s.get("total_seats") or None,
            "goi_dat_ve": s.get("config") == "CALLING",
            "hang_ghe": seat_groups,
        })
    return out


def sample_raw(item):
    """Mot chuyen goc rut gon de xem ten truong (bo mang dai)."""
    def trim(v, depth=0):
        if isinstance(v, dict):
            return {k: trim(x, depth + 1) for k, x in list(v.items())[:40]} if depth < 4 else "{...}"
        if isinstance(v, list):
            return [trim(x, depth + 1) for x in v[:3]] if depth < 4 else "[...]"
        if isinstance(v, str) and len(v) > 200:
            return v[:200] + "..."
        return v
    return trim(item)


def day_path(date_iso):
    return t.OUT_DIR / f"{PREFIX}{datetime.fromisoformat(date_iso):%d-%m-%Y}.json"


def load_old(date_iso):
    try:
        data = json.loads(day_path(date_iso).read_text(encoding="utf-8"))
        return {d["dir"]: d for d in data.get("chieu", [])} if data.get("version") == VERSION else {}
    except (OSError, ValueError, KeyError, TypeError):
        return {}


def delete_old(today):
    for path in t.OUT_DIR.glob(PREFIX + "*.json"):
        match = DATED_FILE.match(path.name)
        try:
            if match and datetime.strptime(match[1], "%d-%m-%Y").date() < today:
                path.unlink()
                log(f"Da xoa {path.name}")
        except (ValueError, OSError):
            continue


def cadence_sec(direction, k):
    near, mid, far = CADENCE_H[direction["main"]]
    return (near if k < NEAR_DAYS else mid if k < MID_DAYS else far) * 3600


def due_tasks(dates, olds, now, only=None):
    """(ngay, chieu) can lay o luot nay, viec gap truoc: chua co du lieu, roi qua han lau nhat (ti le), ngay gan."""
    tasks = []
    for k, date_iso in enumerate(dates):
        for direction in DIRECTIONS:
            if only and direction["dir"] not in only:
                continue
            old = olds[date_iso].get(direction["dir"])
            age = now - int(old.get("fetched_at") or 0) if old else None
            need = cadence_sec(direction, k)
            if age is None:
                tasks.append((0, k, -1e9, date_iso, direction))
            elif age >= need - SLACK_SEC:
                tasks.append((1, k if k < NEAR_DAYS else 9, -age / need, date_iso, direction))
    tasks.sort(key=lambda x: (x[0], x[1], x[2], 0 if x[4]["main"] else 1))
    return [(t[3], t[4]) for t in tasks]


def arg_value(name):
    args = sys.argv[1:]
    for i, a in enumerate(args):
        if a == name and i + 1 < len(args):
            return args[i + 1]
        if a.startswith(name + "="):
            return a.split("=", 1)[1]
    return None


def write_day(date_iso, old, fresh, day_errors, sample, first_day):
    """Ghi file mot ngay: chieu moi lay thay chieu cu, chieu khac giu nguyen (theo thu tu DIRECTIONS)."""
    merged = dict(old)
    merged.update(fresh)
    chieu = [merged[d["dir"]] for d in DIRECTIONS if d["dir"] in merged]
    data = {
        "version": VERSION,
        "ngay": date_iso,
        "generated_at": int(time.time()),
        "generated_at_vn": datetime.now(timezone(timedelta(hours=7))).strftime("%Y-%m-%d %H:%M"),
        "errors": day_errors,
        "chieu": chieu,
    }
    if first_day and sample is not None:
        data["mau_goc"] = sample   # mot chuyen goc rut gon, de xem ten truong
    t.write_json(day_path(date_iso), data)
    return sum(len(c.get("trips") or []) for c in chieu)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    started = time.monotonic()
    today = datetime.now(timezone(timedelta(hours=vexere.UTC_OFFSET_HOURS))).date()
    dates = [(today + timedelta(days=k)).isoformat() for k in range(DAYS)]
    t.OUT_DIR.mkdir(parents=True, exist_ok=True)
    cap_nhat.UNITS_DIR.mkdir(parents=True, exist_ok=True)
    delete_old(today)
    only = set((arg_value("--dir") or "").split(",")) - {""} or None
    max_calls = int(arg_value("--max") or MAX_CALLS)
    olds = {d: load_old(d) for d in dates}
    due = due_tasks(dates, olds, int(time.time()), only)
    if not due:
        log("Khong co chieu nao toi han, khong goi VeXeRe")
        return 0

    try:
        until = json.loads(cap_nhat.COOLDOWN_FILE.read_text(encoding="utf-8"))["until"]
        if time.time() < until:
            log(f"Dang nghi vi bi chan den {datetime.fromtimestamp(until):%H:%M}, khong goi VeXeRe")
            return 0
    except (OSError, ValueError, KeyError):
        pass

    try:
        token, fresh_token = cap_nhat.load_token()
    except vexere.TokenStale as e:
        log(f"TOKEN CU: {e}. Bo qua luot nay")
        return 1
    except Exception as e:
        log(f"Khong lay duoc token: {e!r}")
        return 1
    box = {"token": token}
    pace = vexere.make_pacer(vexere.REQUEST_DELAY_SEC)

    # Goi VeXeRe theo thu tu viec gap, dem ca trang 2, 3...; het MAX_CALLS thi dung, luot sau lay tiep
    calls = {"n": 0}
    def counted_pace():
        calls["n"] += 1
        return pace()

    errors, fresh, day_errs, samples, empty, done = [], {}, {}, {}, [], 0
    for date_iso, direction in due:
        if calls["n"] >= max_calls:
            break
        try:
            items = fetch_day(direction, date_iso, box, counted_pace)
        except vexere.Blocked as e:
            log(f"BI CHAN: {e}. Nghi {cap_nhat.COOLDOWN_SEC // 60} phut (ca job Klook cung nghi)")
            t.write_json(cap_nhat.COOLDOWN_FILE, {"until": time.time() + cap_nhat.COOLDOWN_SEC})
            errors.append(f"{date_iso} {direction['dir']}: bi chan")
            break
        except vexere.TokenStale as e:
            log(f"TOKEN CU: {e}. Dung luot nay")
            errors.append(f"{date_iso} {direction['dir']}: token cu")
            break
        except Exception as e:
            log(f"LOI {direction['dir']} {date_iso}, giu du lieu cu: {e!r}")
            msg = f"{direction['dir']}: {e!r}"[:200]
            errors.append(f"{date_iso} {msg}")
            day_errs.setdefault(date_iso, []).append(msg)
            continue
        if date_iso not in samples and items:
            samples[date_iso] = sample_raw(items[0])
        trips = [x for item in items for x in reduce_item(item)]
        if not trips:
            empty.append(f"{direction['dir']} {date_iso}")
        fresh.setdefault(date_iso, {})[direction["dir"]] = {
            "dir": direction["dir"], "label": direction["label"], "from": direction["from"], "to": direction["to"],
            "fetched_at": int(time.time()), "raw_count": len(items), "trips": trips}
        done += 1

    written, trips_total = 0, 0
    for date_iso in dates:
        if date_iso in fresh:
            trips_total += write_day(date_iso, olds[date_iso], fresh[date_iso], day_errs.get(date_iso, []),
                                     samples.get(date_iso), date_iso == dates[0])
            written += 1

    if box["token"] != token or fresh_token:
        t.write_json(cap_nhat.TOKEN_FILE, {"token": box["token"], "at": time.time()})

    log(f"Lay {done}/{len(due)} viec toi han ({calls['n']} lan goi, toi da {max_calls}), ghi {written} file {PREFIX}*.json, "
        f"{trips_total} chuyen trong cac file da ghi, con {len(due) - done} viec cho luot sau, "
        f"{time.monotonic() - started:.0f} giay"
        + (f". Khong co chuyen: {', '.join(empty[:12])}{' ...' if len(empty) > 12 else ''}" if empty else "")
        + (f". Loi: {'; '.join(errors)}" if errors else ""))
    return 1 if errors else 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        log(f"LOI ca lan chay: {e!r}")
        sys.exit(1)
