import { expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import catalog from "./endpoints.json";

const token = "local-fixture-token";

test("every catalog input can compile; restricted operations cannot be dispatched", () => {
  const validator = new AjvJsonSchemaValidator();
  for (const op of Object.values(catalog.operations)) {
    validator.getValidator({ ...op.input, definitions: catalog.definitions });
  }
  expect(Object.keys(catalog.operations).some(key => /\/(crm|ucrm|vault|udapi|remoteuiproxy)(\/|$)/.test(key))).toBe(false);
});

test("stdio discovers, validates, and calls Network operations", async () => {
  const requests: { url: URL; method: string; body: unknown }[] = [];
  const upstream = Bun.serve({ hostname: "127.0.0.1", port: 0, async fetch(request) {
    expect(request.headers.get("x-auth-token")).toBe(token);
    const url = new URL(request.url);
    requests.push({ url, method: request.method, body: request.body ? await request.json() : undefined });
    if (url.pathname.endsWith("/nms/version")) return Response.redirect(`${url.origin}/redirected`);
    if (request.method === "POST") return new Response(null, { status: 204 });
    return Response.json(Array.from({ length: 21 }, (_, id) => ({ id, cloudDeviceToken: token })));
  } });
  try {
    for (const writes of [false, true]) {
      const client = new Client({ name: "test", version: "1" });
      const binary = process.env.UISP_TEST_BINARY;
      try {
        await client.connect(new StdioClientTransport({
          command: binary || process.execPath,
          args: binary ? [] : ["src/index.ts"],
          env: { UISP_BASE_URL: upstream.url.origin, UISP_API_KEY: token, UISP_ALLOW_WRITES: writes ? "1" : "0" },
          stderr: "inherit",
        }));
        expect((await client.listTools()).tools.map(tool => tool.name)).toEqual(["uisp_list_endpoints", "uisp_get_endpoint", "uisp_call"]);
        async function call(name: string, args: Record<string, unknown>) {
          const result = CallToolResultSchema.parse(await client.callTool({ name, arguments: args }));
          const [block] = result.content;
          if (!block || block.type !== "text") throw new Error("Missing text result");
          return { error: result.isError, text: block.text };
        }
        const invoke = (args: Record<string, unknown>) => call("uisp_call", args);
        expect(JSON.parse((await call("uisp_list_endpoints", {})).text).nextOffset).toBe(20);
        const { input } = JSON.parse((await call("uisp_get_endpoint", { key: "GET /logs" })).text);
        expect(input.required).toEqual(["count", "page"]);
        const n = requests.length;
        for (const input of [
          { key: "GET /logs", args: { count: 1 } },
          { key: "GET /devices", args: { madeUp: 1 } },
          { key: "GET /crm/roles" },
          { key: "GET /gateways/{id}", args: { id: ".." } },
          { key: "POST /sites", args: { body: { name: "Site A" } } },
        ]) expect((await invoke(input)).error).toBe(true);
        expect(requests.length).toBe(n);
        const first = await invoke({ key: "GET /devices", args: { type: ["olt", "onu"], authorized: false } });
        expect(requests.at(-1)?.url.pathname).toBe("/nms/api/v2.1/devices");
        expect(requests.at(-1)?.url.searchParams.getAll("type")).toEqual(["olt", "onu"]);
        expect(requests.at(-1)?.url.searchParams.get("authorized")).toBe("false");
        expect(JSON.parse(first.text)).toEqual({ items: Array.from({ length: 20 }, (_, id) => ({ id })), total: 21, nextOffset: 20 });
        expect(JSON.parse((await invoke({ key: "GET /devices", offset: 20 })).text)).toEqual({ items: [{ id: 20 }], total: 21 });
        const redirect = await invoke({ key: "GET /nms/version" });
        expect(redirect.text).toContain("redirect not followed");
        expect(requests.at(-1)?.url.pathname).toBe("/nms/api/v2.1/nms/version");
        const write = await invoke({ key: "POST /sites", args: { body: { name: "Site A", type: "site" } }, confirm: true });
        if (writes) {
          expect(JSON.parse(write.text)).toEqual({ status: 204 });
          expect(requests.at(-1)?.body).toEqual({ name: "Site A", type: "site" });
        } else {
          expect(write.error).toBe(true);
          expect(requests.length).toBe(n + 3);
        }
      } finally {
        await client.close();
      }
    }
  } finally {
    upstream.stop(true);
  }
}, 10000);
