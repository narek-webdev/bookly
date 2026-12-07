import type { Router } from "express";
import request from "supertest";
import { expect, it } from "vitest";
import { API_PREFIX, HEALTH_PATH } from "@bookly/shared";
import { createApp } from "../src/app.js";
import { createContainer } from "../src/container/index.js";
import { authConfig } from "./support/auth.js";

const config = authConfig();
const { api } = createContainer("postgresql://fixture@localhost/bookly_test", config);
const app = createApp(undefined, api);

function routes(router: Router, prefix: string): string[] {
  return router.stack.flatMap(({ route }) =>
    route
      ? [...new Set(route.stack.map(({ method }) => method))].map(
          (method) => `${method} ${prefix}${String(route.path).replace(/:([a-z]+)/gi, "{$1}")}`,
        )
      : [],
  );
}

it("documents every mounted business operation and health exactly once", async () => {
  const response = await request(app)
    .get("/api/docs/openapi.json")
    .expect("Content-Type", /json/)
    .expect(200);
  const paths = response.body.paths as Record<string, Record<string, { operationId: string }>>;
  const documented = Object.entries(paths).flatMap(([path, methods]) =>
    Object.keys(methods).map((method) => `${method} ${path}`),
  );
  const mounted = [
    ...routes(api.authRouter, `${API_PREFIX}/auth`),
    ...routes(api.schedulingRouter, API_PREFIX),
    ...routes(api.bookingRouter, API_PREFIX),
    `get ${HEALTH_PATH}`,
  ];
  expect(documented.sort()).toEqual(mounted.sort());
  expect(
    new Set(
      Object.values(paths)
        .flatMap(Object.values)
        .map((op) => op.operationId),
    ).size,
  ).toBe(mounted.length);
  expect(response.body.openapi).toBe("3.1.0");
  expect(response.body.components.securitySchemes.sessionCookie.name).toBe("bookly_session");
  expect(response.body.components.parameters.TrustedOrigin.schema.default).toBe(
    config.security.origin,
  );
});

it("serves local Swagger assets and scopes the UI policy to the document", async () => {
  const ui = await request(app).get("/api/docs").expect(200).expect("Content-Type", /html/);
  expect(ui.text).toContain("/api/docs/swagger-ui-bundle.js");
  expect(ui.headers["content-security-policy"]).toContain("script-src 'self'");
  expect(ui.headers["content-security-policy"]).toContain("style-src 'self' 'unsafe-inline'");
  await request(app).get("/api/docs/swagger-ui.css").expect(200).expect("Content-Type", /css/);
  await request(app)
    .get("/api/docs/swagger-ui-bundle.js")
    .expect(200)
    .expect("Content-Type", /javascript/);
  const initializer = await request(app).get("/api/docs/init.js").expect(200);
  expect(initializer.text).toContain("withCredentials: true");
  expect(initializer.text).toContain("validatorUrl: null");
  const unknown = await request(app)
    .get("/api/docs/unknown")
    .expect(404)
    .expect("Content-Type", /json/);
  expect(unknown.body.error.code).toBe("NOT_FOUND");
  expect(unknown.headers["content-security-policy"]).toContain(
    "style-src 'self' https: 'unsafe-inline'",
  );
});

it("keeps the existing Origin check for calls made from the docs", async () => {
  await request(app)
    .post("/api/v1/auth/logout")
    .set("Referer", `${config.security.origin}/api/docs`)
    .expect(403);
  await request(app).post("/api/v1/auth/logout").set("Origin", config.security.origin).expect(204);
});

it("uses the trusted edge address for Render rate limits and the exact Render origin for CSRF", async () => {
  const renderConfig = authConfig({
    NODE_ENV: "production",
    APP_ORIGIN: undefined,
    API_RATE_LIMIT: "1",
    RENDER: "true",
    RENDER_SERVICE_TYPE: "web",
    RENDER_EXTERNAL_URL: "https://render.example.test",
    TRUST_PROXY_HOPS: "1",
  });
  const { api: renderApi } = createContainer(
    "postgresql://fixture@localhost/bookly_test",
    renderConfig,
  );
  const rendered = createApp(undefined, renderApi);
  await request(rendered)
    .get(HEALTH_PATH)
    .set("CF-Connecting-IP", "192.0.2.10")
    .set("X-Forwarded-For", "198.51.100.1, 203.0.113.1")
    .expect(200);
  await request(rendered)
    .get(HEALTH_PATH)
    .set("CF-Connecting-IP", "192.0.2.10")
    .set("X-Forwarded-For", "198.51.100.2, 203.0.113.2")
    .expect(429);
  await request(rendered)
    .post("/api/v1/auth/logout")
    .set("CF-Connecting-IP", "192.0.2.11")
    .set("Origin", renderConfig.security.origin)
    .expect(204);
  expect(renderConfig.security.origin).toBe("https://render.example.test");
});
