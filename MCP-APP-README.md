# AI Dashboard Generator — MCP App + Pipeline Backend

This implementation adds an interactive MCP App and a Python execution backend while preserving the original `skills/ai-dashboard-generator` pipeline.

## Architecture

- `mcp-app/server.ts`: MCP tools and UI resource registration.
- `mcp-app/src/mcp-app.ts`: embedded interactive UI, dataset upload, profiling view, required configuration controls, and build action.
- `mcp-app/main.ts`: Streamable HTTP MCP endpoint plus private HTML artifact download endpoint; `--stdio` is available for local MCP hosts.
- `skills/ai-dashboard-generator/scripts`: original upstream pipeline, unchanged.
- `mcp-app/src/assets/layout-*.jpg`: crops from the original `pratinjau_4_desain.jpg` preview sheet.

## Required workflow

1. `open_dashboard_builder` renders the MCP App.
2. User selects a CSV/XLSX/XLS file in the embedded UI.
3. UI calls app-only `profile_dataset`; backend stores the upload and runs only `collect.py`.
4. UI displays the real profile and three mandatory selections: analysis focus, one of four layout cards, and Light/Dark theme.
5. Only after the user clicks **Generate Dashboard**, UI calls app-only `generate_dashboard`.
6. Backend runs `integrate.py`, then `build_dashboard.py` with the chosen design/theme and a validated focus when available. The generated HTML is returned as a private download URL.

The app-only tool visibility prevents the model from bypassing the UI for the profile/build actions. The only model-visible entry point is `open_dashboard_builder`.

## Local setup

Requirements: Node.js 22+, Python 3.11+, npm, and Python packages in `requirements-backend.txt`.

```bash
python3 -m pip install -r requirements-backend.txt
cd mcp-app
npm install
npm run build
PUBLIC_BASE_URL=http://localhost:3001 npm start
```

The MCP endpoint is `http://localhost:3001/mcp`; health check is `/health`. For a ChatGPT custom MCP connection, expose the server through a stable HTTPS deployment or a development tunnel and set `PUBLIC_BASE_URL` to that HTTPS origin. Do not use `localhost` from a remote ChatGPT host.

For stdio MCP hosts, build the UI first and run `node --experimental-strip-types mcp-app/main.ts --stdio` from the plugin root. A stdio host cannot serve the public download endpoint; use Streamable HTTP for downloadable artifacts.

## Docker deployment

Build from the plugin root:

```bash
docker build -t ai-dashboard-generator .
docker run --rm -p 3001:3001 \
  -e PUBLIC_BASE_URL=https://YOUR-HTTPS-HOST \
  ai-dashboard-generator
```

Use persistent storage for `/tmp/ai-dashboard-generator-sessions` in production, add authentication/rate limiting at the reverse proxy, and configure a scheduled cleanup policy. Set an upload limit appropriate to the host's MCP request-body limit. The default application limit is 40 MiB; increase proxy/body-parser limits consistently before raising it.

## Security and operational notes

- Uploads are stored under an opaque random session UUID, not a user-supplied path.
- File extensions are restricted to `.csv`, `.xlsx`, and `.xls`; uploads are capped at 40 MiB in the tool handler.
- Download IDs are validated and files are sent as attachments with `Cache-Control: private, no-store`.
- Deploy behind HTTPS and authentication if the server is shared. The example is a functional starter, not a multi-tenant production security review.
- Session retention/cleanup, malware scanning, user authentication, quotas, and durable object storage should be configured for production.
- The pipeline's simulated role/RLS controls are presentation simulation, not server-side row-level security.

## Validation

The original pipeline was exercised end-to-end against its bundled Superstore sample: collection (9,994 rows), integration (row count preserved and four numeric integrity checks passed), and HTML build (non-empty standalone file). The MCP App's TypeScript dependency installation/build and in-host rendering still require an environment with npm registry access and a ChatGPT custom MCP server connection.
