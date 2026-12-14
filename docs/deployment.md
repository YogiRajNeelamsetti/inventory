# RetailFlow deployment

Deploy the React frontend, Spring Boot backend and PostgreSQL. The backend container includes the Python forecasting service. Java 21 and Maven build the backend. Frontend CI uses Node 22.

| Variable | Purpose |
|---|---|
| DB_URL | JDBC PostgreSQL connection |
| DB_USERNAME, DB_PASSWORD | Private database credentials |
| JWT_SECRET | Private signing secret |
| CORS_ALLOWED_ORIGINS | Exact frontend origins, separated by commas |
| GOOGLE_CLIENT_ID | OAuth client if Google sign-in is enabled |
| PORT or SERVER_PORT | Application listener, default 5000 |
| ENABLE_ML_SERVICE | true for embedded forecasting, false to disable it |
| ML_SERVICE_URL | Defaults to http://127.0.0.1:8000 |
| VITE_API_BASE_URL | Frontend build value, `/api` behind supplied nginx or HTTPS backend URL ending in `/api` |
| VITE_GOOGLE_CLIENT_ID | Frontend OAuth client if Google sign-in is enabled |

For docker-compose.yml, provide COMPOSE_DB_URL, COMPOSE_DB_USERNAME, COMPOSE_DB_PASSWORD, COMPOSE_JWT_SECRET and COMPOSE_CORS_ALLOWED_ORIGINS. Replace example defaults. Supply COMPOSE_GOOGLE_CLIENT_ID if applicable.

Run `mvn verify` in backend. Run `npm ci`, `npm run build` and `npm run test:e2e` in frontend. From the repository root, build with `docker build -t retailflow-backend -f backend/Dockerfile .` and `docker build -t retailflow-frontend frontend`. Run `bash scripts/container-smoke.sh` on a Docker-capable machine.

Production startup runs Flyway and validates the schema. V7 adds reorder_drafts. Unfinished drafts do not affect stock or supplier balances. Confirmation creates a purchase order, and receipt changes stock.

Check `/actuator/health`. Container health checks follow the configured port and ML mode. The nginx upstream uses backend port 5000, so update that upstream if changing this topology's backend port.

The CI smoke script tests migrations, readiness, HTTP purchase behavior, ML enabled/disabled and restart. A successful remote run is required before claiming container verification.

For direct integration checks, set TEST_BASE_URL to a disposable local backend and run `node backend/tests/release-http.cjs`. The test registers an isolated account and checks suggestions, draft replay, confirmation and repeated receipt. TEST_FIXTURE_PATH writes a local fixture for the optional live browser test.

The hosted walkthrough must cover registration, suppliers and products, replenishment suggestions, draft creation, reopening and editing, confirmation, receipt and resulting stock. Recheck billing and duplicate checkout recovery.

The inherited production migration history includes seed/demo records. Review this before a new deployment. Do not rewrite migrations already applied to a database.


Verify hosted authentication and service readiness before declaring the release complete. The CI workflow is prepared but still needs execution on an authorized runner.
