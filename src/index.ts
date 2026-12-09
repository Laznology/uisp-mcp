#!/usr/bin/env bun
import { createUispMcpServer } from "./server";

const UISP_BASE_URL = process.env.UISP_BASE_URL;
const UISP_API_KEY = process.env.UISP_API_KEY;

if (!UISP_BASE_URL || !UISP_API_KEY) {
  console.error("Set UISP_BASE_URL and UISP_API_KEY env vars");
  process.exit(1);
}

const { server } = createUispMcpServer({
  baseUrl: UISP_BASE_URL,
  apiKey: UISP_API_KEY,
  writes: process.env.UISP_ALLOW_WRITES === "1",
});

import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio";
const transport = new StdioServerTransport();
await server.connect(transport);
