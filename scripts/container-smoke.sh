#!/usr/bin/env bash
set -euo pipefail
cleanup() { docker rm -f rf-web rf-api rf-db >/dev/null 2>&1 || true; docker network rm rf-test >/dev/null 2>&1 || true; }
trap cleanup EXIT
docker network create rf-test
docker run -d --name rf-db --network rf-test -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test -e POSTGRES_DB=retail_test postgres:16
for i in {1..30}; do docker exec rf-db pg_isready -U test && break || sleep 2; done
for ml in false true; do
 docker run -d --name rf-api --network rf-test --network-alias backend -p 5507:5507 -e PORT=5507 -e ENABLE_ML_SERVICE="$ml" -e DB_URL=jdbc:postgresql://rf-db:5432/retail_test -e DB_USERNAME=test -e DB_PASSWORD=test -e JWT_SECRET=ci-only-secret-at-least-thirty-two-characters retailflow-backend
 ready=false
 for i in {1..90}; do
  if [ "$(docker inspect --format '{{.State.Health.Status}}' rf-api)" = healthy ]; then ready=true; break; fi
  sleep 2
 done
 if [ "$ready" != true ]; then docker logs rf-api; exit 1; fi
 curl --fail http://127.0.0.1:5507/actuator/health
 TEST_BASE_URL=http://127.0.0.1:5507 node backend/tests/release-http.cjs
 docker restart rf-api
 for i in {1..90}; do
  if curl --fail --silent http://127.0.0.1:5507/actuator/health; then break; fi
  sleep 2
 done
 curl --fail http://127.0.0.1:5507/actuator/health
 docker rm -f rf-api
done
# Frontend nginx uses the documented default backend port.
docker run -d --name rf-api --network rf-test --network-alias backend -e ENABLE_ML_SERVICE=false -e DB_URL=jdbc:postgresql://rf-db:5432/retail_test -e DB_USERNAME=test -e DB_PASSWORD=test -e JWT_SECRET=ci-only-secret-at-least-thirty-two-characters retailflow-backend
docker run -d --name rf-web --network rf-test -p 5580:80 retailflow-frontend
for i in {1..60}; do
 if [ "$(docker inspect --format '{{.State.Health.Status}}' rf-api)" = healthy ]; then break; fi
 sleep 2
done
curl --fail http://127.0.0.1:5580/reorders
code=$(curl --silent -o /dev/null -w '%{http_code}' http://127.0.0.1:5580/api/reorders)
test "$code" = 401
