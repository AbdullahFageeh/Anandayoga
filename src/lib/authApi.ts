import type {
  AuthenticatedUser,
  AuthSuccessResponse,
  LocalSignInRequest,
  LocalSignUpRequest,
  SendOtpRequest,
  SendOtpResponse,
  SignOutResponse,
  SocialAuthRequest,
  UpdateProfileRequest,
  VerifyOtpRequest,
} from "../../shared/contracts/auth";

const DEFAULT_API_BASE_URL = "http://127.0.0.1:4000";
const AUTH_TOKEN_STORAGE_KEY = "ananda.auth.accessToken";

function getApiBaseUrl() {
  const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL as string | undefined;
  return (configuredBaseUrl ?? DEFAULT_API_BASE_URL).replace(/\/$/, "");
}

export class AuthApiError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "AuthApiError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function requestJson<TResponse>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
  } = {},
) {
  const apiBaseUrl = getApiBaseUrl();
  const headers = new Headers({
    Accept: "application/json",
  });

  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }

  let response: Response;

  try {
    response = await fetch(`${apiBaseUrl}${path}`, {
      method: options.method ?? "GET",
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new AuthApiError(
      0,
      "network_error",
      `Could not reach the backend at ${apiBaseUrl}. Check that it is running and allows this app URL.`,
    );
  }

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    if (
      payload &&
      typeof payload === "object" &&
      "error" in payload &&
      "message" in payload &&
      typeof payload.error === "string" &&
      typeof payload.message === "string"
    ) {
      throw new AuthApiError(response.status, payload.error, payload.message);
    }

    throw new AuthApiError(response.status, "request_failed", `Request failed with status ${response.status}.`);
  }

  return payload as TResponse;
}

export const authApi = {
  signUp(payload: LocalSignUpRequest) {
    return requestJson<AuthSuccessResponse>("/api/auth/signup", {
      method: "POST",
      body: payload,
    });
  },
  signIn(payload: LocalSignInRequest) {
    return requestJson<AuthSuccessResponse>("/api/auth/signin", {
      method: "POST",
      body: payload,
    });
  },
  signInWithSocial(payload: SocialAuthRequest) {
    return requestJson<AuthSuccessResponse>("/api/auth/social", {
      method: "POST",
      body: payload,
    });
  },
  sendOtp(payload: SendOtpRequest) {
    return requestJson<SendOtpResponse>("/api/auth/otp/send", {
      method: "POST",
      body: payload,
    });
  },
  verifyOtp(payload: VerifyOtpRequest) {
    return requestJson<AuthSuccessResponse>("/api/auth/otp/verify", {
      method: "POST",
      body: payload,
    });
  },
  getCurrentUser(token: string) {
    return requestJson<AuthenticatedUser>("/api/me", {
      token,
    });
  },
  updateProfile(token: string, payload: UpdateProfileRequest) {
    return requestJson<AuthenticatedUser>("/api/me/profile", {
      method: "PATCH",
      token,
      body: payload,
    });
  },
  signOut(token: string) {
    return requestJson<SignOutResponse>("/api/auth/signout", {
      method: "POST",
      token,
    });
  },
};

export function getStoredAccessToken() {
  if (typeof window === "undefined") {
    return null;
  }

  return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
}

export function storeAccessToken(token: string) {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
}

export function clearStoredAccessToken() {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
}
