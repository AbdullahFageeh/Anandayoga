import type { AuthMethod } from "../data/types";

export type AppLanguage = "en" | "ar";
export type SocialAuthMethod = Extract<AuthMethod, "google" | "apple" | "facebook">;

export interface AuthenticatedUser {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  method: AuthMethod;
  phoneVerified: boolean;
  emailVerified: boolean;
  preferredLanguage: AppLanguage | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSession {
  accessToken: string;
  tokenType: "Bearer";
  expiresAt: string;
}

export interface AuthSuccessResponse {
  session: AuthSession;
  user: AuthenticatedUser;
}

export interface LocalSignUpRequest {
  name: string;
  email: string;
  password: string;
  phone?: string;
  preferredLanguage?: AppLanguage;
}

export interface LocalSignInRequest {
  email: string;
  password: string;
  preferredLanguage?: AppLanguage;
}

export interface SocialAuthRequest {
  provider: SocialAuthMethod;
  name?: string;
  email?: string;
  preferredLanguage?: AppLanguage;
}

export interface SendOtpRequest {
  phone: string;
  name?: string;
  preferredLanguage?: AppLanguage;
}

export interface SendOtpResponse {
  challengeId: string;
  deliveryDestination: string;
  expiresAt: string;
  debugCode?: string;
}

export interface VerifyOtpRequest {
  challengeId: string;
  code: string;
  name?: string;
  preferredLanguage?: AppLanguage;
}

export interface UpdateProfileRequest {
  name?: string;
  email?: string | null;
  phone?: string | null;
  preferredLanguage?: AppLanguage;
}

export interface SignOutResponse {
  success: true;
}

interface StoredUser extends AuthenticatedUser {
  password?: string;
  linkedMethods: AuthMethod[];
}

interface SessionRecord {
  token: string;
  userId: string;
  expiresAt: string;
}

interface OtpChallengeRecord {
  id: string;
  phone: string;
  code: string;
  name?: string;
  preferredLanguage: AppLanguage | null;
  expiresAt: string;
}

interface AuthStoreSnapshot {
  users: StoredUser[];
  sessions: SessionRecord[];
  otpChallenges: OtpChallengeRecord[];
}

const AUTH_TOKEN_STORAGE_KEY = "ananda.auth.accessToken";
const AUTH_STORE_STORAGE_KEY = "ananda.auth.store";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24;
const OTP_TTL_MS = 1000 * 60 * 10;
const DEV_OTP_CODE = "2468";

let memoryAccessToken: string | null = null;
let memoryStore: AuthStoreSnapshot = createEmptyStore();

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

function createEmptyStore(): AuthStoreSnapshot {
  return {
    users: [],
    sessions: [],
    otpChallenges: [],
  };
}

function cloneStore(store: AuthStoreSnapshot): AuthStoreSnapshot {
  return {
    users: store.users.map((user) => ({
      ...user,
      linkedMethods: [...user.linkedMethods],
    })),
    sessions: store.sessions.map((session) => ({ ...session })),
    otpChallenges: store.otpChallenges.map((challenge) => ({ ...challenge })),
  };
}

function parseStoredUsers(value: unknown): StoredUser[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Partial<StoredUser> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      id: typeof item.id === "string" ? item.id : createId(),
      name: typeof item.name === "string" ? item.name : "Ananda Member",
      email: typeof item.email === "string" ? item.email : undefined,
      phone: typeof item.phone === "string" ? item.phone : undefined,
      method: isAuthMethod(item.method) ? item.method : "local",
      phoneVerified: Boolean(item.phoneVerified),
      emailVerified: Boolean(item.emailVerified),
      preferredLanguage: item.preferredLanguage === "ar" || item.preferredLanguage === "en" ? item.preferredLanguage : null,
      createdAt: typeof item.createdAt === "string" ? item.createdAt : new Date().toISOString(),
      updatedAt: typeof item.updatedAt === "string" ? item.updatedAt : new Date().toISOString(),
      password: typeof item.password === "string" ? item.password : undefined,
      linkedMethods: Array.isArray(item.linkedMethods)
        ? item.linkedMethods.filter(isAuthMethod)
        : [],
    }));
}

function parseStoredSessions(value: unknown): SessionRecord[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Partial<SessionRecord> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      token: typeof item.token === "string" ? item.token : createAccessToken(),
      userId: typeof item.userId === "string" ? item.userId : "",
      expiresAt: typeof item.expiresAt === "string" ? item.expiresAt : new Date().toISOString(),
    }))
    .filter((session) => Boolean(session.userId));
}

function parseStoredChallenges(value: unknown): OtpChallengeRecord[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item): item is Partial<OtpChallengeRecord> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      id: typeof item.id === "string" ? item.id : createId(),
      phone: typeof item.phone === "string" ? item.phone : "",
      code: typeof item.code === "string" ? item.code : DEV_OTP_CODE,
      name: typeof item.name === "string" ? item.name : undefined,
      preferredLanguage: item.preferredLanguage === "ar" || item.preferredLanguage === "en" ? item.preferredLanguage : null,
      expiresAt: typeof item.expiresAt === "string" ? item.expiresAt : new Date().toISOString(),
    }))
    .filter((challenge) => Boolean(challenge.phone));
}

function readStore() {
  if (typeof window === "undefined") {
    return cloneStore(memoryStore);
  }

  try {
    const stored = window.localStorage.getItem(AUTH_STORE_STORAGE_KEY);

    if (!stored) {
      return cloneStore(memoryStore);
    }

    const parsed = JSON.parse(stored) as {
      users?: unknown;
      sessions?: unknown;
      otpChallenges?: unknown;
    };

    const store: AuthStoreSnapshot = {
      users: parseStoredUsers(parsed.users),
      sessions: parseStoredSessions(parsed.sessions),
      otpChallenges: parseStoredChallenges(parsed.otpChallenges),
    };

    memoryStore = cloneStore(store);
    return store;
  } catch {
    return cloneStore(memoryStore);
  }
}

function writeStore(store: AuthStoreSnapshot) {
  memoryStore = cloneStore(store);

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(AUTH_STORE_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage write failures so the UI can still continue in memory.
  }
}

function createId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function createAccessToken() {
  return `${createId()}${createId().replace(/-/g, "")}`;
}

function isAuthMethod(value: unknown): value is AuthMethod {
  return value === "local" || value === "google" || value === "apple" || value === "facebook" || value === "phone";
}

function normalizeEmail(email?: string | null) {
  const value = email?.trim().toLowerCase();
  return value ? value : undefined;
}

function normalizePhone(phone?: string | null) {
  const value = phone?.trim();
  return value ? value : undefined;
}

function maskPhone(phone: string) {
  const trimmed = phone.trim();

  if (trimmed.length <= 4) {
    return trimmed;
  }

  return `${"*".repeat(Math.max(trimmed.length - 4, 2))}${trimmed.slice(-4)}`;
}

function getDefaultSocialName(provider: SocialAuthMethod) {
  switch (provider) {
    case "apple":
      return "Alya Member";
    case "facebook":
      return "Community Member";
    default:
      return "Ananda Member";
  }
}

function toAuthenticatedUser(user: StoredUser): AuthenticatedUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    method: user.method,
    phoneVerified: user.phoneVerified,
    emailVerified: user.emailVerified,
    preferredLanguage: user.preferredLanguage,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

function getUserByEmail(store: AuthStoreSnapshot, email: string) {
  return store.users.find((user) => user.email === email);
}

function getUserByPhone(store: AuthStoreSnapshot, phone: string) {
  return store.users.find((user) => user.phone === phone);
}

function getUserById(store: AuthStoreSnapshot, userId: string) {
  return store.users.find((user) => user.id === userId);
}

function saveUser(store: AuthStoreSnapshot, user: StoredUser) {
  const index = store.users.findIndex((currentUser) => currentUser.id === user.id);

  if (index === -1) {
    store.users.push(user);
    return;
  }

  store.users[index] = user;
}

function removeExpiredChallenges(store: AuthStoreSnapshot) {
  const now = Date.now();
  store.otpChallenges = store.otpChallenges.filter((challenge) => new Date(challenge.expiresAt).getTime() >= now);
}

function createSessionResponse(store: AuthStoreSnapshot, user: StoredUser): AuthSuccessResponse {
  const session: AuthSession = {
    accessToken: createAccessToken(),
    tokenType: "Bearer",
    expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
  };

  store.sessions = store.sessions.filter((currentSession) => currentSession.userId !== user.id);
  store.sessions.push({
    token: session.accessToken,
    userId: user.id,
    expiresAt: session.expiresAt,
  });

  return {
    session,
    user: toAuthenticatedUser(user),
  };
}

function getValidSession(store: AuthStoreSnapshot, token: string) {
  const session = store.sessions.find((currentSession) => currentSession.token === token);

  if (!session) {
    throw new AuthApiError(401, "missing_session", "Authentication is required.");
  }

  if (new Date(session.expiresAt).getTime() < Date.now()) {
    store.sessions = store.sessions.filter((currentSession) => currentSession.token !== token);
    writeStore(store);
    throw new AuthApiError(401, "session_expired", "Session has expired.");
  }

  return session;
}

export const authApi = {
  async signUp(payload: LocalSignUpRequest) {
    const store = readStore();
    const name = payload.name.trim();
    const email = normalizeEmail(payload.email);
    const phone = normalizePhone(payload.phone);

    if (!name) {
      throw new AuthApiError(400, "invalid_name", "Name is required.");
    }

    if (!email) {
      throw new AuthApiError(400, "invalid_email", "Email is required.");
    }

    if (payload.password.trim().length < 8) {
      throw new AuthApiError(400, "weak_password", "Password must be at least 8 characters.");
    }

    if (getUserByEmail(store, email)) {
      throw new AuthApiError(409, "email_in_use", "An account with that email already exists.");
    }

    if (phone && getUserByPhone(store, phone)) {
      throw new AuthApiError(409, "phone_in_use", "An account with that phone number already exists.");
    }

    const timestamp = new Date().toISOString();
    const user: StoredUser = {
      id: createId(),
      name,
      email,
      phone,
      method: "local",
      phoneVerified: false,
      emailVerified: false,
      preferredLanguage: payload.preferredLanguage ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
      password: payload.password,
      linkedMethods: ["local"],
    };

    saveUser(store, user);
    const response = createSessionResponse(store, user);
    writeStore(store);
    return response;
  },
  async signIn(payload: LocalSignInRequest) {
    const store = readStore();
    const email = normalizeEmail(payload.email);

    if (!email || !payload.password) {
      throw new AuthApiError(400, "missing_credentials", "Email and password are required.");
    }

    const user = getUserByEmail(store, email);

    if (!user || user.password !== payload.password) {
      throw new AuthApiError(401, "invalid_credentials", "Email or password is incorrect.");
    }

    const nextUser: StoredUser = {
      ...user,
      method: "local",
      preferredLanguage: payload.preferredLanguage ?? user.preferredLanguage,
      updatedAt: new Date().toISOString(),
      linkedMethods: Array.from(new Set([...user.linkedMethods, "local"])),
    };

    saveUser(store, nextUser);
    const response = createSessionResponse(store, nextUser);
    writeStore(store);
    return response;
  },
  async signInWithSocial(payload: SocialAuthRequest) {
    const store = readStore();
    const normalizedEmail = normalizeEmail(payload.email);
    const displayName = payload.name?.trim() || getDefaultSocialName(payload.provider);
    const existingUser = normalizedEmail ? getUserByEmail(store, normalizedEmail) : undefined;
    const timestamp = new Date().toISOString();

    const user: StoredUser = existingUser
      ? {
          ...existingUser,
          name: displayName || existingUser.name,
          email: normalizedEmail ?? existingUser.email,
          method: payload.provider,
          emailVerified: existingUser.emailVerified || Boolean(normalizedEmail),
          preferredLanguage: payload.preferredLanguage ?? existingUser.preferredLanguage,
          updatedAt: timestamp,
          linkedMethods: Array.from(new Set([...existingUser.linkedMethods, payload.provider])),
        }
      : {
          id: createId(),
          name: displayName,
          email: normalizedEmail ?? `${payload.provider}.${createId()}@ananda.local`,
          method: payload.provider,
          phoneVerified: false,
          emailVerified: Boolean(normalizedEmail),
          preferredLanguage: payload.preferredLanguage ?? null,
          createdAt: timestamp,
          updatedAt: timestamp,
          linkedMethods: [payload.provider],
        };

    saveUser(store, user);
    const response = createSessionResponse(store, user);
    writeStore(store);
    return response;
  },
  async sendOtp(payload: SendOtpRequest) {
    const store = readStore();
    const phone = normalizePhone(payload.phone);

    if (!phone) {
      throw new AuthApiError(400, "invalid_phone", "Phone number is required.");
    }

    removeExpiredChallenges(store);

    const challengeId = createId();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();

    store.otpChallenges.push({
      id: challengeId,
      phone,
      code: DEV_OTP_CODE,
      name: payload.name?.trim() || undefined,
      preferredLanguage: payload.preferredLanguage ?? null,
      expiresAt,
    });

    writeStore(store);

    return {
      challengeId,
      deliveryDestination: maskPhone(phone),
      expiresAt,
      debugCode: DEV_OTP_CODE,
    } satisfies SendOtpResponse;
  },
  async verifyOtp(payload: VerifyOtpRequest) {
    const store = readStore();
    removeExpiredChallenges(store);

    const challenge = store.otpChallenges.find((currentChallenge) => currentChallenge.id === payload.challengeId);

    if (!challenge) {
      writeStore(store);
      throw new AuthApiError(404, "challenge_not_found", "OTP challenge was not found.");
    }

    if (payload.code.trim() !== challenge.code) {
      throw new AuthApiError(401, "invalid_code", "Verification code is incorrect.");
    }

    store.otpChallenges = store.otpChallenges.filter((currentChallenge) => currentChallenge.id !== challenge.id);

    const existingUser = getUserByPhone(store, challenge.phone);
    const timestamp = new Date().toISOString();
    const user: StoredUser = existingUser
      ? {
          ...existingUser,
          name: payload.name?.trim() || existingUser.name,
          method: "phone",
          phone: challenge.phone,
          phoneVerified: true,
          preferredLanguage: payload.preferredLanguage ?? challenge.preferredLanguage,
          updatedAt: timestamp,
          linkedMethods: Array.from(new Set([...existingUser.linkedMethods, "phone"])),
        }
      : {
          id: createId(),
          name: payload.name?.trim() || challenge.name || "Verified Member",
          phone: challenge.phone,
          method: "phone",
          phoneVerified: true,
          emailVerified: false,
          preferredLanguage: payload.preferredLanguage ?? challenge.preferredLanguage,
          createdAt: timestamp,
          updatedAt: timestamp,
          linkedMethods: ["phone"],
        };

    saveUser(store, user);
    const response = createSessionResponse(store, user);
    writeStore(store);
    return response;
  },
  async getCurrentUser(token: string) {
    const store = readStore();
    const session = getValidSession(store, token);
    const user = getUserById(store, session.userId);

    if (!user) {
      store.sessions = store.sessions.filter((currentSession) => currentSession.token !== token);
      writeStore(store);
      throw new AuthApiError(401, "invalid_session", "Session is not valid.");
    }

    return toAuthenticatedUser(user);
  },
  async updateProfile(token: string, payload: UpdateProfileRequest) {
    const store = readStore();
    const session = getValidSession(store, token);
    const user = getUserById(store, session.userId);

    if (!user) {
      throw new AuthApiError(401, "invalid_session", "Session is not valid.");
    }

    const nextName = payload.name?.trim();
    const nextEmail = payload.email === null ? undefined : normalizeEmail(payload.email);
    const nextPhone = payload.phone === null ? undefined : normalizePhone(payload.phone);

    if (nextName !== undefined && !nextName) {
      throw new AuthApiError(400, "invalid_name", "Name cannot be empty.");
    }

    if (nextEmail) {
      const userWithEmail = getUserByEmail(store, nextEmail);

      if (userWithEmail && userWithEmail.id !== user.id) {
        throw new AuthApiError(409, "email_in_use", "An account with that email already exists.");
      }
    }

    if (nextPhone) {
      const userWithPhone = getUserByPhone(store, nextPhone);

      if (userWithPhone && userWithPhone.id !== user.id) {
        throw new AuthApiError(409, "phone_in_use", "An account with that phone number already exists.");
      }
    }

    const nextUser: StoredUser = {
      ...user,
      name: nextName ?? user.name,
      email: payload.email === undefined ? user.email : nextEmail,
      phone: payload.phone === undefined ? user.phone : nextPhone,
      emailVerified: payload.email === undefined ? user.emailVerified : false,
      phoneVerified: payload.phone === undefined ? user.phoneVerified : false,
      preferredLanguage: payload.preferredLanguage ?? user.preferredLanguage,
      updatedAt: new Date().toISOString(),
    };

    saveUser(store, nextUser);
    writeStore(store);
    return toAuthenticatedUser(nextUser);
  },
  async signOut(token: string) {
    const store = readStore();
    store.sessions = store.sessions.filter((session) => session.token !== token);
    writeStore(store);

    return {
      success: true,
    } satisfies SignOutResponse;
  },
};

export function getStoredAccessToken() {
  if (typeof window === "undefined") {
    return memoryAccessToken;
  }

  try {
    return window.localStorage.getItem(AUTH_TOKEN_STORAGE_KEY) ?? memoryAccessToken;
  } catch {
    return memoryAccessToken;
  }
}

export function storeAccessToken(token: string) {
  memoryAccessToken = token;

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage write failures so the demo can still continue in memory.
  }
}

export function clearStoredAccessToken() {
  memoryAccessToken = null;

  if (typeof window === "undefined") {
    return;
  }

  try {
    window.localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage cleanup failures.
  }
}
