# uisp-mcp

MCP stdio server for the [UISP](https://www.ui.com/software/uisp/) REST API (`/nms/api/v2.1`). Read-only monitoring tools for sites, devices, outages, logs, data links, gateways, tasks, firmware, and speed tests. Types come straight from UISP's own Swagger spec — no invented parameters.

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
export UISP_API_KEY=<your-token>
npx github:laznology/uisp-mcp
```

`npx` always fetches the latest commit, so updates are automatic. To pin a version, use a tag:

```bash
npx github:laznology/uisp-mcp#v1.0.0
```

## Standalone binary (no Bun needed)

Build once with Bun, then run the binary anywhere:

```bash
git clone https://github.com/laznology/uisp-mcp.git
cd uisp-mcp
bun install
bun run build            # produces ./uisp-mcp
UISP_BASE_URL=https://uisp.example.com UISP_API_KEY=<token> ./uisp-mcp
```

The binary is Linux x64. Update:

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

## Getting a token

In UISP: **Settings → Users → API tokens → Create**. Every instance has its own FQDN, so both token and base URL are required.

### Recommended scope

| Scope | Access | Use for this MCP server |
|-------|--------|-------------------------|
| `guest` | Read-only view of sites/devices/outages the user can see | **Recommended.** Lowest privilege; enough for every tool here |
| `admin` | Read + write configuration, users, tokens, backups | Not needed — this server never writes |
| `superadmin` | Full server control (settings, SMTP, backups, other users' tokens) | Never use — a leak exposes the whole instance |

UISP ties token scope to the creating user's scope (a user can only issue a token at or below their own scope). Create a dedicated `guest` user for this integration rather than issuing a token from an admin account.

`guest` still sees CRM-linked customer names on some site/client reads. Scope tool access at the MCP client if that data is sensitive.

This server only calls `GET` endpoints. Even an `admin`/`superadmin` token adds no capability here — it only widens the blast radius if the token leaks.

## Available tools

- **Sites:** `uisp_list_sites`, `uisp_get_site`, `uisp_search_sites`, `uisp_list_site_clients`, `uisp_get_site_statistics`, `uisp_get_site_traffic_summary`
- **Devices:** `uisp_list_devices`, `uisp_get_device`, `uisp_get_device_detail`, `uisp_get_device_statistics`, `uisp_list_device_interfaces`, `uisp_get_device_by_mac`, `uisp_list_discovered_devices`
- **Outages:** `uisp_list_outages`
- **Logs:** `uisp_list_logs`
- **Data links:** `uisp_list_data_links`, `uisp_get_data_link`, `uisp_list_site_data_links`
- **Gateways:** `uisp_list_gateways`, `uisp_get_gateway`
- **Tasks:** `uisp_list_tasks`, `uisp_get_tasks_in_progress`
- **Firmware:** `uisp_list_firmwares`
- **Speed test:** `uisp_get_speed_tests`
- **System:** `uisp_get_version`, `uisp_get_network_statistics`, `uisp_get_summary`

## Scope

Read-only. Write endpoints (POST/PUT/DELETE), credential vaults, API-token/user administration, and device config are not exposed. Tool parameters and response shapes come from the UISP Swagger spec; verify against your instance at `https://<instance>/nms/api-docs/`.

## Development

```bash
bun install
bun run start       # bun src/index.ts
bun run build       # bun build --compile src/index.ts --outfile uisp-mcp
bun run typecheck   # tsc --noEmit
```

## License

See LICENSE.
