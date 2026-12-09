# uisp-mcp

MCP stdio server for the [UISP Network API](https://www.ui.com/software/uisp/) (`/nms/api/v2.1`). Discover and call operations from the bundled Swagger catalog without loading hundreds of tool definitions into the model's context.

## Requirements

- [Bun](https://bun.sh) 1.1+ (for `npx`/source runs). No runtime needed for the standalone binary.

## Quick start with npx

No clone, no install:

```bash
npx github:laznology/uisp-mcp
```

Env vars are read at startup:

```bash
export UISP_BASE_URL=https://uisp.example.com
export UISP_API_KEY='your-token'
npx github:laznology/uisp-mcp
```

To pin a build, use a published Git tag or commit instead of the default branch. Do not rely on `npx` to refresh its cache automatically:

```bash
npx 'github:laznology/uisp-mcp#<commit>'
```

## Standalone binary (no Bun needed)

Build once with Bun, then run the binary on the matching OS and architecture:

```bash
git clone https://github.com/laznology/uisp-mcp.git
cd uisp-mcp
bun install
bun run build            # produces ./uisp-mcp
UISP_BASE_URL=https://uisp.example.com UISP_API_KEY='your-token' ./uisp-mcp
```

The default build targets the build machine. Update a source checkout:

```bash
git pull && bun install && bun run build
```

## MCP client config

Point your MCP client at the command. Pick whichever install you use:

**npx (Bun required):**
```json
{
  "mcpServers": {
    "uisp": {
      "command": "npx",
      "args": ["github:laznology/uisp-mcp"],
      "env": {
        "UISP_BASE_URL": "https://uisp.example.com",
        "UISP_API_KEY": "your-token"
      }
    }
  }
}
```

**Standalone binary (no Bun):**
```json
{
  "mcpServers": {
    "uisp": {
      "command": "/absolute/path/to/uisp-mcp",
      "env": {
        "UISP_BASE_URL": "https://uisp.example.com",
        "UISP_API_KEY": "your-token"
      }
    }
  }
}
```

## Environment variables

| Var | Required | Description |
|-----|----------|-------------|
| `UISP_BASE_URL` | yes | UISP instance URL, e.g. `https://uisp.example.com` (hosted cloud or self-hosted) |
| `UISP_API_KEY` | yes | Account token from UISP console (Settings → Users → API tokens). Sent as `x-auth-token` |
| `UISP_ALLOW_WRITES` | no | Set to `1` to enable state-changing calls. Each call also needs `confirm: true` after explicit user approval. Leave unset for monitoring. |

## Getting a token

In UISP: **Settings → Users → API tokens → Create**. Every instance has its own FQDN, so both token and base URL are required.

### Recommended scope

| Scope | Use for this MCP server |
|-------|-------------------------|
| Read Only (`guest`) | **Recommended.** Start here for monitoring. UISP still enforces the token's permissions; some operations may return `403`. |
| Admin (`admin`) | Only for intentional administration that needs more permissions. Use a separate token from monitoring. |
| Super Admin (`superadmin`) | Do not use for routine MCP access. It gives a leaked token broad control over the instance. |

Do not commit tokens. Network site and client responses may include CRM-linked data even though CRM routes are disabled.

## Available tools

- `uisp_list_endpoints`: search by keyword, tag, or HTTP method. Returns up to 20 short results; use `nextOffset` for the next page.
- `uisp_get_endpoint`: pass an exact key like `GET /logs` for its arguments and response schemas. Pass a `#/definitions/...` reference to inspect one schema definition.
- `uisp_call`: pass the exact endpoint key and its named `args`. Example: `{"key":"GET /logs","args":{"count":10,"page":1}}`. Unknown parameters are rejected before the request. Start with small UISP queries: array results return at most 20 items per MCP page, and large or binary responses are omitted rather than dumped into the model. A write response cannot be paged.

## Scope

CRM routes, credential and identity administration, device passthrough, active discovery, and sensitive server operations are excluded. Firmware and site-image uploads lack a request format in this Swagger and are not exposed. Network writes are off by default, including the GET operations that refresh device data. The confirmation argument is not a trusted approval channel: also require tool approval in your MCP host before enabling writes.

## Development

```bash
bun install
bun run generate    # regenerate the catalog after replacing swagger.json
bun run start       # bun src/index.ts
bun run build       # bun build --compile src/index.ts --outfile uisp-mcp
bun run typecheck   # tsc --noEmit
```

## License

See LICENSE.
