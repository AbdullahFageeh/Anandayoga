import type { FastifyInstance } from "fastify";
import {
  instructors,
  memberships,
  sessions,
  studioInfo,
  yogaClasses,
} from "../../../shared/data/anandaData.js";
import type { CatalogResponse } from "../../../shared/contracts/catalog.js";

export function registerCatalogRoutes(app: FastifyInstance) {
  app.get("/api/studio", async () => studioInfo);
  app.get("/api/instructors", async () => instructors);
  app.get("/api/classes", async () => yogaClasses);
  app.get("/api/sessions", async () => sessions);
  app.get("/api/packages", async () => memberships);
  app.get("/api/catalog", async () => {
    const response: CatalogResponse = {
      studioInfo,
      instructors,
      classes: yogaClasses,
      sessions,
      packages: memberships,
    };

    return response;
  });
}
