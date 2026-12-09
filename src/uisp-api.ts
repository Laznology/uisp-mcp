import { AjvJsonSchemaValidator } from "@modelcontextprotocol/sdk/validation/ajv";
import type { JsonSchemaType, JsonSchemaValidator } from "@modelcontextprotocol/sdk/validation";
import endpoints from "./endpoints.json";

interface Operation {
  method: string;
  path: string;
  summary: string;
  tags: string[];
  deprecated: boolean;
  write: boolean;
  input: JsonSchemaType;
  locations: Record<string, string>;
  responses: Record<string, JsonSchemaType | null>;
}

const operations: Record<string, Operation> = endpoints.operations;
const definitions: Record<string, JsonSchemaType> = endpoints.definitions;
const validator = new AjvJsonSchemaValidator();
const validators = new Map<string, JsonSchemaValidator<unknown>>();
const MAX_UPSTREAM_BYTES = 4 * 1024 * 1024;
const MAX_OUTPUT_BYTES = 8192;

const secretField = /password|secret|private.?key|community|auth.?key|token|preshared.?key/i;
function redactSecrets(key: string, value: unknown) {
  return secretField.test(key) ? undefined : value;
}

async function readText(response: Response) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > MAX_UPSTREAM_BYTES) throw new Error("UISP response exceeds 4 MiB; narrow the upstream query.");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}

export function createUispApi(config: { baseUrl: string; apiKey: string; writes?: boolean }) {
  const base = new URL(config.baseUrl);
  if (!(base.protocol === "https:" || (base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname))) ||
      base.username || base.password || base.search || base.hash) {
    throw new Error("UISP_BASE_URL must be an HTTPS URL without credentials, query, or fragment (HTTP allowed on loopback).");
  }
  const basePath = base.pathname.replace(/\/$/, "") + endpoints.basePath;

  function getEndpoint(key: string) {
    if (!Object.hasOwn(operations, key)) throw new Error(`Unknown Network operation: ${key}`);
    return operations[key];
  }

  return {
    listEndpoints({ search, tag, method, offset }: { search?: string; tag?: string; method?: string; offset: number }) {
      const term = search?.toLowerCase();
      const matches = Object.entries(operations).filter(([key, op]) =>
        (!term || `${key} ${op.summary}`.toLowerCase().includes(term)) &&
        (!tag || op.tags.some(t => t.toLowerCase() === tag.toLowerCase())) && (!method || op.method === method));
      return {
        matches: matches.slice(offset, offset + 20).map(([key, op]) => ({ key, summary: op.summary, ...(op.write && { write: true }), ...(op.deprecated && { deprecated: true }) })),
        ...(offset + 20 < matches.length && { nextOffset: offset + 20 }),
      };
    },
    getEndpoint(key: string) {
      const prefix = "#/definitions/";
      if (key.startsWith(prefix)) {
        const name = decodeURIComponent(key.slice(prefix.length)).replaceAll("~1", "/").replaceAll("~0", "~");
        if (!Object.hasOwn(definitions, name)) throw new Error("Unknown schema reference.");
        return definitions[name];
      }
      const { summary, deprecated, write, input, responses } = getEndpoint(key);
      return { summary, deprecated, write, input, responses };
    },
    async call(key: string, args: Record<string, unknown>, confirm: boolean, offset: number) {
      const op = getEndpoint(key);
      if (op.write && (!config.writes || !confirm)) {
        throw new Error("Operation can change UISP state. Enable UISP_ALLOW_WRITES=1 and confirm this exact action before calling.");
      }
      if (op.write && offset) throw new Error("Do not repeat a write to page through its response.");
      let validate = validators.get(key);
      if (!validate) {
        validate = validator.getValidator({ ...op.input, definitions });
        validators.set(key, validate);
      }
      const validation = validate(args);
      if (!validation.valid) throw new Error(`Invalid UISP arguments: ${validation.errorMessage}`);

      const url = new URL(base);
      url.pathname = basePath + op.path.replace(/\{([^}]+)\}/g, (_, name: string) => {
        const value = String(args[name]);
        if (!value || value === "." || value === ".." || /[%/\\]/.test(value)) throw new Error(`Invalid path parameter: ${name}`);
        return encodeURIComponent(value);
      });
      for (const [name, value] of Object.entries(args)) {
        if (op.locations[name] !== "query") continue;
        if (Array.isArray(value)) for (const item of value) url.searchParams.append(name, String(item));
        else url.searchParams.set(name, String(value));
      }
      const body = Object.entries(args).find(([name]) => op.locations[name] === "body");
      const response = await fetch(url, {
        method: op.method,
        headers: { "x-auth-token": config.apiKey, accept: "application/json", ...(body && { "content-type": "application/json" }) },
        body: body ? JSON.stringify(body[1]) : undefined,
        redirect: "manual",
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`UISP HTTP ${response.status}${response.status >= 300 && response.status < 400 ? " (redirect not followed)" : ""}`);
      }
      const mime = response.headers.get("content-type")?.split(";")[0];
      if (mime && !mime.includes("json") && !mime.startsWith("text/")) {
        await response.body?.cancel();
        return { status: response.status, omitted: `Binary response (${mime})` };
      }
      const text = await readText(response);
      if (!text) return { status: response.status };
      const data: unknown = mime?.includes("json") ? JSON.parse(text) : text;
      if (Array.isArray(data)) {
        const items: unknown[] = [];
        let bytes = 0;
        for (let i = offset; i < data.length && items.length < 20; i++) {
          const compact = JSON.stringify(data[i], redactSecrets);
          const size = Buffer.byteLength(compact) + 1;
          if (bytes + size > MAX_OUTPUT_BYTES) break;
          items.push(JSON.parse(compact));
          bytes += size;
        }
        const next = offset + items.length;
        return { items, total: data.length, ...(next < data.length && (op.write || !items.length
          ? { omitted: data.length - next } : { nextOffset: next })) };
      }
      const compact = JSON.stringify(data, redactSecrets);
      if (Buffer.byteLength(compact) > MAX_OUTPUT_BYTES) {
        return { status: response.status, omitted: "Response exceeds 8 KiB; narrow the upstream query if supported." };
      }
      return JSON.parse(compact);
    },
  };
}
