"""Per-user local indexes. The SQLite file stays outside the served directories."""
import json
import os
import sqlite3
from contextlib import closing, contextmanager
from pathlib import Path

@contextmanager
def database():
    base = Path(os.environ.get("LOCALAPPDATA") or Path.home() / ".local" / "share")
    folder = Path(os.getenv("RUANGDENGAR_DATA") or base / "RuangDengar")
    folder.mkdir(mode=0o700, parents=True, exist_ok=True)
    with closing(sqlite3.connect(folder / "music.sqlite3", timeout=15)) as db, db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("CREATE TABLE IF NOT EXISTS tracks(root TEXT, path TEXT, stamp TEXT, data TEXT, PRIMARY KEY(root,path))")
        db.execute("CREATE TABLE IF NOT EXISTS library(root TEXT PRIMARY KEY, data TEXT)")
        yield db

def cached(root):
    with database() as db:
        return {p:(stamp,json.loads(data)) for p,stamp,data in db.execute(
            "SELECT path, stamp, data FROM tracks WHERE root=?", (str(root),))}

def commit(root, changes, deleted):
    if not changes and not deleted:
        return
    with database() as db:
        db.executemany("DELETE FROM tracks WHERE root=? AND path=?", ((str(root),p) for p in deleted))
        db.executemany("INSERT OR REPLACE INTO tracks VALUES(?,?,?,?)",
                       ((str(root),p,stamp,json.dumps(row)) for p,stamp,row in changes))

def library(root, data=None):
    with database() as db:
        if data is not None:
            db.execute("INSERT OR REPLACE INTO library VALUES(?,?)",(str(root),json.dumps(data)))
            return {"ok":True}
        result=db.execute("SELECT data FROM library WHERE root=?", (str(root),)).fetchone()
        return json.loads(result[0]) if result else None
