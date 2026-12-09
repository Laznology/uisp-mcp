import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { createUispApi } from "./uisp-api";

export function createUispMcpServer(config: Parameters<typeof createUispApi>[0]) {
  const api = createUispApi(config);
  const server = new McpServer({ name: "uisp-mcp", version: "1.0.0" }, { maxToolInputElements: 10000 });
  const text = (value: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(value) }] });
  const offset = z.number().int().nonnegative().default(0);

  server.registerTool("uisp_list_endpoints", {
    description: "Search UISP Network operations. Returns up to 20 names and summaries per page.",
    inputSchema: { search: z.string().optional(), tag: z.string().optional(), method: z.enum(["GET", "POST", "PUT", "DELETE", "PATCH"]).optional(), offset },
    annotations: { readOnlyHint: true },
  }, args => text(api.listEndpoints(args)));

  server.registerTool("uisp_get_endpoint", {
    description: "Get one operation's input and response schemas, or resolve one #/definitions/ reference.",
    inputSchema: { key: z.string().describe("Exact operation key or schema reference") },
    annotations: { readOnlyHint: true },
  }, ({ key }) => text(api.getEndpoint(key)));

  server.registerTool("uisp_call", {
    description: "Call a listed UISP Network operation. Inspect its schema first. Never confirm a state change without explicit user approval. Use nextOffset only for reads.",
    inputSchema: {
      key: z.string(),
      args: z.record(z.string(), z.unknown()).default({}).describe("Exact named path, query, and body parameters from the operation schema"),
      confirm: z.boolean().default(false),
      offset,
    },
  }, async ({ key, args, confirm, offset }) => text(await api.call(key, args, confirm, offset)));

  return { server };
}
