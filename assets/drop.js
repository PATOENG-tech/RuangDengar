"use strict";
function sharing(i = idx, album = false) {
  let t = tracks[i],
    a = album ? members(i, false) : [i];
  let html =
    "<p>" + esc(album ? t.album : t.title) + " · " + a.length + " lagu</p>";
  if (mode === "server")
    html +=
      "<small>" +
      (a.reduce((sum, n) => sum + tracks[n].bytes, 0) / 1048576).toFixed(2) +
      " MB</small>" +
      opt(
        "send",
        "Buat kode sekali pakai",
        "sendDrop(" + i + "," + album + ")",
      ) +
      opt("wifi", "Cari perangkat lokal", "nearby(" + i + "," + album + ")");
  else
    html +=
      opt("headphones", "Hubungkan server untuk mengirim", "connect()") +
      (navigator.share
        ? opt(
            "send",
            "Bagikan lewat perangkat ini",
            "nativeShare(" + i + "," + album + ")",
          )
        : "");
  if (server) html += opt("download", "Terima dengan kode", "receive()");
  else
    html +=
      "<small>Pengiriman dengan kode tersedia saat membuka versi server.</small>";
  html += "<p>Kirim hanya musik yang boleh kamu bagikan.</p>";
  box("RuangDrop", html);
}
async function nativeShare(i, album) {
  try {
    let files = await Promise.all(
      (album ? members(i, false) : [i]).map(
        async (n) =>
          tracks[n].file ||
          new File(
            [await (await fetch(tracks[n].src)).blob()],
            tracks[n].title + ".flac",
            { type: "audio/flac" },
          ),
      ),
    );
    if (!navigator.canShare?.({ files })) throw Error();
    await navigator.share({ files });
  } catch (e) {
    if (e.name !== "AbortError")
      toast(
        "Browser ini belum bisa membagikan FLAC. Gunakan server RuangDrop.",
      );
  }
}
async function nearby(i, album) {
  box(
    "Perangkat sekitar",
    '<p>Buka halaman penerima LAN dan aktifkan mode Terima. Cocokkan kode perangkat.</p><div id="devices"></div>',
  );
  async function refresh() {
    try {
      let a = await api("/nearby");
      if ($("devices"))
        $("devices").innerHTML =
          a
            .map((d) =>
              opt(
                "wifi",
                d.name + " · " + d.pin,
                "sendDrop(" + i + "," + album + "," + quote(d.device_id) + ")",
              ),
            )
            .join("") || "<p>Menunggu perangkat…</p>";
    } catch (e) {
      toast(e.message);
    }
  }
  refresh();
  poll = setInterval(refresh, 3000);
}
async function sendDrop(i, album, device) {
  try {
    let t = tracks[i],
      d = await api(
        device ? "/nearby/" + device : "/drops",
        album ? { album_id: t.album_id } : { track_id: t.id },
      );
    box(
      "Kiriman aktif",
      (device
        ? "<p>Permintaan sudah dikirim.</p>"
        : '<p>Masukkan kode ini di halaman penerima dalam 10 menit.</p><code id="code">' +
          d.code +
          "</code>" +
          opt("copy", "Salin kode", "copyCode()")) +
        '<p id="status">Menunggu penerima…</p>' +
        opt("x", "Batalkan akses", "revoke(" + quote(d.id) + ")"),
    );
    poll = setInterval(async () => {
      try {
        let r = await api("/drops/" + d.id);
        if ($("status"))
          $("status").textContent =
            {
              waiting: "Menunggu penerima…",
              accepted: "Diterima",
              rejected: "Ditolak",
            }[r.status] +
            (r.status === "rejected"
              ? ""
              : " · " +
                fmt(Math.max(0, r.expires_unix - Date.now() / 1000)) +
                " tersisa");
      } catch {
        clearInterval(poll);
        toast("Kiriman tidak aktif.");
      }
    }, 3000);
  } catch (e) {
    toast(e.message);
  }
}
async function copyCode() {
  try {
    await navigator.clipboard.writeText($("code").textContent);
    toast("Kode disalin");
  } catch {
    toast("Pilih dan salin kode secara manual.");
  }
}
async function revoke(id) {
  try {
    await api("/drops/" + id, null, "DELETE");
    closeBox();
    toast("Akses dicabut");
  } catch (e) {
    toast(e.message);
  }
}
function receive() {
  box(
    "Terima musik",
    '<form id="claim"><input class="field" id="invite" placeholder="Kode kiriman" required><button class="primary">Periksa kode</button></form>',
  );
  $("claim").onsubmit = (e) => {
    e.preventDefault();
    claim($("invite").value.trim());
  };
}
let invitation, access;
async function claim(code, action = "preview") {
  try {
    let d = await api("/receive/" + action, { code });
    invitation = code;
    if (action === "reject") {
      box("Kiriman ditolak", opt("download", "Kiriman lain", "receive()"));
      return;
    }
    if (action === "accept") {
      access = d;
      box(
        "Simpan musik",
        d.tracks
          .map((t, i) => opt("download", t.title, "downloadSong(" + i + ")"))
          .join("") + "<p>Akses berlaku selama satu jam.</p>",
      );
      return;
    }
    box(
      "Terima kiriman?",
      "<p>" +
        d.tracks.length +
        " lagu · " +
        (d.bytes / 1048576).toFixed(2) +
        " MB</p>" +
        d.tracks
          .map((t) => "<p>" + esc(t.title) + " — " + esc(t.artist) + "</p>")
          .join("") +
        opt("check", "Terima", "claim(invitation,'accept')") +
        opt("x", "Tolak", "claim(invitation,'reject')"),
    );
  } catch (e) {
    toast(e.message);
  }
}
async function downloadSong(i) {
  try {
    let t = access.tracks[i],
      r = await fetch("/download/" + access.id + "/" + t.id, {
        headers: { "X-Drop-Key": access.key },
      });
    if (!r.ok) throw Error();
    let a = document.createElement("a");
    a.href = URL.createObjectURL(await r.blob());
    a.download = t.title + ".flac";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  } catch {
    toast("Unduhan gagal. Periksa koneksi dan masa berlaku kiriman.");
  }
}
function guest() {
  document.body.className = "guest";
  $("content").innerHTML =
    '<div class="hero"><h1>RuangDrop</h1><p>Terima musik dari RuangDengar</p><div class="actions"><button class="gold" onclick="receive()">Masukkan kode</button>' +
    (document.querySelector("meta[name=guest]").content === "lan"
      ? '<button class="secondary" onclick="advertise()">Mode Terima</button>'
      : "") +
    "</div></div>";
}
async function advertise() {
  box(
    "Mode Terima",
    '<form id="register"><input id="device" class="field" required maxlength="32" placeholder="Nama perangkat"><button class="primary">Tampilkan perangkat</button></form>',
  );
  $("register").onsubmit = async (e) => {
    e.preventDefault();
    try {
      let d = await api("/visible", { name: $("device").value });
      box(
        "Menunggu kiriman",
        "<p>Cocokkan kode ini di perangkat pengirim. Berlaku dua menit.</p><h2>" +
          d.pin +
          "</h2>",
      );
      poll = setInterval(async () => {
        try {
          let r = await api("/inbox/" + d.device_id, null, "GET", {
            "X-Device-Key": d.device_key,
          });
          if (r.code) {
            clearInterval(poll);
            claim(r.code);
          }
        } catch {
          clearInterval(poll);
          toast("Sesi selesai. Aktifkan kembali mode Terima.");
        }
      }, 2000);
    } catch {
      toast("Cek nama perangkat lalu coba lagi.");
    }
  };
}
