import { HEALTH_PATH, healthResponseSchema } from "@bookly/shared";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app.js";

describe("HTTP health endpoint", () => {
  const app = createApp();

  it("returns the shared health contract with a fresh, minimal response", async () => {
    const response = await request(app)
      .get(HEALTH_PATH)
      .expect(200)
      .expect("Content-Type", /json/)
      .expect("Cache-Control", "no-store");

    expect(healthResponseSchema.parse(response.body)).toEqual(response.body);
    expect(response.headers).not.toHaveProperty("x-powered-by");
  });

  it("returns a JSON error for unknown API routes even when HTML is requested", async () => {
    const response = await request(app)
      .get("/api/v1/unknown")
      .set("Accept", "text/html")
      .expect(404)
      .expect("Content-Type", /json/);

    expect(response.body).toEqual({
      success: false,
      error: { code: "NOT_FOUND", message: "API endpoint not found." },
    });
  });

  it("does not treat other methods as a successful health check", async () => {
    await request(app).post(HEALTH_PATH).expect(404).expect("Content-Type", /json/);
  });
});
