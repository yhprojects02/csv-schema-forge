# CSV Schema Forge

**CSV Schema Forge** is a React 18 + TypeScript + Vite workbench that parses messy CSV, semicolon, or TSV exports right in the browser, infers column types and constraints, normalizes regional currency prefixes (`RM`, `MYR`, `SGD`) and `DD/MM/YYYY` dates to ISO format, quarantines duplicate keys or invalid emails, and generates production-ready Cleaned CSV, PostgreSQL `CREATE TABLE` DDL, and TypeScript/Zod validators.

## Live Preview & Architecture

### Desktop Workspace
![Desktop UI](docs/images/ui-desktop.png)

### Mobile Workspace
![Mobile UI](docs/images/ui-mobile.png)

### System Architecture & Cleaning Pipeline
![System Logic Flow](docs/images/logic-flow.png)

## Key Capabilities

1. **RFC 4180 Multi-Delimiter Parser**: Auto-detects comma (`,`), semicolon (`;`), or tab (`\t`) delimiters and handles quoted strings with embedded commas and escaped quotes.
2. **Smart Column Schema Inference**: Detects `email`, `iso_date`, `currency`, `integer`, `decimal`, `boolean`, and `string` columns, converts headers to `snake_case`, and lets you toggle `Required`, `Unique`, `Strip currency`, and `ISO date` rules per column.
3. **Row-Level Quarantine & Visual Diff**: Computes a 0-100 Data Quality Score, isolates invalid or duplicate-key rows without losing clean rows, and displays inline before/after diffs for every normalized cell.
4. **One-Click Artifact Export**: Generates ready-to-use **PostgreSQL DDL** (`NOT NULL`, `UNIQUE`, `NUMERIC(14,2)`, `DATE`), **TypeScript + Zod schemas**, and **Cleaned CSV** with quarantined rows excluded.

## Local Development

```bash
cp .env.example .env
npm install
npm test
npm run dev
```

Open `http://localhost:8080`.

## Deployment (GHCR + Dokploy / Docker)

Every push to `main` builds a `linux/amd64` Nginx + Vite static bundle image via `.github/workflows/build.yml`:

```bash
docker run -d -p 8080:8080 ghcr.io/yhprojects02/csv-schema-forge:latest
```

Includes a built-in `GET /api/health` endpoint served by Nginx on port `8080`.
