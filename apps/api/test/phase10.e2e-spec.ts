import { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/configure";

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET ||= "test-secret";

describe("Phase 10: hardening", () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication(); configureApp(app); await app.init();
  });
  afterAll(() => app.close());

  it("sends security headers and hides the framework", async () => {
    const r = await http().get("/api/health").expect(200);
    expect(r.headers["x-content-type-options"]).toBe("nosniff");
    expect(r.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(r.headers["x-powered-by"]).toBeUndefined();
  });
  it("readiness checks the database", async () => {
    const r = await http().get("/api/health/ready").expect(200);
    expect(r.body).toMatchObject({ ok: true, db: true });
  });
  it("refuses cross-site browser writes but allows same-origin and header-less clients", async () => {
    await http().post("/api/auth/login").set("Origin", "https://evil.example").send({ identifier: "x", password: "y" }).expect(403);
    const same = await http().post("/api/auth/login").set("Origin", "http://127.0.0.1").set("Host", "127.0.0.1").send({ identifier: "x", password: "y" });
    expect(same.status).not.toBe(403);
    const none = await http().post("/api/auth/login").send({ identifier: "x", password: "y" });
    expect(none.status).not.toBe(403);
  });
  it("device endpoints refuse unknown serial numbers", async () => {
    await http().get("/iclock/cdata?SN=NOPE123").expect(404);
    await http().post("/iclock/cdata?SN=NOPE123&table=ATTLOG").set("Content-Type", "text/plain").send("1\t2026-01-01 10:00:00\t0\t1").expect(404);
    await http().get("/iclock/getrequest").expect(404);
  });
  it("unauthenticated calls to staff and member APIs are refused", async () => {
    for (const p of ["/api/people", "/api/me", "/api/settings", "/api/reports", "/api/staff"]) {
      const r = await http().get(p);
      expect([401, 403, 404]).toContain(r.status);
    }
  });
});
