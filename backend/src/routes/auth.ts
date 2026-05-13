import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type {
  AppLanguage,
  ErrorResponse,
  LocalSignInRequest,
  LocalSignUpRequest,
  SendOtpRequest,
  SignOutResponse,
  SocialAuthMethod,
  SocialAuthRequest,
  UpdateProfileRequest,
  VerifyOtpRequest,
} from "../../../shared/contracts/auth.js";
import { AuthStoreError, devAuthStore } from "../lib/devAuthStore.js";

const socialProviders = new Set<SocialAuthMethod>(["google", "apple", "facebook"]);
const supportedLanguages = new Set<AppLanguage>(["en", "ar"]);

function getBearerToken(request: FastifyRequest) {
  const authorization = request.headers.authorization;

  if (!authorization) {
    return null;
  }

  const [scheme, token] = authorization.split(" ");

  if (scheme !== "Bearer" || !token) {
    return null;
  }

  return token;
}

function sendError(reply: FastifyReply, statusCode: number, error: string, message: string) {
  const response: ErrorResponse = {
    error,
    message,
  };

  return reply.code(statusCode).send(response);
}

function isLanguage(value: unknown): value is AppLanguage {
  return typeof value === "string" && supportedLanguages.has(value as AppLanguage);
}

function validatePreferredLanguage(value: unknown) {
  if (value === undefined) {
    return undefined;
  }

  if (!isLanguage(value)) {
    throw new AuthStoreError(400, "invalid_language", "Preferred language must be 'en' or 'ar'.");
  }

  return value;
}

function normalizeString(value: unknown) {
  return typeof value === "string" ? value : undefined;
}

function handleAuthError(reply: FastifyReply, error: unknown) {
  if (error instanceof AuthStoreError) {
    return sendError(reply, error.statusCode, error.code, error.message);
  }

  throw error;
}

export function registerAuthRoutes(app: FastifyInstance) {
  app.post("/api/auth/signup", async (request, reply) => {
    try {
      const body = (request.body ?? {}) as Partial<LocalSignUpRequest>;
      const payload: LocalSignUpRequest = {
        name: normalizeString(body.name) ?? "",
        email: normalizeString(body.email) ?? "",
        password: normalizeString(body.password) ?? "",
        phone: normalizeString(body.phone),
        preferredLanguage: validatePreferredLanguage(body.preferredLanguage),
      };

      const response = devAuthStore.signUpLocal(payload);
      return reply.code(201).send(response);
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.post("/api/auth/signin", async (request, reply) => {
    try {
      const body = (request.body ?? {}) as Partial<LocalSignInRequest>;
      const payload: LocalSignInRequest = {
        email: normalizeString(body.email) ?? "",
        password: normalizeString(body.password) ?? "",
        preferredLanguage: validatePreferredLanguage(body.preferredLanguage),
      };

      return reply.send(devAuthStore.signInLocal(payload));
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.post("/api/auth/social", async (request, reply) => {
    try {
      const body = (request.body ?? {}) as Partial<SocialAuthRequest>;

      if (!body.provider || !socialProviders.has(body.provider as SocialAuthMethod)) {
        return sendError(reply, 400, "invalid_provider", "A supported social provider is required.");
      }

      const payload: SocialAuthRequest = {
        provider: body.provider as SocialAuthMethod,
        name: normalizeString(body.name),
        email: normalizeString(body.email),
        preferredLanguage: validatePreferredLanguage(body.preferredLanguage),
      };

      return reply.send(devAuthStore.signInWithSocial(payload));
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.post("/api/auth/otp/send", async (request, reply) => {
    try {
      const body = (request.body ?? {}) as Partial<SendOtpRequest>;
      const payload: SendOtpRequest = {
        phone: normalizeString(body.phone) ?? "",
        name: normalizeString(body.name),
        preferredLanguage: validatePreferredLanguage(body.preferredLanguage),
      };

      return reply.code(202).send(devAuthStore.sendOtp(payload));
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.post("/api/auth/otp/verify", async (request, reply) => {
    try {
      const body = (request.body ?? {}) as Partial<VerifyOtpRequest>;
      const payload: VerifyOtpRequest = {
        challengeId: normalizeString(body.challengeId) ?? "",
        code: normalizeString(body.code) ?? "",
        name: normalizeString(body.name),
        preferredLanguage: validatePreferredLanguage(body.preferredLanguage),
      };

      return reply.send(devAuthStore.verifyOtp(payload));
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.get("/api/me", async (request, reply) => {
    try {
      const token = getBearerToken(request);

      if (!token) {
        return sendError(reply, 401, "missing_session", "Authentication is required.");
      }

      return reply.send(devAuthStore.getCurrentUser(token));
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.get("/api/me/profile", async (request, reply) => {
    try {
      const token = getBearerToken(request);

      if (!token) {
        return sendError(reply, 401, "missing_session", "Authentication is required.");
      }

      return reply.send(devAuthStore.getCurrentUser(token));
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.patch("/api/me/profile", async (request, reply) => {
    try {
      const token = getBearerToken(request);

      if (!token) {
        return sendError(reply, 401, "missing_session", "Authentication is required.");
      }

      const body = (request.body ?? {}) as Partial<UpdateProfileRequest>;
      const payload: UpdateProfileRequest = {
        name: body.name === undefined ? undefined : normalizeString(body.name) ?? "",
        email: body.email === undefined ? undefined : body.email,
        phone: body.phone === undefined ? undefined : body.phone,
        preferredLanguage: validatePreferredLanguage(body.preferredLanguage),
      };

      return reply.send(devAuthStore.updateProfile(token, payload));
    } catch (error) {
      return handleAuthError(reply, error);
    }
  });

  app.post("/api/auth/signout", async (request, reply) => {
    const token = getBearerToken(request);

    if (token) {
      devAuthStore.signOut(token);
    }

    const response: SignOutResponse = {
      success: true,
    };

    return reply.send(response);
  });
}
