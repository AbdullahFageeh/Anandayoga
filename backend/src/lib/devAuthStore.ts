import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import type {
  AppLanguage,
  AuthenticatedUser,
  AuthSuccessResponse,
  LocalSignInRequest,
  LocalSignUpRequest,
  SendOtpRequest,
  SendOtpResponse,
  SocialAuthMethod,
  SocialAuthRequest,
  UpdateProfileRequest,
  VerifyOtpRequest,
} from "../../../shared/contracts/auth.js";
import type { AuthMethod } from "../../../shared/data/types.js";

interface StoredUser {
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
  passwordHash?: string;
  linkedMethods: Set<AuthMethod>;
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

export class AuthStoreError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = "AuthStoreError";
    this.statusCode = statusCode;
    this.code = code;
  }
}

const SESSION_TTL_MS = 1000 * 60 * 60 * 24;
const OTP_TTL_MS = 1000 * 60 * 10;
const DEV_OTP_CODE = "2468";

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

function createPasswordHash(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, passwordHash: string) {
  const [salt, storedHash] = passwordHash.split(":");

  if (!salt || !storedHash) {
    return false;
  }

  const derivedHash = scryptSync(password, salt, 64);
  const storedHashBuffer = Buffer.from(storedHash, "hex");

  if (storedHashBuffer.length !== derivedHash.length) {
    return false;
  }

  return timingSafeEqual(derivedHash, storedHashBuffer);
}

export class DevAuthStore {
  private usersById = new Map<string, StoredUser>();
  private userIdsByEmail = new Map<string, string>();
  private userIdsByPhone = new Map<string, string>();
  private sessionsByToken = new Map<string, SessionRecord>();
  private otpChallengesById = new Map<string, OtpChallengeRecord>();

  signUpLocal(input: LocalSignUpRequest): AuthSuccessResponse {
    const name = input.name.trim();
    const email = normalizeEmail(input.email);
    const phone = normalizePhone(input.phone);

    if (!name) {
      throw new AuthStoreError(400, "invalid_name", "Name is required.");
    }

    if (!email) {
      throw new AuthStoreError(400, "invalid_email", "Email is required.");
    }

    if (input.password.trim().length < 8) {
      throw new AuthStoreError(400, "weak_password", "Password must be at least 8 characters.");
    }

    if (this.userIdsByEmail.has(email)) {
      throw new AuthStoreError(409, "email_in_use", "An account with that email already exists.");
    }

    if (phone && this.userIdsByPhone.has(phone)) {
      throw new AuthStoreError(409, "phone_in_use", "An account with that phone number already exists.");
    }

    const timestamp = new Date().toISOString();
    const user: StoredUser = {
      id: randomUUID(),
      name,
      email,
      phone,
      method: "local",
      phoneVerified: false,
      emailVerified: false,
      preferredLanguage: input.preferredLanguage ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
      passwordHash: createPasswordHash(input.password),
      linkedMethods: new Set<AuthMethod>(["local"]),
    };

    this.persistUser(user);
    return this.createSessionResponse(user);
  }

  signInLocal(input: LocalSignInRequest): AuthSuccessResponse {
    const email = normalizeEmail(input.email);

    if (!email || !input.password) {
      throw new AuthStoreError(400, "missing_credentials", "Email and password are required.");
    }

    const userId = this.userIdsByEmail.get(email);

    if (!userId) {
      throw new AuthStoreError(401, "invalid_credentials", "Email or password is incorrect.");
    }

    const user = this.usersById.get(userId);

    if (!user?.passwordHash || !verifyPassword(input.password, user.passwordHash)) {
      throw new AuthStoreError(401, "invalid_credentials", "Email or password is incorrect.");
    }

    user.method = "local";
    user.updatedAt = new Date().toISOString();

    if (input.preferredLanguage) {
      user.preferredLanguage = input.preferredLanguage;
    }

    return this.createSessionResponse(user);
  }

  signInWithSocial(input: SocialAuthRequest): AuthSuccessResponse {
    const provider = input.provider as SocialAuthMethod;
    const normalizedEmail = normalizeEmail(input.email);
    const displayName = input.name?.trim() || this.getDefaultSocialName(provider);
    let user = normalizedEmail ? this.getUserByEmail(normalizedEmail) : undefined;

    if (!user) {
      const timestamp = new Date().toISOString();
      user = {
        id: randomUUID(),
        name: displayName,
        email: normalizedEmail ?? `${provider}.${randomUUID()}@ananda.local`,
        method: provider,
        phoneVerified: false,
        emailVerified: Boolean(normalizedEmail),
        preferredLanguage: input.preferredLanguage ?? null,
        createdAt: timestamp,
        updatedAt: timestamp,
        linkedMethods: new Set<AuthMethod>([provider]),
      };
      this.persistUser(user);
    } else {
      user.method = provider;
      user.name = displayName || user.name;
      user.emailVerified = user.emailVerified || Boolean(normalizedEmail);
      user.preferredLanguage = input.preferredLanguage ?? user.preferredLanguage;
      user.updatedAt = new Date().toISOString();
      user.linkedMethods.add(provider);
      this.persistUser(user);
    }

    return this.createSessionResponse(user);
  }

  sendOtp(input: SendOtpRequest): SendOtpResponse {
    const phone = normalizePhone(input.phone);

    if (!phone) {
      throw new AuthStoreError(400, "invalid_phone", "Phone number is required.");
    }

    const challengeId = randomUUID();
    const expiresAt = new Date(Date.now() + OTP_TTL_MS).toISOString();
    const challenge: OtpChallengeRecord = {
      id: challengeId,
      phone,
      code: DEV_OTP_CODE,
      name: input.name?.trim() || undefined,
      preferredLanguage: input.preferredLanguage ?? null,
      expiresAt,
    };

    this.otpChallengesById.set(challengeId, challenge);

    return {
      challengeId,
      deliveryDestination: maskPhone(phone),
      expiresAt,
      ...(process.env.NODE_ENV === "production" ? {} : { debugCode: DEV_OTP_CODE }),
    };
  }

  verifyOtp(input: VerifyOtpRequest): AuthSuccessResponse {
    const challenge = this.otpChallengesById.get(input.challengeId);

    if (!challenge) {
      throw new AuthStoreError(404, "challenge_not_found", "OTP challenge was not found.");
    }

    if (new Date(challenge.expiresAt).getTime() < Date.now()) {
      this.otpChallengesById.delete(challenge.id);
      throw new AuthStoreError(410, "challenge_expired", "OTP challenge has expired.");
    }

    if (input.code.trim() !== challenge.code) {
      throw new AuthStoreError(401, "invalid_code", "Verification code is incorrect.");
    }

    this.otpChallengesById.delete(challenge.id);

    let user = this.getUserByPhone(challenge.phone);

    if (!user) {
      const timestamp = new Date().toISOString();
      user = {
        id: randomUUID(),
        name: input.name?.trim() || challenge.name || "Verified Member",
        phone: challenge.phone,
        method: "phone",
        phoneVerified: true,
        emailVerified: false,
        preferredLanguage: input.preferredLanguage ?? challenge.preferredLanguage,
        createdAt: timestamp,
        updatedAt: timestamp,
        linkedMethods: new Set<AuthMethod>(["phone"]),
      };
      this.persistUser(user);
    } else {
      user.method = "phone";
      user.phoneVerified = true;
      user.name = input.name?.trim() || user.name;
      user.preferredLanguage = input.preferredLanguage ?? user.preferredLanguage;
      user.updatedAt = new Date().toISOString();
      user.linkedMethods.add("phone");
      this.persistUser(user);
    }

    return this.createSessionResponse(user);
  }

  getCurrentUser(token: string) {
    const session = this.getValidSession(token);
    const user = this.usersById.get(session.userId);

    if (!user) {
      this.sessionsByToken.delete(token);
      throw new AuthStoreError(401, "invalid_session", "Session is not valid.");
    }

    return this.toAuthenticatedUser(user);
  }

  updateProfile(token: string, updates: UpdateProfileRequest) {
    const session = this.getValidSession(token);
    const user = this.usersById.get(session.userId);

    if (!user) {
      throw new AuthStoreError(401, "invalid_session", "Session is not valid.");
    }

    const nextName = updates.name?.trim();
    const nextEmail = updates.email === null ? undefined : normalizeEmail(updates.email);
    const nextPhone = updates.phone === null ? undefined : normalizePhone(updates.phone);

    if (nextName !== undefined && !nextName) {
      throw new AuthStoreError(400, "invalid_name", "Name cannot be empty.");
    }

    if (nextEmail && this.userIdsByEmail.get(nextEmail) && this.userIdsByEmail.get(nextEmail) !== user.id) {
      throw new AuthStoreError(409, "email_in_use", "An account with that email already exists.");
    }

    if (nextPhone && this.userIdsByPhone.get(nextPhone) && this.userIdsByPhone.get(nextPhone) !== user.id) {
      throw new AuthStoreError(409, "phone_in_use", "An account with that phone number already exists.");
    }

    if (user.email) {
      this.userIdsByEmail.delete(user.email);
    }

    if (user.phone) {
      this.userIdsByPhone.delete(user.phone);
    }

    if (nextName !== undefined) {
      user.name = nextName;
    }

    if (updates.email !== undefined) {
      user.email = nextEmail;
      user.emailVerified = false;
    }

    if (updates.phone !== undefined) {
      user.phone = nextPhone;
      user.phoneVerified = false;
    }

    if (updates.preferredLanguage !== undefined) {
      user.preferredLanguage = updates.preferredLanguage;
    }

    user.updatedAt = new Date().toISOString();
    this.persistUser(user);

    return this.toAuthenticatedUser(user);
  }

  signOut(token: string) {
    this.sessionsByToken.delete(token);
  }

  private persistUser(user: StoredUser) {
    this.usersById.set(user.id, user);

    if (user.email) {
      this.userIdsByEmail.set(user.email, user.id);
    }

    if (user.phone) {
      this.userIdsByPhone.set(user.phone, user.id);
    }
  }

  private createSessionResponse(user: StoredUser): AuthSuccessResponse {
    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

    this.sessionsByToken.set(token, {
      token,
      userId: user.id,
      expiresAt,
    });

    return {
      session: {
        accessToken: token,
        tokenType: "Bearer",
        expiresAt,
      },
      user: this.toAuthenticatedUser(user),
    };
  }

  private toAuthenticatedUser(user: StoredUser): AuthenticatedUser {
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

  private getValidSession(token: string) {
    const session = this.sessionsByToken.get(token);

    if (!session) {
      throw new AuthStoreError(401, "missing_session", "Authentication is required.");
    }

    if (new Date(session.expiresAt).getTime() < Date.now()) {
      this.sessionsByToken.delete(token);
      throw new AuthStoreError(401, "session_expired", "Session has expired.");
    }

    return session;
  }

  private getUserByEmail(email: string) {
    const userId = this.userIdsByEmail.get(email);
    return userId ? this.usersById.get(userId) : undefined;
  }

  private getUserByPhone(phone: string) {
    const userId = this.userIdsByPhone.get(phone);
    return userId ? this.usersById.get(userId) : undefined;
  }

  private getDefaultSocialName(provider: SocialAuthMethod) {
    switch (provider) {
      case "apple":
        return "Alya Member";
      case "facebook":
        return "Community Member";
      default:
        return "Ananda Member";
    }
  }
}

export const devAuthStore = new DevAuthStore();
