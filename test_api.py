import tempfile
import shutil
from pathlib import Path
from fastapi.testclient import TestClient
import app

def run():
    with tempfile.TemporaryDirectory() as tmp, TestClient(app.app) as c:
        app.root = Path(tmp) / "sample"
        shutil.copytree(Path(__file__).parent / "demo", app.root)
        (app.root / "bad.flac").write_bytes(b"invalid")
        assert c.get("/tracks").status_code == 403
        c.headers.update({"X-Owner-Key": app.owner_key})
        for _ in range(2):
            assert c.post("/scan").json() == {"tracks": 3, "skipped": 1}
        rows = c.get("/tracks?q=sENja").json()
        assert [r["track"] for r in rows] == [1, 2]
        assert len(c.get("/albums").json()) == 2
        tid = rows[0]["id"]
        src = (app.root / "1.flac").read_bytes()
        url = "/stream/" + tid
        assert c.get(url).content == src
        part = c.get(url, headers={"Range": "bytes=20-99"})
        assert part.status_code == 206 and part.content == src[20:100]
        assert c.get(url, headers={"Range": "bytes=99999999-"}).status_code == 416
        drop = c.post("/drops", json={"album_id": rows[0]["album_id"]}).json()
        invite = {"code": drop["code"]}
        with TestClient(app.app) as guest:
            assert guest.post("/receive/preview", json=invite).json()["tracks"] == rows
            access = guest.post("/receive/accept", json=invite).json()
            assert guest.post("/receive/accept", json=invite).status_code == 404
            base = "/download/" + access["id"] + "/"
            assert guest.get(base + tid).status_code == 403
            guest.headers.update({"X-Drop-Key": access["key"]})
            for r in rows:
                assert guest.get(base+r["id"]).content == (app.root / f"{r['track']}.flac").read_bytes()
            assert guest.get(base+c.get("/tracks?q=Pagi").json()[0]["id"]).status_code == 403
            c.delete("/drops/" + access["id"])
            assert guest.get(base + tid).status_code == 404
        for action in ["reject", "expire"]:
            drop = c.post("/drops", json={"track_id": tid}).json()
            invite = {"code": drop["code"]}
            if action == "reject":
                assert c.post("/receive/reject", json=invite).status_code == 200
            else:
                app.drops[drop["id"]]["until"] = 0
            assert c.post("/receive/accept", json=invite).status_code == 404
        (app.root / "1.flac").unlink()
        assert c.get(url).status_code == 409
        print("OK - scan, catalog, stream, range, invite, download, permissions, revoke, reject, expiry, missing file")

if __name__ == "__main__":
    run()
