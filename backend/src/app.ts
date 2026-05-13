import Fastify from "fastify";
import cors from "@fastify/cors";
import type { HealthResponse } from "../../shared/contracts/catalog.js";
import { registerAuthRoutes } from "./routes/auth.js";
import { registerCatalogRoutes } from "./routes/catalog.js";

const defaultFrontendOrigins = ["http://127.0.0.1:4173", "http://localhost:4173"];

function getFrontendOrigins() {
  const configuredOrigins = process.env.FRONTEND_ORIGINS?.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

  return configuredOrigins && configuredOrigins.length > 0 ? configuredOrigins : defaultFrontendOrigins;
}

export function buildApp() {
  const app = Fastify({
    logger: true,
  });

  app.register(cors, {
    origin: getFrontendOrigins(),
  });

  app.get("/health", async () => {
    const response: HealthResponse = {
      status: "ok",
      service: "anandayoga-backend",
      timestamp: new Date().toISOString(),
    };

    return response;
  });

  app.get("/", async () => {
    return {
      service: "anandayoga-backend",
      message: "Backend scaffold is running.",
    };
  });

  registerCatalogRoutes(app);
  registerAuthRoutes(app);

  return app;
}
