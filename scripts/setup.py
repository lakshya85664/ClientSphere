from pathlib import Path
import hmac
import secrets
import os

os.chdir(Path(__file__).resolve().parents[1])
path = Path('.env')
if not path.exists():
    with path.open('x') as f:
        f.write(f"APP_KEY={secrets.token_hex(32)}\nDB_PASSWORD={secrets.token_hex(24)}\n")
values = dict(line.split('=', 1) for line in path.read_text().splitlines() if '=' in line)
if len(values.get('APP_KEY', '')) < 32 or not values.get('DB_PASSWORD'):
    raise SystemExit('Check existing .env. It was left unchanged.')
if not values.get('HOOK_KEY'):
    values['HOOK_KEY']=secrets.token_hex(32)
    values['APP_KEY']=secrets.token_hex(32)
    tmp=Path('.env.rotate')
    tmp.write_text(''.join(f'{k}={v}\n' for k,v in values.items()))
    tmp.replace(path)
if '--quiet' in __import__('sys').argv:
    raise SystemExit(0)
print('Private demo credentials. Do not share or record this output.')
for member in ['atlas/admin','atlas/mira','atlas/arya','atlas/dev','atlas/sam','atlas/zoe','atlas/ria','orbit/admin']:
    print(member, hmac.digest(values['APP_KEY'].encode(), member.encode(), 'sha256').hex()[:20])
