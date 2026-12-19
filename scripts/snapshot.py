from pathlib import Path
from datetime import datetime
import subprocess
folder=Path('backups')
folder.mkdir(exist_ok=True)
file=folder/('clientsphere-'+datetime.now().strftime('%Y%m%d-%H%M%S-%f')+'.dump')
cmd=['docker','compose','exec','-T','postgres']
with file.open('xb') as out:
    subprocess.run(cmd+['pg_dump','-Fc','-U','clientsphere','clientsphere'],stdout=out,check=True)
with file.open('rb') as data:
    subprocess.run(cmd+['pg_restore','-l'],stdin=data,stdout=subprocess.DEVNULL,check=True)
print('Backup archive catalog verified',file)
