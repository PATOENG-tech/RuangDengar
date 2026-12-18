import app
from pathlib import Path
from fastapi.testclient import TestClient

app.root = Path(__file__).parent.resolve() / "demo"
owner = TestClient(app.app, headers={"X-Owner-Key":app.owner_key})
local = TestClient(app.lan)
remote = TestClient(app.remote)
owner.post("/scan")
track = owner.get("/tracks").json()[0]["id"]
for guest in (local, remote):
    assert guest.get("/tracks", headers={"X-Owner-Key":app.owner_key}).status_code == 404
    assert guest.get("/nearby").status_code == 404
assert remote.post("/visible", json={"name":"HP"}).status_code == 404
device = local.post("/visible", json={"name":"HP"}).json()
did = device["device_id"]
assert owner.get("/nearby").json() == [{"name":"HP", "device_id":did, "pin":device["pin"]}]
assert owner.post("/nearby/"+did,json={"track_id":track}).is_success
assert local.get("/inbox/"+did,headers={"X-Device-Key":"wrong"}).status_code == 403
offer = local.get("/inbox/"+did,headers={"X-Device-Key":device["device_key"]}).json()
for guest in (local,remote):
    if guest is remote:
        offer = owner.post("/drops",json={"track_id":track}).json()
    access = guest.post("/receive/accept",json={"code":offer["code"]}).json()
    response = guest.get(f"/download/{access['id']}/{track}",headers={"X-Drop-Key":access["key"]})
    assert response.content == owner.get("/stream/"+track).content
device = local.post("/visible", json={"name":"HP2"}).json()
app.devices[device["device_id"]]["until"] = 0
assert owner.get("/nearby").json() == []
print("OK - visibility, expiry, pairing, guest isolation, LAN and remote flows")
