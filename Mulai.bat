@echo off
setlocal
cd /d "%~dp0"
set PYTHONUTF8=1
echo Menyiapkan RuangDengar 0.9.0 ...
if not exist ".venv\Scripts\python.exe" (
  echo Membuat lingkungan Python 3.12, mohon tunggu ...
  py -3.12 -m venv .venv || goto gagal
)
if not exist ".venv\rd05.ready" (
  echo Memasang paket Python ...
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt || goto gagal
  echo siap > ".venv\rd05.ready"
)
if /i "%~1"=="pilih" goto pilih
if defined MUSIC_DIR goto jalan
:pilih
if not defined MUSIC_DIR set "MUSIC_DIR=demo"
echo Tekan Enter untuk memakai folder berikut atau tempel lokasi lain.
echo "%MUSIC_DIR%"
set /p "MUSIC_DIR=Folder FLAC MusicBee: "
:jalan
if defined MUSIC_DIR set "MUSIC_DIR=%MUSIC_DIR:"=%"
if not defined MUSIC_DIR set "MUSIC_DIR=demo"
if not exist "%MUSIC_DIR%\." goto gagal
echo Browser akan terbuka otomatis. Jika tidak, buka alamat setelah RuangDengar 0.9.0 di bawah.
".venv\Scripts\python.exe" app.py
pause
exit /b
:gagal
echo Periksa Python 3.12, koneksi instalasi, dan lokasi folder.
pause
exit /b 1
