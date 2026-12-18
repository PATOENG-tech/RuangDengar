"""Run in a temporary directory, with distinct server processes and stores."""
import os
import sys
import shutil
import tempfile
import subprocess
from pathlib import Path

def check(stage):
    import app
    from fastapi.testclient import TestClient
    with TestClient(app.app) as c:
        assert c.get('/library').status_code==403
        ticket=app.launch_link('http://127.0.0.1:8000/').split('=')[-1]
        assert c.post('/launch',headers={'X-RD-Launch':ticket}).status_code==200
        assert c.post('/launch',headers={'X-RD-Launch':ticket}).status_code==403
        assert c.get('/library').status_code==403
        c.headers.update({'X-RD-Client':'player'})
        r=c.post('/scan')
        assert r.json()['tracks']==3
        assert int(r.headers['x-rd-read'])==(3 if stage==1 else 0)
        tracks=c.get('/tracks').json()
        ids=[row['id'] for row in tracks]
        profile=dict(likes=ids[:1],recent=ids[:2],lists=[dict(name='Musik sore',ids=ids)])
        if stage==1:
            assert c.put('/library',json=profile).status_code==200
        assert c.get('/library').json()==profile
        if stage==2:
            shutil.copy(app.root/'1.flac',app.root/'4.flac')
            r=c.post('/scan')
            assert r.json()['tracks']==4 and r.headers['x-rd-read']=='1'
            (app.root/'4.flac').unlink()
            assert c.post('/scan').headers['x-rd-read']=='0'
            assert len(c.get('/tracks').json())==3
            import time
            ticket=app.launch_link('x').split('=')[-1]
            app.launch_until=time.monotonic()-1
            assert c.post('/launch',headers={'X-RD-Launch':ticket}).status_code==403
        print('stage',stage,'metadata files read',r.headers['x-rd-read'])

if __name__=='__main__':
    if len(sys.argv)>1:
        check(int(sys.argv[1]))
    else:
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'Music Bee'
            shutil.copytree(Path(__file__).parent/'demo',root)
            env=dict(os.environ,MUSIC_DIR=str(root),RUANGDENGAR_DATA=tmp)
            for stage in ['1','2']:
                subprocess.run([sys.executable,__file__,stage],env=env,check=True)
        print('PASS restart, cache, session, library, changes')
