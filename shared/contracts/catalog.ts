import type {
  Instructor,
  MembershipPackage,
  ScheduledSession,
  StudioInfo,
  YogaClass,
} from "../data/types.js";

export interface HealthResponse {
  status: "ok";
  service: string;
  timestamp: string;
}

export interface CatalogResponse {
  studioInfo: StudioInfo;
  instructors: Instructor[];
  classes: YogaClass[];
  sessions: ScheduledSession[];
  packages: MembershipPackage[];
}
