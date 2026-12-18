# RuangDengar 0.9.0 untuk localhost

1. Ekstrak proyek. Gunakan Python 3.12 dan buka **Mulai.bat**. Pemasangan paket pertama memerlukan internet. Terminal harus tetap terbuka.
2. Peluncur membaca MUSIC_DIR dari lingkungan Windows. Jika belum diatur, masukkan lokasi folder FLAC di komputer sendiri atau tekan Enter untuk demo. Untuk memilih folder lain, jalankan **Pilih-Folder.bat**. Aplikasi membaca file musik secara langsung tanpa akun MusicBee.
3. Ketuk logo di tab yang dibuka peluncur. Tab ini mendapat tautan masuk sekali pakai yang berlaku dua menit. Jangan bagikan tautan atau kunci terminal. Jika diminta, masukkan X-Owner-Key pada formulir. Port pemilik dapat berubah jika port 8000 sedang dipakai.
4. Di Koleksi Saya, pilih sampul untuk melihat daftar lagu. Pilih lagu untuk membuka mika dan memasukkan CD. Letakkan cover.jpg atau folder.jpg di folder album untuk sampul eksternal dan popup.png untuk stiker pilihan sendiri.

## Penyimpanan dan pemindaian

Mode server membaca FLAC dan tag audio dari folder lokal. Playlist, riwayat dan lagu disukai milik RuangDengar disimpan per folder di %LOCALAPPDATA%\RuangDengar\music.sqlite3. Data lama dapat diambil dari penyimpanan browser v0.8 saat pertama terhubung pada browser dan port yang sama. Buat salinan folder data saat server berhenti jika ingin mencadangkan koleksi. File audio tetap di lokasi semula.

Selama Beranda atau Koleksi aktif, aplikasi memeriksa perubahan setiap 60 detik dan saat tab dibuka kembali. Ketika file yang sedang diputar dihapus, jeda dahulu untuk memuat koleksi baru. Pemindaian tetap menelusuri direktori. Metadata FLAC dibaca ulang hanya saat berkas atau sampul terkait berubah. Jika seluruh folder kosong, pilih folder berisi FLAC lalu mulai ulang.

## Pratinjau mandiri

Pilih Coba musik demo di situs lokal. Gunakan Mulai.bat untuk membuka versi proyek dari server.

Untuk memakai musik sendiri, klik **Buka musik**, lalu pilih **Pilih folder FLAC**. Pilih folder berisi file yang digunakan MusicBee. Browser mungkin meminta izin membaca folder. File diproses di perangkat dan tidak dikirim ke server. Pemindaian lokal membaca tag dan sampul di awal file hingga 8 MB. Pilih folder lagi setelah memuat ulang halaman. Gunakan server untuk koleksi yang ingin dibagikan melalui RuangDrop.

- Klik judul atau sampul di pemutar bawah untuk melihat layar pemutar lengkap dan kualitas sumber.
- Klik hati untuk menyimpan lagu. Klik menu tiga titik di baris lagu untuk playlist, antrean, artis, album dan kiriman. Ubah urutan di halaman Antrean.
- Pada HP, buka Koleksi lalu Playlist untuk membuat daftar. Pada desktop gunakan tombol tambah di samping PLAYLIST.
- Tekan / untuk pencarian dan spasi untuk memutar atau menjeda bila fokus di luar kontrol. Ulangi berganti antara semua lagu, satu lagu dan mati.
- Profil, volume serta koleksi demo dan folder yang dibuka langsung di browser disimpan di browser itu.

## Versi server di Windows

1. Instal Python 3.12. Ekstrak seluruh folder proyek. Di File Explorer, buka folder berisi app.py lalu ketik powershell di bilah alamat dan tekan Enter.
2. Jalankan perintah berikut satu per satu. Ubah contoh lokasi D sesuai folder musik yang dipantau MusicBee. Lewati baris MUSIC_DIR untuk menguji tiga nada sederhana di folder demo.

~~~powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:MUSIC_DIR = 'D:\Musik\FLAC'
.\.venv\Scripts\python.exe app.py
~~~

3. Biarkan terminal terbuka dan tekan logo di tab baru. Ikuti petunjuk di atas jika diminta kunci.

## Mencoba RuangDrop di satu PC

Gunakan hanya lagu yang boleh kamu bagikan. Buka layanan pemilik di port 8000 dan hubungkan ke server seperti di atas. Untuk satu lagu, pilih menu tiga titik lalu Kirim lagu. Untuk album, klik judul album dan ikon kirim.

- **Kode undangan**. Klik Buat kode sekali pakai. Buka http://127.0.0.1:8002/ di jendela privat dan pilih Masukkan kode. Pratinjau isinya, lalu Terima atau Tolak. Unduh lagu satu per satu. Kode dapat diklaim sekali dalam 10 menit. Akses unduhan berlaku satu jam. Tutup akses dari dialog kiriman pemilik bila perlu.
- **Perangkat sekitar**. Buka http://127.0.0.1:8001/ di jendela privat lalu pilih Mode Terima. Masukkan nama perangkat. Di sisi pemilik, pilih Cari perangkat lokal, cocokkan kode enam karakter dan klik perangkat. Penerima harus mengaktifkan mode ini dan terlihat selama dua menit. Sistem tidak memindai Bluetooth.
- **Koneksi lain**. Semua port memakai localhost secara bawaan. Alamat 127.0.0.1 di HP mengarah ke HP itu sendiri. Untuk penerima di LAN, siapkan IPv4 privat PC melalui RUANGDENGAR_LAN_IP, sertifikat TLS tepercaya yang sesuai melalui RUANGDENGAR_CERT dan kunci privat melalui RUANGDENGAR_KEY sebelum menjalankan app.py. Gunakan HTTPS pada alamat LAN PC port 8001. Belum diuji di jaringan fisik. Jangan buka port langsung ke internet. Layanan 8002 masih membutuhkan perantara HTTPS, pembatasan percobaan dan pengujian jaringan luar. Jangan publikasikan port 8000.

## Struktur dan pengujian

index.html, style.css, app.js dan icons.js adalah frontend. Folder web berisi logo asli. assets berisi ilustrasi, musik demo, ikon terkait lisensi Lucide dan font Plus Jakarta Sans beserta lisensinya. app.py menjalankan FastAPI. Dokumentasi API pemilik ada di http://127.0.0.1:8000/docs saat server aktif.

~~~powershell
.\.venv\Scripts\python.exe test_api.py
.\.venv\Scripts\python.exe test_drop.py
.\.venv\Scripts\python.exe test_storage.py
~~~

Uji browser pengembangan menggunakan Chromium pada lebar 1366 dan 390 piksel serta tiga sesi lokal untuk pengiriman. Belum ada verifikasi pada PC MusicBee pengguna atau HP fisik. Dukungan FLAC, pemilih folder, volume dan bagikan file mengikuti kemampuan browser. Kualitas yang ditampilkan berasal dari file sumber.

## Privasi dan kontribusi

Simpan musik pribadi di luar direktori proyek. Isi assets dapat diakses lewat server. Jangan mengganti berkas demo dengan lagu pribadi. Hindari mengunggah tangkapan layar terminal, tautan masuk dan log. Baca CONTRIBUTING.md sebelum membuat commit.
