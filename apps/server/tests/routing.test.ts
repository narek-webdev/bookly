import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, it } from "vitest";
import { createApp } from "../src/app.js";

describe("production routing", () => {
  const entryPage = "<!doctype html><title>Test client</title>";
  let directory: string | undefined;
  let app: ReturnType<typeof createApp>;

  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), "bookly-routing-"));
    await writeFile(join(directory, "index.html"), entryPage);
    await writeFile(join(directory, "client.js"), "export {};");
    app = createApp(directory);
  });

  afterAll(async () => {
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("serves the entry page for nested HTML navigation", async () => {
    await request(app)
      .get("/bookings/preview")
      .set("Accept", "Text/HTML")
      .expect(200, entryPage)
      .expect("Vary", "Accept");
  });

  it("serves static files and returns 404 for missing files", async () => {
    await request(app).get("/client.js").expect(200, "export {};");
    await request(app).get("/missing.js").set("Accept", "text/html").expect(404);
  });

  it("keeps unknown API requests out of the SPA fallback", async () => {
    await request(app)
      .get("/api/v1/unknown")
      .set("Accept", "text/html")
      .expect(404, {
        success: false,
        error: { code: "NOT_FOUND", message: "API endpoint not found." },
      })
      .expect("Content-Type", /json/);
  });

  it("returns a generic 400 for malformed navigation URLs", async () => {
    await request(app)
      .get("/bookings/%zz")
      .set("Accept", "text/html")
      .expect(400, {
        success: false,
        error: { code: "VALIDATION_ERROR", message: "Invalid request URL." },
      });
  });
});
