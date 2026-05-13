import type { AuthMethod } from "../data/types.js";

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

export interface ErrorResponse {
  error: string;
  message: string;
}
