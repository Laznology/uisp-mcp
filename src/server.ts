import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { createUispClient, type UispConfig } from "./uisp-client";

export function createUispMcpServer(config: UispConfig) {
  const uisp = createUispClient(config);
  const server = new McpServer({ name: "uisp-mcp", version: "1.0.0" });

  const tool = server.registerTool.bind(server);
  const text = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data, null, 2) }] });

  // Sites
  tool("uisp_list_sites", { description: "List sites / endpoints / clients" }, async () => text(await uisp.listSites()));

  tool("uisp_get_site", { description: "Get a single site's detail", inputSchema: { id: z.string().describe("Site ID") } }, async ({ id }) => text(await uisp.getSite(id)));

  tool("uisp_search_sites", { description: "Search sites by name/address/MAC/IP", inputSchema: { q: z.string().describe("Search query") } }, async ({ q }) => text(await uisp.searchSites(q)));

  tool("uisp_list_site_clients", { description: "List client sites of a parent site", inputSchema: { siteId: z.string().describe("Parent site ID") } }, async ({ siteId }) => text(await uisp.listSiteClients(siteId)));

  tool("uisp_get_site_statistics", { description: "Get site traffic statistics", inputSchema: { siteId: z.string().describe("Site ID") } }, async ({ siteId }) => text(await uisp.getSiteStatistics(siteId)));

  tool("uisp_get_site_traffic_summary", { description: "Get site traffic summary for interval", inputSchema: { siteId: z.string().describe("Site ID"), interval: z.string().describe("Interval, e.g. 1h").default("1h") } }, async ({ siteId, interval = "1h" }) => text(await uisp.getSiteTrafficSummary(siteId, interval)));

  // Devices
  tool("uisp_list_devices", { description: "List devices" }, async () => text(await uisp.listDevices()));

  tool("uisp_get_device", { description: "Get a single device status", inputSchema: { id: z.string().describe("Device ID") } }, async ({ id }) => text(await uisp.getDevice(id)));

  tool("uisp_get_device_detail", { description: "Get device detail with interfaces/stations", inputSchema: { id: z.string().describe("Device ID"), interfaces: z.boolean().default(true), stations: z.boolean().default(true) } }, async ({ id, interfaces = true, stations = true }) => text(await uisp.getDeviceDetail(id, interfaces, stations)));

  tool("uisp_get_device_statistics", { description: "Get device telemetry", inputSchema: { id: z.string().describe("Device ID") } }, async ({ id }) => text(await uisp.getDeviceStatistics(id)));

  tool("uisp_list_device_interfaces", { description: "List device interfaces", inputSchema: { id: z.string().describe("Device ID") } }, async ({ id }) => text(await uisp.listDeviceInterfaces(id)));

  tool("uisp_get_device_by_mac", { description: "Look up device by MAC address", inputSchema: { mac: z.string().describe("MAC address") } }, async ({ mac }) => text(await uisp.getDeviceByMac(mac)));

  tool("uisp_list_discovered_devices", { description: "List discovered devices" }, async () => text(await uisp.listDiscoveredDevices()));

  // Outages
  tool("uisp_list_outages", { description: "List outages", inputSchema: { deviceId: z.string().optional().describe("Filter by device ID"), type: z.string().optional().describe("Filter by type"), inProgress: z.boolean().optional().describe("Filter in-progress only") } }, async ({ deviceId, type, inProgress }) => text(await uisp.listOutages({ deviceId, type, inProgress })));

  // Logs
  tool("uisp_list_logs", { description: "List event/audit log", inputSchema: { limit: z.number().optional().describe("Limit"), offset: z.number().optional().describe("Offset") } }, async ({ limit, offset }) => text(await uisp.listLogs({ limit, offset })));

  // Data links
  tool("uisp_list_data_links", { description: "List data links" }, async () => text(await uisp.listDataLinks()));

  tool("uisp_get_data_link", { description: "Get single data link detail", inputSchema: { id: z.string().describe("Data link ID") } }, async ({ id }) => text(await uisp.getDataLink(id)));

  tool("uisp_list_site_data_links", { description: "List data links of a site", inputSchema: { siteId: z.string().describe("Site ID") } }, async ({ siteId }) => text(await uisp.listSiteDataLinks(siteId)));

  // Gateways
  tool("uisp_list_gateways", { description: "List gateways" }, async () => text(await uisp.listGateways()));

  tool("uisp_get_gateway", { description: "Get single gateway detail", inputSchema: { id: z.string().describe("Gateway ID") } }, async ({ id }) => text(await uisp.getGateway(id)));

  // Tasks
  tool("uisp_list_tasks", { description: "List background tasks" }, async () => text(await uisp.listTasks()));

  tool("uisp_get_tasks_in_progress", { description: "Count tasks in progress" }, async () => text(await uisp.getTasksInProgress()));

  // Firmware
  tool("uisp_list_firmwares", { description: "List available firmwares" }, async () => text(await uisp.listFirmwares()));

  // Speed test
  tool("uisp_get_speed_tests", { description: "Get speed tests" }, async () => text(await uisp.getSpeedTests()));

  // System
  tool("uisp_get_version", { description: "Get UISP version (sanity check)" }, async () => text(await uisp.getVersion()));

  tool("uisp_get_network_statistics", { description: "Get network-wide statistics" }, async () => text(await uisp.getNetworkStatistics()));

  tool("uisp_get_summary", { description: "Get instance summary" }, async () => text(await uisp.getSummary()));

  return { server, uisp };
}

export type { UispConfig };
