import { test as base, expect, type APIRequestContext } from "@playwright/test";

// Sample property with no rooms of its own, so tests never touch Palm Breeze.
const PROPERTY = "lagoon-view";
const API = `${process.env.E2E_API_URL ?? "http://api:3000"}/v1/properties/${PROPERTY}`;
const site = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3000");
export const BACKOFFICE = `${site.protocol}//backoffice.localhost${site.port ? `:${site.port}` : ""}`;
export const ROOMS_PAGE = `${BACKOFFICE}/p/${PROPERTY}/config/units`;
export const AVAILABILITY_PAGE = `${BACKOFFICE}/p/${PROPERTY}/availability`;

// Calendar date in Sri Lanka, some days from today ("YYYY-MM-DD").
export function day(fromToday: number) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(new Date());
  return new Date(Date.parse(`${today}T00:00:00Z`) + fromToday * 86_400_000).toISOString().slice(0, 10);
}

type Row = { id: string; name: string };

class PropertyData {
  // Starts every name this test uses, so tests can run side by side.
  readonly tag = `E2E ${Math.random().toString(36).slice(2, 8)}`;
  constructor(private readonly request: APIRequestContext) {}

  private async post<T>(path: string, data: object): Promise<T> {
    const response = await this.request.post(`${API}/${path}`, { data });
    expect(response.ok(), `${path}: ${response.status()} ${await response.text()}`).toBe(true);
    return response.json();
  }

  addRoomType(name = `${this.tag} type`) {
    return this.post<Row>("room-types", { name });
  }

  addUnit(roomTypeId: string, { name = `${this.tag} unit`, maxGuests = 2, isActive = true } = {}) {
    return this.post<Row>("units", { name, roomTypeId, maxGuests, isActive });
  }

  // Both days are blocked.
  addBlock(unitId: string, startDate: string, endDate: string) {
    return this.post<Row[]>("blocks", { unitIds: [unitId], startDate, endDate, reason: "maintenance", note: this.tag });
  }

  async list<T = Row>(kind: "units" | "room-types" | "blocks"): Promise<T[]> {
    const response = await this.request.get(`${API}/${kind}`);
    expect(response.ok(), `list ${kind}: ${response.status()}`).toBe(true);
    return response.json();
  }

  // Removes everything whose name starts with the tag; units take their blocks along.
  async cleanUp() {
    for (const kind of ["units", "room-types"] as const) {
      for (const row of await this.list(kind)) {
        if (!row.name.startsWith(this.tag)) continue;
        const deleted = await this.request.delete(`${API}/${kind}/${row.id}`);
        expect(deleted.ok(), `clean up ${row.name}`).toBe(true);
      }
    }
  }
}

export const test = base.extend<{ data: PropertyData }>({
  data: async ({ request }, provide) => {
    const ready = await request.get(`${API}/room-types`);
    expect(ready.ok(), "Sample data is missing: run `docker compose exec api npx prisma db seed`").toBe(true);
    const data = new PropertyData(request);
    await provide(data);
    await data.cleanUp();
  },
});

export { expect };
