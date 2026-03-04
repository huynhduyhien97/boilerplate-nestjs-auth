# 🔐 NestJS Auth Boilerplate

> **Production-ready authentication boilerplate** built with NestJS, featuring RS256 JWT, Phantom Token Pattern, Redis caching, RBAC, multi-device session management, rate limiting, i18n, and Swagger.

---

## ✨ Feature Highlights

| Feature | Details |
|---|---|
| **Phantom Token Pattern** | Opaque token exposed to clients; JWT exchanged internally by the API Gateway |
| **RS256 JWT** | Asymmetric signing — Auth Service holds the private key; microservices only need the public key |
| **Token Rotation** | Refresh token rotated on every use, stored as bcrypt hash |
| **Multi-device Sessions** | Configurable max concurrent devices per user; oldest session auto-evicted |
| **RBAC** | Role-based access control with fine-grained permissions (`resource:action`) |
| **Rate Limiting** | Three-tier throttle (short / medium / long) via `@nestjs/throttler`, configurable via `.env` |
| **Redis Caching** | Phantom token cache, JWT blacklist, permission cache |
| **i18n** | Vietnamese & English validation/error messages via `nestjs-i18n` |
| **Swagger UI** | Auto-generated API docs (disabled in production) |
| **Testing** | Unit tests + Feature/E2E tests (Jest + Supertest), coverage report for SonarQube |
| **Docker** | `docker-compose.yml` for PostgreSQL 16 + Redis 7 |

---

## 🏗️ Architecture

### Phantom Token Pattern Flow

```
Client                  API Gateway              Auth Service         Microservice
  │                         │                        │                     │
  │── POST /auth/login ─────►│                        │                     │
  │                         │── POST /auth/login ────►│                     │
  │                         │◄── { opaqueToken } ─────│                     │
  │◄── { opaqueToken } ──────│                        │                     │
  │                         │                        │                     │
  │── GET /resource ────────►│                        │                     │
  │  Bearer: <opaqueToken>  │                        │                     │
  │                         │── POST /auth/introspect►│                     │
  │                         │  X-Internal-Key: ***   │                     │
  │                         │◄── { active, jwt } ─────│                     │
  │                         │── GET /resource ────────────────────────────►│
  │                         │   Authorization: Bearer <JWT>                │
  │◄── response ────────────────────────────────────────────────────────────│
```

**Lợi ích:** Client không bao giờ nhìn thấy JWT. JWT chỉ lưu thông trong internal network. Revocation tức thì vì chỉ cần xóa opaque token khỏi Redis.

### Project Structure

```
src/
├── common/
│   ├── decorators/        # @Public(), @CurrentUser(), @Permissions()
│   ├── dto/               # Shared DTOs (PaginationDto...)
│   ├── filters/           # GlobalExceptionFilter (i18n errors)
│   ├── guards/            # JwtAuthGuard, PermissionsGuard
│   ├── helpers/           # translate.helper __ ()
│   ├── response/          # ApiResponse wrapper { success, message, data }
│   └── services/          # TranslateService (static i18n access)
├── config/
│   ├── app.config.ts      # PORT, NODE_ENV, API_PREFIX
│   ├── database.config.ts # PostgreSQL connection
│   ├── jwt.config.ts      # RS256 keys, expiry, max devices
│   ├── redis.config.ts    # Redis connection & TTL
│   └── throttle.config.ts # Rate limit windows (short/medium/long)
├── database/
│   ├── database.seeder.ts # Seed default roles, permissions, admin user
│   └── migrations/        # TypeORM migrations (production)
├── i18n/
│   ├── en/                # English message files
│   └── vi/                # Vietnamese message files
├── modules/
│   ├── auth/
│   │   ├── dto/           # LoginDto, RefreshTokenDto, LogoutDto, IntrospectDto
│   │   ├── entities/      # UserSession entity
│   │   ├── guards/        # InternalApiKeyGuard
│   │   ├── interfaces/    # JwtPayload, AuthTokens, LoginResponse
│   │   ├── strategies/    # JwtStrategy (Passport RS256)
│   │   ├── auth.controller.ts
│   │   └── auth.service.ts
│   ├── users/             # User CRUD + role assignment
│   ├── roles/             # Role management
│   └── permissions/       # Permission management
├── redis/
│   └── redis.service.ts   # Phantom token cache, blacklist, permission cache
└── app.module.ts
```

### Token Lifecycle

```
Login
  └─► create UserSession (DB) + cache opaqueToken→JWT (Redis, TTL=15m)
         └─► return { opaqueToken, refreshToken }

Introspect (Gateway only)
  ├─► Redis hit  → return JWT immediately (fast path)
  └─► Redis miss → load session from DB → rebuild JWT → re-cache → return

Refresh (token rotation)
  └─► verify refreshToken hash → invalidate old opaque → new opaque + refresh → save

Logout
  ├─► by session  → invalidate opaque in Redis + delete session
  ├─► by device   → find session by refreshToken hash → same as above
  └─► all devices → invalidate all opaques + delete all sessions + blacklist JWT
```

---

## 🚀 Quick Start

### Prerequisites

- **Bun** ≥ 1.0 (runtime & package manager)
- **Node.js** ≥ 20 (required for `jest` — Bun's Jest compatibility is limited)
- **Docker & Docker Compose** (for PostgreSQL + Redis)

### 1. Clone & Install

```bash
git clone https://github.com/your-org/nestjs-auth-boilerplate.git
cd nestjs-auth-boilerplate
bun install
```

### 2. Environment Setup

```bash
cp .env.example .env
```

Edit `.env` with your values:

```dotenv
# Application
NODE_ENV=development
PORT=8080
API_PREFIX=api/v1

# Database (PostgreSQL)
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=postgres
DB_DATABASE=nestjs_auth

# Redis
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_TTL_SECONDS=900

# JWT — RS256 (keys are read from keys/ directory)
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
MAX_DEVICES_PER_USER=2

# Internal API key (used by API Gateway → Auth introspect endpoint)
INTERNAL_API_KEY=change-this-internal-api-key-in-production

# Rate Limiting
THROTTLE_SHORT_TTL=1000    # window ms
THROTTLE_SHORT_LIMIT=5     # max requests per window
THROTTLE_MEDIUM_TTL=10000
THROTTLE_MEDIUM_LIMIT=30
THROTTLE_LONG_TTL=60000
THROTTLE_LONG_LIMIT=150
```

### 3. Generate RSA-2048 Key Pair

```bash
bun run generate:keys
```

This creates:
```
keys/
├── private.pem    ← used by Auth Service to SIGN JWTs  [SECRET — gitignored]
├── public.pem     ← distribute to microservices to VERIFY JWTs
├── private_b64.txt
└── public_b64.txt
```

### 4. Start Infrastructure (Docker)

```bash
docker compose up -d postgres redis
```

Or run the full stack including the app:
```bash
docker compose up -d
```

### 5. Run in Development Mode

```bash
bun run start:dev
```

The app auto-seeds the database on first run:
- Roles: `admin`, `user`
- Permissions: `users:read`, `users:write`, `users:delete`, `roles:read`, `roles:write`
- Admin user: `adminsystem@gmail.com` / `Admin@System123`

### 6. Open Swagger UI

```
http://localhost:8080/api/v1/docs
```

---

## 🧪 Testing

> **Note:** Due to Bun's limited Jest runtime compatibility, tests must be run with Node.js directly. The `test:*` scripts in `package.json` use `node node_modules/.bin/jest` for this reason.

### Run Unit Tests

```bash
bun run test
```

### Run Unit Tests with Coverage

```bash
bun run test:cov
```

Coverage output → `coverage/`
- `coverage/lcov.info` ← SonarQube reads this
- `coverage/junit.xml` ← SonarQube test execution report
- `coverage/clover.xml` ← alternative format
- `coverage/lcov-report/` ← HTML report for local viewing

### Run Feature / E2E Tests

```bash
bun run test:e2e
```

### Run All Tests with Coverage

```bash
bun run test:all
```

### View HTML Coverage Report

```bash
open coverage/lcov-report/index.html
```

### Current Coverage (Auth Module)

| File | Statements | Branches | Functions | Lines |
|---|---|---|---|---|
| `auth.controller.ts` | **100%** | **100%** | **100%** | **100%** |
| `auth.service.ts` | **89%** | **77%** | **100%** | **91%** |

---

## 🔌 API Reference

All responses follow the unified format:

```json
{
  "success": true,
  "message": "Login successful",
  "data": { ... },
  "statusCode": 200
}
```

### Auth Endpoints

| Method | Path | Auth | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/register` | Public | Register new user |
| `POST` | `/api/v1/auth/login` | Public | Login → `opaqueToken` + `refreshToken` |
| `POST` | `/api/v1/auth/refresh` | Public | Rotate refresh token |
| `POST` | `/api/v1/auth/introspect` | `X-Internal-Key` | Exchange opaque for JWT (Gateway only) |
| `POST` | `/api/v1/auth/logout` | Bearer | Logout current/specific/all sessions |
| `GET` | `/api/v1/auth/sessions` | Bearer | List active sessions |
| `DELETE` | `/api/v1/auth/sessions/:id` | Bearer | Revoke a specific session |

### Logout Variants

```jsonc
// Logout current session
POST /auth/logout
{}

// Logout all devices
POST /auth/logout
{ "logoutAll": true }

// Logout specific device
POST /auth/logout
{ "refreshToken": "<refresh_token>" }
```

### Rate Limiting

Every endpoint is protected by a 3-tier throttler:

| Tier | Window | Limit |
|---|---|---|
| short | 1 second | 5 requests |
| medium | 10 seconds | 30 requests |
| long | 60 seconds | 150 requests |

Override with `@SkipThrottle()` or `@Throttle({ short: { limit: 10, ttl: 1000 } })`.

---

## 🧩 RBAC Usage

### Protect an endpoint with permissions

```typescript
@UseGuards(JwtAuthGuard, PermissionsGuard)
@RequirePermissions('users:write')
@Post()
create(@Body() dto: CreateUserDto) { ... }
```

### Assign roles to user

```http
PUT /api/v1/users/:id/roles
{ "roleIds": ["<role-uuid>"] }
```

---

## 🌐 Internationalization (i18n)

Switch language via:
- Query param: `?lang=vi`
- Header: `Accept-Language: vi`

Message files live in `src/i18n/en/` and `src/i18n/vi/`.

---

## 📊 SonarQube Integration

After running `bun run test:cov`, configure SonarQube with:

```properties
# sonar-project.properties (already included in repo)
sonar.typescript.lcov.reportPaths=coverage/lcov.info
sonar.testExecutionReportPaths=coverage/junit.xml
```

Then run:
```bash
sonar-scanner \
  -Dsonar.host.url=https://your-sonarqube-server \
  -Dsonar.token=$SONAR_TOKEN
```

---

## 🐳 Docker

### Development (DB + Redis only)

```bash
docker compose up -d postgres redis
bun run start:dev
```

### Full Stack

```bash
docker compose up -d
```

### Build Production Image

```bash
docker build -t nestjs-auth .
docker run -p 3000:3000 --env-file .env nestjs-auth
```

---

## 🗄️ Database Migrations

```bash
# Generate a new migration
bun run migration:generate -- -n MigrationName

# Run pending migrations
bun run migration:run

# Revert last migration
bun run migration:revert
```

> In `production`, `synchronize` is disabled and `migrationsRun: true` is set automatically.

---

## ⚙️ Configuration Reference

| Variable | Default | Description |
|---|---|---|
| `NODE_ENV` | `development` | Environment (`development` \| `production`) |
| `PORT` | `8080` | HTTP port |
| `API_PREFIX` | `api/v1` | Global route prefix |
| `DB_HOST` | `localhost` | PostgreSQL host |
| `DB_PORT` | `5432` | PostgreSQL port |
| `DB_USERNAME` | `postgres` | PostgreSQL user |
| `DB_PASSWORD` | `postgres` | PostgreSQL password |
| `DB_DATABASE` | `nestjs_auth` | Database name |
| `REDIS_HOST` | `localhost` | Redis host |
| `REDIS_PORT` | `6379` | Redis port |
| `REDIS_PASSWORD` | _(empty)_ | Redis password |
| `REDIS_TTL_SECONDS` | `900` | Default Redis key TTL |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token / opaque token TTL |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh token TTL |
| `MAX_DEVICES_PER_USER` | `2` | Max concurrent sessions per user |
| `INTERNAL_API_KEY` | _(required)_ | Secret key for `/auth/introspect` |
| `THROTTLE_SHORT_TTL` | `1000` | Short throttle window (ms) |
| `THROTTLE_SHORT_LIMIT` | `5` | Max requests in short window |
| `THROTTLE_MEDIUM_TTL` | `10000` | Medium throttle window (ms) |
| `THROTTLE_MEDIUM_LIMIT` | `30` | Max requests in medium window |
| `THROTTLE_LONG_TTL` | `60000` | Long throttle window (ms) |
| `THROTTLE_LONG_LIMIT` | `150` | Max requests in long window |

---

## 🛡️ Security Considerations

- **Never commit** `.env`, `keys/` or any `*.pem` files (all gitignored)
- Rotate `INTERNAL_API_KEY` and JWT key pair before deploying to production
- Enable Redis password (`REDIS_PASSWORD`) in production
- Set `NODE_ENV=production` to disable Swagger UI and enable migrations
- Use HTTPS / TLS termination at the reverse proxy layer (Nginx, Traefik)
- Consider setting `MAX_DEVICES_PER_USER` to limit session proliferation

---

## 📦 Tech Stack

| Layer | Technology |
|---|---|
| Framework | [NestJS](https://nestjs.com) v10 |
| Runtime | [Bun](https://bun.sh) v1 |
| Language | TypeScript 5 |
| Database | PostgreSQL 16 + TypeORM |
| Cache / Session | Redis 7 + ioredis |
| Auth | Passport.js + RS256 JWT |
| Validation | class-validator + class-transformer |
| i18n | nestjs-i18n |
| API Docs | Swagger / OpenAPI 3 |
| Rate Limiting | @nestjs/throttler |
| Testing | Jest 29 + Supertest + @nestjs/testing |
| Containers | Docker + Docker Compose |
| Code Quality | SonarQube (lcov + JUnit XML) |

---

## 📄 License

MIT
