# ServeRest API Automation Framework

Production-style API test automation for [ServeRest](https://serverest.dev) (a REST API that simulates a virtual store), built with **Playwright Test + TypeScript**.

| | |
|---|---|
| Application under test | ServeRest 3.x: users, login (JWT), products, carts |
| Stack | Playwright Test, TypeScript, AJV (JSON schema), Faker |
| Automated test cases | SR-API-001 … SR-API-005 (61 verified steps in total) |
| Manual test cases | SR-API-006 … SR-API-010 (kept in the test case workbook, not in code) |
| Reports | HTML, JUnit XML, JSON; full API log attached to every test |

---

## 1. Quick start

All tests run against the **live server: https://serverest.dev**. Only Node.js and outbound HTTPS access to serverest.dev are required.

```bash
npm install
npx playwright test                   # all automated test cases
npx playwright test -g "SR-API-001"   # one test case
npm run report                        # open the HTML report
```

Filter by tag: `npm run test:smoke`, `npm run test:regression`, `npm run test:security`
Debug every request in the console: `API_DEBUG=true npx playwright test` (PowerShell: `$env:API_DEBUG="true"; npx playwright test`)

Copy `.env.example` to `.env` to change the response-time SLA, worker count or rate-limit retries.

**Live-server safeguards (built in):**
- Tests run one at a time (`WORKERS=1`): the live server blocks traffic that looks like a load test.
- If the server answers **HTTP 429**, the request waits for the `Retry-After` time and retries (up to 3 times) instead of failing.
- All test data has unique names/emails per run and is deleted after each test, so the shared server stays clean and other users' data never clashes with yours.

---

## 2. Folder structure

```
serverest-api-automation/
├── .github/workflows/api-tests.yml   CI: runs the suite against serverest.dev, publishes reports
├── config/
│   └── environments.ts               Live server settings: base URL, SLA, workers, 429 retries
├── src/
│   ├── core/                         Framework engine (no business knowledge)
│   │   ├── BaseApiClient.ts          The only place HTTP happens: auth header, timing, JSON parse, logging
│   │   ├── ApiResponse.ts            Typed response { status, body, headers, durationMs }
│   │   └── ApiLogger.ts              Per-test request/response log (secrets masked), attached to report
│   ├── api/                          One client per resource, one method per endpoint
│   │   ├── AuthApi.ts  UsersApi.ts  ProductsApi.ts  CartsApi.ts
│   │   ├── models.ts                 Request/response TypeScript types (match the OpenAPI spec)
│   │   └── index.ts                  ServeRestApi facade: api.users / api.products / ...
│   ├── services/                     Reusable business workflows built on the clients
│   │   ├── AccountService.ts         createAdmin/createCustomer, setRole, changePassword, relogin
│   │   ├── InventoryService.ts       createProduct, getStock/expectStock, safe updateProduct
│   │   └── CheckoutService.ts        createCart, expectCart (lines + totals), complete/cancel
│   ├── builders/                     Fluent test-data builders (Faker, unique per run)
│   ├── assertions/
│   │   ├── ApiAssert.ts              verify(res).hasStatus().hasMessage().matchesSchema().respondsWithinSla()
│   │   └── schemaValidator.ts        Cached AJV validator
│   ├── schemas/                      JSON-schema response contracts
│   ├── constants/                    endpoints, HTTP codes, API messages (PT + English), tags
│   ├── data/                         Data-driven tables (invalid payloads)
│   ├── utils/
│   │   ├── ResourceTracker.ts        Auto-cleanup of everything a test creates, in dependency order
│   │   ├── jwt.ts                    Decode / tamper / forge tokens for security tests
│   │   └── random.ts                 Unique emails, names, IDs
│   └── fixtures/index.ts             Dependency injection: api, services, admin, customer, tracker
└── tests/                            One folder per feature, one file per test case ID
    ├── checkout/SR-API-001.purchase-lifecycle.spec.ts
    ├── inventory/SR-API-002.stock-contention.spec.ts
    ├── security/SR-API-003.rbac-session-integrity.spec.ts
    ├── carts/SR-API-004.referential-integrity.spec.ts
    └── users/SR-API-005.user-lifecycle.spec.ts
```

### Layering (how code is reused)

```
tests  ──uses──▶  fixtures  ──inject──▶  services  ──call──▶  api clients  ──extend──▶  core/BaseApiClient
  │                                         │
  └──────────── assertions (verify) ◀──────┘   builders / constants / schemas shared by all layers
```

- **Tests read like test cases.** Each `test.step` maps 1:1 to a step in the test case workbook.
- **Clients** know URLs and verbs only. **Services** know business rules (e.g. "PUT is a full replacement, so read the current state first").
- **Fixtures** hand every test a fresh, logged-in `admin` and `customer`, and a `tracker` that deletes everything afterwards, so tests are independent and parallel-safe.
- **One change, one place:** a URL lives in `constants/endpoints.ts`, a message in `constants/messages.ts`, a contract in `schemas/`.

---

## 3. Automated test cases

| ID | Title | Covers |
|---|---|---|
| SR-API-001 | Complete purchase of a multi-product cart keeps stock deducted | E2E checkout, totals, stock deduction, idempotent completion, one-cart release |
| SR-API-002 | Limited stock allocated across customers with cancel and complete | Stock contention, all-or-nothing carts, restock on cancel, final reconciliation |
| SR-API-003 | Admin-only routes enforce role and token integrity | 5×3 access matrix, tampered and forged JWTs, live role changes, password-change revocation |
| SR-API-004 | Cart rules protect linked users and products and keep the price snapshot | Duplicate/unknown/zero items, delete protection, unit-price snapshot after a price change |
| SR-API-005 | User lifecycle with uniqueness, upsert and validation | CRUD, filters, data-driven validation, PUT upsert, idempotent delete |

Manual test cases SR-API-006 … SR-API-010 (token expiry, email case-sensitivity defect, Swagger contract review, injection/security exploration, concurrency race) are documented in the test case workbook only.

---

## 4. Conventions

- File name = `<TestCaseID>.<short-name>.spec.ts`; test title starts with the test case ID.
- Never hard-code test data: use `UserBuilder` / `ProductBuilder`.
- Never call `request.*` from a test: go through `api.*` or a service.
- Every assertion goes through `verify(res)` so failures print the request and the response.
- Anything a test creates must be created through a service (or registered with `tracker`) so it is cleaned up.

## 5. Known application behaviour (found while building the suite)

- Email uniqueness is **case-sensitive** (`QA@x.com` and `qa@x.com` can both register). Tracked as manual test SR-API-007.
- `PUT /produtos/{id}` is a full replacement: sending a stale `quantidade` overwrites stock already deducted by carts.
- Role changes apply to existing tokens immediately; password changes revoke existing tokens.
