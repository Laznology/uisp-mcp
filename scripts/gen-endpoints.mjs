import { readFileSync, writeFileSync } from "node:fs";

const swagger = JSON.parse(readFileSync(new URL("../swagger.json", import.meta.url), "utf8"));
const operations = {};
const definitions = {};
const excluded = {};
const uploads = new Set(["POST /firmwares", "POST /sites/{id}/images"]);

function schema(value) {
  if (!value || typeof value !== "object") return value ?? {};
  if (value["x-alternatives"]?.length) return { anyOf: value["x-alternatives"].map(schema) };
  if (value.$ref) {
    const [, group, pointer] = value.$ref.split("/");
    const name = decodeURIComponent(pointer).replaceAll("~1", "/").replaceAll("~0", "~");
    const original = swagger[group]?.[name];
    if (!original) throw new Error(`Missing schema ${value.$ref}`);
    const key = `${group === "definitions" ? "" : "alt:"}${name}`;
    if (!Object.hasOwn(definitions, key)) {
      definitions[key] = {};
      definitions[key] = schema(original);
    }
    return { $ref: `#/definitions/${encodeURIComponent(key.replaceAll("~", "~0").replaceAll("/", "~1"))}` };
  }
  const result = {};
  for (const key of ["description", "enum", "required", "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "pattern", "uniqueItems", "additionalProperties", "example"]) {
    if (value[key] !== undefined) result[key] = key === "additionalProperties" && typeof value[key] === "object" ? schema(value[key]) : value[key];
  }
  if (value.type && typeof value.type === "object") return schema({ type: "object", properties: value.type });
  if (value.type) result.type = value.type === "file" ? "string" : value.type;
  if (value.format) result.format = value.format;
  if (value.properties) result.properties = Object.fromEntries(Object.entries(value.properties).map(([key, v]) => [key, schema(v)]));
  if (value.items) result.items = schema(value.items);
  if (value.allOf) result.allOf = value.allOf.map(schema);
  if (value["x-format"]?.guid) result.format = "uuid";
  if (value["x-constraint"]?.sign === "positive") result.exclusiveMinimum = 0;
  return result;
}

for (const [path, item] of Object.entries(swagger.paths)) {
  for (const [verb, op] of Object.entries(item)) {
    if (!op.operationId) continue;
    const method = verb.toUpperCase();
    const key = `${method} ${path}`;
    let reason;
    if (op.tags?.includes("CRM") || /\/(?:crm|ucrm|gdpr)(?:\/|$)/.test(path)) reason = "CRM";
    else if (op.tags?.some(tag => ["Authorization", "Users", "Token", "Vault", "Backups"].includes(tag)) ||
      /\/(?:remoteuiproxy|udapi|proxy|login|perform-default-login|credentials|access-groups|iplink|supportfile|backups|downloads|operators)(?:\/|$)/.test(path) ||
      /^\/nms\/(?:connection|settings|server-config|mailserver|maintenance|migrate|setup)(?:\/|$)/.test(path) ||
      /^\/devices\/(?:connect|authorize|import|preregistration)(?:\/|$)|\/system\/unms(?:\/|$)|\/(?:authorize|authorize-onu-bulk|preregister|configuration-history|wifi-router|site-survey)(?:\/|$)/.test(path) ||
      /\/devices\/[^/]+\/configuration$|^\/devices\/(?:get|update)-configuration$|\/airos\/[^/]+\/configuration$/.test(path) ||
      /\/system\/users$|\/compose(?:\/|$)/.test(path) || (method !== "GET" && /^\/devices\/(?:[^/]+\/)?refresh$/.test(path)) ||
      (/^\/discovery\//.test(path) && method !== "GET") || (method !== "GET" && /\/(?:speed-tests|tools\/sms)(?:\/|$)/.test(path))) reason = "restricted";
    else if (uploads.has(key)) reason = "upload format absent from Swagger";
    if (reason) {
      excluded[reason] = (excluded[reason] ?? 0) + 1;
      continue;
    }
    const properties = {};
    const required = [];
    const locations = {};
    for (const param of op.parameters ?? []) {
      const { name, in: location } = param;
      if (!["path", "query", "body"].includes(location)) throw new Error(`${key}: unknown parameter location ${location}`);
      const { required: isRequired, ...spec } = param;
      properties[name] = schema(location === "body" ? param.schema : spec);
      locations[name] = location;
      if (isRequired || location === "path") required.push(name);
    }
    for (const [, name] of path.matchAll(/\{([^}]+)\}/g)) {
      if (locations[name]) continue;
      properties[name] = { type: "string", minLength: 1 };
      locations[name] = "path";
      required.push(name);
    }
    const responses = Object.fromEntries(Object.entries(op.responses ?? {}).filter(([status]) => /^2\d\d$/.test(status)).map(([status, response]) => [status, response.schema ? schema(response.schema) : null]));
    const write = method !== "GET" || /\/(?:mac-table-refresh|refresh|prepare-auto-updates)$/.test(path);
    operations[key] = {
      method, path, summary: op.summary, tags: op.tags ?? [], deprecated: !!op.deprecated, write,
      input: { type: "object", properties, required, additionalProperties: false }, locations, responses,
    };
  }
}

const catalog = JSON.stringify({ basePath: swagger.basePath, operations, definitions });
writeFileSync(new URL("../src/endpoints.json", import.meta.url), `${catalog}\n`);
console.log(JSON.stringify({ operations: Object.keys(operations).length, excluded, bytes: Buffer.byteLength(catalog) + 1 }));
