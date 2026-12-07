import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Router } from "express";
import helmet from "helmet";
import { createOpenApi } from "./openapi.js";

const assets = dirname(fileURLToPath(import.meta.resolve("swagger-ui-dist/package.json")));
const uiCsp = helmet.contentSecurityPolicy({
  directives: {
    upgradeInsecureRequests: null,
    styleSrc: ["'self'", "'unsafe-inline'"],
    connectSrc: ["'self'"],
  },
});

export function createDocsRouter(origin?: string) {
  const docsRouter = Router();
  const openapi = createOpenApi(origin);

  docsRouter.get("/", uiCsp, (_request, response) => {
    response.type("html").send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Bookly API documentation</title>
  <link rel="stylesheet" href="/api/docs/swagger-ui.css">
</head>
<body>
  <main id="swagger-ui"></main>
  <script src="/api/docs/swagger-ui-bundle.js"></script>
  <script src="/api/docs/init.js"></script>
</body>
</html>`);
  });

  docsRouter.get("/openapi.json", (_request, response) => {
    response.json(openapi);
  });

  docsRouter.get("/init.js", (_request, response) => {
    response.type("js").send(`SwaggerUIBundle({
    url: "/api/docs/openapi.json",
    dom_id: "#swagger-ui",
    validatorUrl: null,
    queryConfigEnabled: false,
    withCredentials: true
  });`);
  });

  for (const asset of ["swagger-ui.css", "swagger-ui-bundle.js"]) {
    docsRouter.get(`/${asset}`, (_request, response) => {
      response.sendFile(asset, { root: assets });
    });
  }

  return docsRouter;
}
