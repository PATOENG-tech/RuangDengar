"""RuangDengar, prototipe satu proses untuk localhost."""
import storage
import os
import secrets
import time
from hashlib import sha256
from pathlib import Path
from threading import RLock, Thread

import uvicorn
from fastapi import Depends, FastAPI, HTTPException, Header
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi import Cookie
from fastapi.staticfiles import StaticFiles
from fastapi.security import APIKeyHeader
from mutagen import MutagenError
from mutagen.flac import FLAC
from pydantic import BaseModel, Field

from starlette.middleware.trustedhost import TrustedHostMiddleware
app = FastAPI(title="RuangDengar", version="0.9.0")
app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1","localhost","testserver"])
root = Path(os.environ.get("MUSIC_DIR", "demo")).resolve()
owner_key = secrets.token_urlsafe(24)
owner_header = APIKeyHeader(name="X-Owner-Key", scheme_name="Pemilik", auto_error=False)
guest_header = APIKeyHeader(name="X-Drop-Key", scheme_name="Penerima", auto_error=False)
catalog = {}
drops = {}
lock = RLock()
web = Path(__file__).resolve().parent / "web"


@app.get("/", include_in_schema=False)
def home():
    return page()


@app.get("/web/logo.jpeg", include_in_schema=False)
def logo():
    return FileResponse(web / "logo.jpeg")


@app.get("/demo/{number}.flac", include_in_schema=False)
def sample(number: int):
    if number not in (1, 2, 3):
        raise HTTPException(404)
    return FileResponse(web.parent / "demo" / f"{number}.flac", media_type="audio/flac")




def page(role=""):
    tag = '<meta name="rd-server" content="active">'
    if role:
        tag += f'<meta name="guest" content="{role}">'
    return HTMLResponse((web.parent / "index.html").read_text(encoding="utf-8").replace("<head>", "<head>"+tag), headers={"Cache-Control":"no-store"})


def owner(key: str = Depends(owner_header), rd_session: str | None = Cookie(None),
          x_rd_client: str | None = Header(None)):
    if key != owner_key and not (rd_session == session_token and x_rd_client == "player"):
        raise HTTPException(403, "Kunci pemilik diperlukan")


private = [Depends(owner)]
session_token = secrets.token_urlsafe(32)


@app.post("/session", dependencies=private)
def session(response: Response):
    response.set_cookie("rd_session", session_token, httponly=True, samesite="strict")
    return {"ok":True}


launch_code = None
launch_until = 0.0

def launch_link(url):
    global launch_code, launch_until
    launch_code = secrets.token_urlsafe(32)
    launch_until = time.monotonic()+120
    return url + "#launch=" + launch_code

@app.post("/launch")
def redeem(response: Response, x_rd_launch: str = Header()):
    global launch_code
    with lock:
        if not launch_code or time.monotonic()>launch_until or not secrets.compare_digest(launch_code, x_rd_launch):
            raise HTTPException(403, "Tautan kedaluwarsa. Masukkan kunci terminal.")
        launch_code=None
    return session(response)


class Playlist(BaseModel):
    name: str = Field(max_length=200)
    ids: list[str]

class Library(BaseModel):
    likes: list[str]
    recent: list[str]
    lists: list[Playlist]

@app.get("/library", dependencies=private)
def read_library(response: Response):
    response.headers["Cache-Control"]="no-store"
    return storage.library(root)

@app.put("/library", dependencies=private)
def save_library(data: Library):
    return storage.library(root, data.model_dump())


def media(key: str = Depends(owner_header), rd_session: str | None = Cookie(None)):
    if key != owner_key and rd_session != session_token:
        raise HTTPException(403, "Masuk sebagai pemilik")


@app.get("/art/{tid}", dependencies=[Depends(media)])
def art(tid: str):
    if tid in catalog:
        _, path = catalog[tid]
        try:
            if path.resolve(strict=True) == path and identify(path) == tid:
                for picture in FLAC(path).pictures:
                    if picture.mime in {"image/jpeg","image/png","image/webp"}:
                        return Response(picture.data, media_type=picture.mime, headers={"X-Content-Type-Options":"nosniff"})
                external = folder_cover(path)
                if external:
                    mime = {".png":"image/png",".webp":"image/webp"}.get(external.suffix, "image/jpeg")
                    return FileResponse(external, media_type=mime, headers={"X-Content-Type-Options":"nosniff", "Cache-Control":"no-store"})
        except (OSError, MutagenError, RuntimeError):
            pass
    raise HTTPException(404)



def uid(*parts):
    return sha256(repr(parts).encode()).hexdigest()[:24]


def identify(path):
    info = path.stat()
    return uid(str(path), info.st_size, info.st_mtime_ns)


def popup_file(path):
    candidate = path.parent / "popup.png"
    if candidate.is_file() and candidate.resolve() == candidate and candidate.stat().st_size <= 16_000_000:
        return candidate
    return None


@app.get("/popup/{tid}", dependencies=[Depends(media)])
def album_popup(tid: str):
    if tid in catalog:
        _, path = catalog[tid]
        try:
            if path.resolve(strict=True) == path and identify(path) == tid:
                image = popup_file(path)
                if image:
                    return FileResponse(image, media_type="image/png", headers={"X-Content-Type-Options":"nosniff", "Cache-Control":"no-store"})
        except (OSError, RuntimeError):
            pass
    raise HTTPException(404)


def folder_cover(path):
    for base in ("cover", "folder", "front", "Cover", "Folder", "Front"):
        for ext in ("jpg", "jpeg", "png", "webp"):
            candidate = path.parent / f"{base}.{ext}"
            if candidate.is_file() and candidate.resolve() == candidate and candidate.stat().st_size <= 16_000_000:
                return candidate
    return None


@app.get("/collection", dependencies=[Depends(media)])
def collection(response: Response):
    response.headers["Cache-Control"] = "no-store"
    return ordered()


def metadata(path):
    audio = FLAC(path)

    def tag(name, default=""):
        return audio.get(name, [default])[0].strip() or default

    def number(name):
        try:
            return int(tag(name).split("/")[0])
        except ValueError:
            return 0

    artist = tag("artist", "Tanpa artis")
    album = tag("album", path.parent.name)
    group = tag("albumartist", artist)
    return dict(id=identify(path), title=tag("title", path.stem), artist=artist,
                album=album, album_artist=group, album_id=uid(group, album),
                disc=number("discnumber"), track=number("tracknumber"),
                seconds=round(audio.info.length, 3), bits=audio.info.bits_per_sample,
                hz=audio.info.sample_rate, popup=bool(popup_file(path)), cover=any(p.mime in {"image/jpeg","image/png","image/webp"} for p in audio.pictures) or bool(folder_cover(path)), bytes=path.stat().st_size)


scan_lock = RLock()
revision = ""
@app.post("/scan", dependencies=private)
def scan(response: Response):
    global catalog, revision
    if not root.is_dir():
        raise HTTPException(503, "Cek folder MUSIC_DIR")
    with scan_lock:
        cache = storage.cached(root)
        entries, changed, folders = {}, [], {}
        skipped = 0
        fingerprints = []
        for path in root.rglob("*"):
            if path.suffix.lower() != ".flac":
                continue
            try:
                path = path.resolve(strict=True)
                if not path.is_relative_to(root) or not path.is_file():
                    raise ValueError
                parent = path.parent
                if parent not in folders:
                    cover = folder_cover(path)
                    popup = popup_file(path)
                    folders[parent] = uid(identify(cover) if cover else "", identify(popup) if popup else "")
                stamp = identify(path) + "." + str(folders[parent])
                old, row = cache.pop(str(path), (None, None))
                if old != stamp:
                    row = metadata(path)
                    changed.append((str(path),stamp,row))
                entries[row["id"]] = (row, path)
                fingerprints.append(stamp)
            except (OSError, MutagenError, ValueError, RuntimeError, IndexError):
                skipped += 1
        storage.commit(root,changed,cache)
        with lock:
            catalog = entries
            revision = uid(sorted(fingerprints))
        response.headers["X-RD-Revision"] = revision
        response.headers["X-RD-Root"] = uid(str(root))
        response.headers["X-RD-Read"] = str(len(changed))
        return {"tracks":len(entries),"skipped":skipped}


def ordered():
    return sorted((r for r, _ in catalog.values()),
                  key=lambda r: (r["album_artist"], r["album"], r["disc"], r["track"], r["title"]))


@app.get("/tracks", dependencies=private)
def tracks(q: str = "", album_id: str = ""):
    return [r for r in ordered() if (not album_id or album_id == r["album_id"])
            and any(q.casefold() in r[k].casefold() for k in ("title", "artist", "album", "album_artist"))]


@app.get("/albums", dependencies=private)
def albums():
    result = {}
    for r in ordered():
        a = result.setdefault(r["album_id"], dict(id=r["album_id"], title=r["album"],
                                                  artist=r["album_artist"], count=0, bytes=0))
        a["count"] += 1
        a["bytes"] += r["bytes"]
    return list(result.values())


def serve(tid, download=False):
    if tid not in catalog:
        raise HTTPException(404, "Lagu tidak ditemukan")
    _, path = catalog[tid]
    try:
        if path.resolve(strict=True) != path or identify(path) != tid:
            raise ValueError
    except (ValueError, RuntimeError, OSError):
        raise HTTPException(409, "File berubah, pindai ulang")
    return FileResponse(path, media_type="audio/flac", filename=path.name if download else None,
                        headers={"Cache-Control": "private, no-store"})


@app.get("/stream/{tid}", dependencies=[Depends(media)], response_class=FileResponse)
def stream(tid: str):
    return serve(tid)


class Selection(BaseModel):
    track_id: str | None = None
    album_id: str | None = None


class Invite(BaseModel):
    code: str


def active(did):
    d = drops.get(did)
    if not d or d["until"] <= time.time():
        drops.pop(did, None)
        raise HTTPException(404, "Kiriman tidak aktif")
    return d


def preview(d):
    return dict(status=d["status"], expires_unix=d["until"], tracks=d["rows"],
                bytes=sum(r["bytes"] for r in d["rows"]))


@app.post("/drops", dependencies=private)
def create(selection: Selection):
    if bool(selection.track_id) == bool(selection.album_id):
        raise HTTPException(422, "Pilih satu track_id atau album_id")
    with lock:
        for did in list(drops):
            if drops[did]["until"] <= time.time():
                del drops[did]
        rows = [r for r in ordered() if r["id"] == selection.track_id
                or r["album_id"] == selection.album_id]
        if not rows:
            raise HTTPException(404, "Pilihan tidak ditemukan")
        did, code = secrets.token_urlsafe(12), secrets.token_hex(16)
        drops[did] = dict(rows=rows, status="waiting", code=code, until=int(time.time()) + 600)
        return dict(id=did, code=code, **preview(drops[did]))


@app.get("/drops/{did}", dependencies=private)
def status(did: str):
    with lock:
        return preview(active(did))


@app.delete("/drops/{did}", dependencies=private)
def revoke(did: str):
    with lock:
        active(did)
        del drops[did]
        return {"status": "revoked"}


@app.post("/receive/{action}")
def receive(action: str, invite: Invite):
    with lock:
        for did, d in drops.items():
            if d["code"] == invite.code and d["status"] == "waiting":
                active(did)
                if action == "preview":
                    return preview(d)
                if action == "reject":
                    d.update(status="rejected", code=None)
                    return {"status": "rejected"}
                if action == "accept":
                    d.update(status="accepted", code=None, key=secrets.token_urlsafe(24),
                             until=int(time.time()) + 3600)
                    return dict(id=did, key=d["key"], **preview(d))
        raise HTTPException(404, "Kode atau aksi tidak berlaku")


@app.get("/download/{did}/{tid}", response_class=FileResponse)
def download(did: str, tid: str, key: str = Depends(guest_header)):
    with lock:
        d = active(did)
        if not key or key != d.get("key") or not any(r["id"] == tid for r in d["rows"]):
            raise HTTPException(403, "Akses ditolak")
        return serve(tid, True)


# Separate listeners share the same in-memory state in one process.
lan = FastAPI(title="RuangDengar LAN", docs_url=None, redoc_url=None, openapi_url=None)
remote = FastAPI(title="RuangDengar Internet", docs_url=None, redoc_url=None, openapi_url=None)
devices = {}


class Device(BaseModel):
    name: str = Field(min_length=1, max_length=32, pattern=r"^[\p{L}\p{N} ._-]+$")


def purge_devices():
    for k in list(devices):
        if devices[k]["until"] <= time.time():
            del devices[k]


@lan.post("/visible")
def visible(device: Device):
    with lock:
        purge_devices()
        if len(devices) >= 64:
            raise HTTPException(429, "Daftar penuh")
        did = secrets.token_hex(8)
        key = secrets.token_urlsafe(24)
        pin = secrets.token_hex(3).upper()
        devices[did] = dict(name=device.name, key=key, pin=pin, until=int(time.time()) + 120,
                            offer=None)
        return dict(device_id=did, device_key=key, pin=pin, expires_unix=devices[did]["until"])


@app.get("/nearby", dependencies=private)
def nearby():
    with lock:
        purge_devices()
        return [dict(device_id=k, name=v["name"], pin=v["pin"])
                for k, v in devices.items() if not v["offer"]]


@app.post("/nearby/{device_id}", dependencies=private)
def send_local(device_id: str, selection: Selection):
    with lock:
        purge_devices()
        target = devices.get(device_id)
        if not target or target["offer"]:
            raise HTTPException(404, "Perangkat tidak tersedia")
        offer = create(selection)
        target.update(offer=offer, until=offer["expires_unix"])
        return {"id": offer["id"], "status": "waiting"}


@lan.get("/inbox/{device_id}")
def inbox(device_id: str, x_device_key: str = Header()):
    with lock:
        purge_devices()
        target = devices.get(device_id)
        if not target or target["key"] != x_device_key:
            raise HTTPException(403, "Perangkat tidak tersedia")
        offer = target["offer"]
        if not offer:
            return {"status": "waiting"}
        if active(offer["id"])["status"] != "waiting":
            raise HTTPException(410, "Kiriman selesai")
        return offer


for service in (lan, remote):
    service.post("/receive/{action}")(receive)
    service.get("/download/{did}/{tid}", response_class=FileResponse)(download)


def register_ui(service, role):
    if role:
        service.get("/", include_in_schema=False)(lambda: page(role))
        service.get("/web/logo.jpeg", include_in_schema=False)(logo)
    service.mount("/assets", StaticFiles(directory=web.parent / "assets"), name="assets")
    for name in ("app.js","icons.js","style.css"):
        def handler(filename):
            def asset():
                return FileResponse(web.parent / filename, media_type="text/css" if filename.endswith(".css") else "text/javascript", headers={"Cache-Control":"no-store"})
            return asset
        service.get("/"+name, include_in_schema=False)(handler(name))


register_ui(app, "")
register_ui(lan, "lan")
register_ui(remote, "remote")


def start_guest_servers():
    # Default listeners are loopback only. LAN requires an explicit private IP and TLS.
    host = os.getenv("RUANGDENGAR_LAN_IP", "127.0.0.1")
    tls = {}
    if host != "127.0.0.1":
        from ipaddress import IPv4Address, IPv4Network
        if not any(IPv4Address(host) in IPv4Network(net)
                   for net in ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")):
            raise ValueError("Gunakan IPv4 privat PC")
        tls = dict(ssl_certfile=os.environ["RUANGDENGAR_CERT"], ssl_keyfile=os.environ["RUANGDENGAR_KEY"])
    for service, addr, port, options in ((lan, host, 8001, tls), (remote, "127.0.0.1", 8002, {})):
        Thread(target=uvicorn.run, args=(service,), daemon=True,
               kwargs=dict(host=addr, port=port, proxy_headers=False, **options)).start()



def run_local():
    import socket
    import webbrowser
    required = ["index.html", "app.js", "icons.js", "style.css", "assets/intro.html",
                "assets/riak.js", "assets/lobi.js", "assets/lobi.css", "assets/mark.svg",
                "assets/press.js", "assets/spectrum.js", "assets/tray.svg", "assets/lid.svg",
                "assets/covers.webp", "assets/font.woff2", "assets/deck.js", "assets/drop.js", "assets/collection.js"]
    for name in required:
        if not (web.parent / name).is_file():
            raise SystemExit(f"File {name} tidak ada. Ekstrak seluruh ZIP ke folder baru.")
    with socket.socket() as sock:
        if os.name != "nt":
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        for port in (8000, 8090, 8091, 0):
            try:
                sock.bind(("127.0.0.1", port))
                break
            except OSError:
                if not port:
                    raise
                print(f"Port {port} tidak tersedia. Mencoba port lain.")
        port = sock.getsockname()[1]
        url = f"http://127.0.0.1:{port}/"
        start_guest_servers()
        print("Folder:", root)
        print("X-Owner-Key:", owner_key)
        print("RuangDengar 0.9.0", url, flush=True)
        server = uvicorn.Server(uvicorn.Config(app, host="127.0.0.1", port=port))
        def open_intro():
            for _ in range(200):
                if server.started:
                    webbrowser.open(launch_link(url))
                    return
                time.sleep(0.05)
        Thread(target=open_intro, daemon=True).start()
        server.run(sockets=[sock])

if __name__ == "__main__":
    run_local()
