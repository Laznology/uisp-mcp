const DEFAULT_BASE = "https://uisp.example.com";
const DEFAULT_API_PATH = "/nms/api/v2.1";

type Json = Record<string, unknown> | unknown[];

interface UispConfig {
  baseUrl: string;
  apiKey: string;
}

class UispClient {
  private readonly baseUrl: string;
  private readonly apiKey: string;

  constructor(config: UispConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.apiKey = config.apiKey;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${DEFAULT_API_PATH}${path}`, {
      ...init,
      headers: {
        "x-auth-token": this.apiKey,
        "accept": "application/json",
        "content-type": "application/json",
        ...init?.headers,
      },
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`UISP ${res.status} ${res.statusText}: ${text}`);
    }
    return res.json() as Promise<T>;
  }

  async getVersion() {
    return this.request<{ version: string; deploymentType: string; build: string }>("/version");
  }

  async listDevices() {
    return this.request<unknown[]>("/devices");
  }

  async getDevice(id: string) {
    return this.request<unknown>(`/devices/${id}`);
  }

  async getDeviceDetail(id: string, interfaces = true, stations = true) {
    const params = new URLSearchParams({ interfaces: String(interfaces), stations: String(stations) });
    return this.request<unknown>(`/devices/${id}/detail?${params}`);
  }

  async getDeviceStatistics(id: string) {
    return this.request<unknown>(`/devices/${id}/statistics`);
  }

  async listDeviceInterfaces(id: string) {
    return this.request<unknown[]>(`/devices/${id}/interfaces`);
  }

  async getDeviceByMac(mac: string) {
    return this.request<unknown>(`/devices/mac/${mac}`);
  }

  async listDiscoveredDevices() {
    return this.request<unknown[]>("/devices/discovered");
  }

  async listSites() {
    return this.request<unknown[]>("/sites");
  }

  async getSite(id: string) {
    return this.request<unknown>(`/sites/${id}`);
  }

  async searchSites(query: string) {
    return this.request<unknown[]>(`/sites/search?q=${encodeURIComponent(query)}`);
  }

  async listSiteClients(siteId: string) {
    return this.request<unknown[]>(`/sites/${siteId}/clients`);
  }

  async getSiteStatistics(siteId: string) {
    return this.request<unknown>(`/sites/${siteId}/statistics`);
  }

  async getSiteTrafficSummary(siteId: string, interval = "1h") {
    return this.request<unknown>(`/sites/${siteId}/traffic/summary?interval=${interval}`);
  }

  async listOutages(filters?: { deviceId?: string; type?: string; inProgress?: boolean }) {
    const params = new URLSearchParams();
    if (filters?.deviceId) params.set("deviceId", filters.deviceId);
    if (filters?.type) params.set("type", filters.type);
    if (filters?.inProgress !== undefined) params.set("inProgress", String(filters.inProgress));
    const qs = params.toString();
    return this.request<unknown[]>(`/outages${qs ? `?${qs}` : ""}`);
  }

  async listLogs(filters?: { limit?: number; offset?: number }) {
    const params = new URLSearchParams();
    if (filters?.limit) params.set("limit", String(filters.limit));
    if (filters?.offset) params.set("offset", String(filters.offset));
    const qs = params.toString();
    return this.request<unknown[]>(`/logs${qs ? `?${qs}` : ""}`);
  }

  async listDataLinks() {
    return this.request<unknown[]>("/datalinks");
  }

  async getDataLink(id: string) {
    return this.request<unknown>(`/datalinks/${id}`);
  }

  async listSiteDataLinks(siteId: string) {
    return this.request<unknown[]>(`/sites/${siteId}/datalinks`);
  }

  async listGateways() {
    return this.request<unknown[]>("/gateways");
  }

  async getGateway(id: string) {
    return this.request<unknown>(`/gateways/${id}`);
  }

  async listTasks() {
    return this.request<unknown[]>("/tasks");
  }

  async getTasksInProgress() {
    return this.request<{ count: number }>("/tasks/in-progress");
  }

  async listFirmwares() {
    return this.request<unknown[]>("/firmwares");
  }

  async getSpeedTests() {
    return this.request<unknown[]>("/speedtests");
  }

  async getNetworkStatistics() {
    return this.request<unknown>("/statistics/network");
  }

  async getSummary() {
    return this.request<unknown>("/summary");
  }
}

export function createUispClient(config: UispConfig) {
  return new UispClient(config);
}

export type { UispConfig };