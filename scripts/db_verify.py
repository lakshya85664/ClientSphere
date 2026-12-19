"""Disposable database tests and archive restore. Uses only ClientSphere Compose."""
from pathlib import Path
import secrets
import subprocess
import sys

base = ['docker','compose','exec','-T','postgres']
name = 'clientsphere_test_'+secrets.token_hex(6)
def command(args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)
command(base+['createdb','-U','clientsphere',name])
try:
    if '--restore' in sys.argv:
        archive = max(Path('backups').glob('*.dump'),key=lambda p:p.stat().st_mtime)
        with archive.open('rb') as f:
            command(base+['pg_restore','--exit-on-error','-U','clientsphere','-d',name],stdin=f)
        command(base+['psql','-v','ON_ERROR_STOP=1','-U','clientsphere','-d',name,'-c',
          "select kind,count(*) from records group by kind order by kind; select count(*) as orphan_links from links l left join records r on r.org=l.org and r.id=l.contact where r.id is null;"])
        print('PASS restore into isolated database')
    else:
        command(['docker','compose','exec','-T','-e','TEST_DB_NAME='+name,'api','npm','test'])
        print('PASS PostgreSQL integration tests')
finally:
    command(base+['dropdb','--if-exists','-U','clientsphere',name])
