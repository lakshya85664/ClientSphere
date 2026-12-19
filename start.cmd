@echo off
setlocal
cd /d "%~dp0"
python scripts\setup.py --quiet || exit /b 1
docker compose config --quiet || exit /b 1
docker compose build api intelligence || exit /b 1
docker compose up -d --wait postgres redis || exit /b 1
python scripts\snapshot.py || exit /b 1
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U clientsphere -d clientsphere < db\002.sql || exit /b 1
docker compose exec -T postgres psql -v ON_ERROR_STOP=1 -U clientsphere -d clientsphere < db\003.sql || exit /b 1
docker compose up -d --no-build --wait --wait-timeout 180 || exit /b 1
python scripts\verify.py || exit /b 1
echo Open http://127.0.0.1:3500
echo Run python scripts\setup.py privately to see the new passwords.
