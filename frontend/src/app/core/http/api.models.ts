export type AccountStatus = 'ACTIVE' | 'PENDING_DELETION' | 'DELETING' | 'DELETED';
export interface SessionTokens {
  accessToken: string;
  expiresIn: number;
  status: AccountStatus;
}
export interface Province {
  code: string;
  name: string;
}
export interface PublicProfile {
  id: string;
  username: string | null;
  displayName: string;
  bio: string | null;
  province: Province | null;
  avatarUrl: string | null;
  followers: number;
  following: number;
}
export interface PrivateProfile extends PublicProfile {
  username: string;
  email: string | null;
  emailVerifiedAt: string | null;
  phone: string | null;
  phoneVerifiedAt: string | null;
  status: AccountStatus;
  isAdmin: boolean;
  deletionRequestedAt: string | null;
  usernameChangedAt: string | null;
}
export interface ProfilePage {
  data: PublicProfile[];
  pagination: { nextCursor: string | null };
}
export interface AuthSession {
  id: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string | null;
  current: boolean;
}
export type OtpPurpose =
  | 'REGISTER_PHONE'
  | 'LOGIN_PHONE'
  | 'CHANGE_PHONE'
  | 'VERIFY_EMAIL'
  | 'RESET_PASSWORD'
  | 'REAUTH_PHONE';
export type SensitiveOperation =
  'CHANGE_PASSWORD' | 'CHANGE_EMAIL' | 'CHANGE_PHONE' | 'DELETE_ACCOUNT';
export interface OtpAccepted {
  challengeId: string;
  expiresIn: number;
}
export interface OtpProof {
  challengeId: string;
  code: string;
}
export interface ContactChange extends OtpProof {
  destination: string;
  reauthProof: string;
}
export interface Registration extends OtpProof {
  username: string;
  password: string;
  phone: string;
  provinceCode: string;
  email?: string;
}
export interface ProfilePatch {
  displayName?: string;
  bio?: string | null;
  provinceCode?: string;
}
export interface PublicConfig {
  maxImages: number;
  maxVideos: number;
  maxImageSizeMb: number;
  maxVideoSizeMb: number;
  maxVideoDurationSec: number;
}
export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  maxImages: 3,
  maxVideos: 1,
  maxImageSizeMb: 5,
  maxVideoSizeMb: 10,
  maxVideoDurationSec: 30,
};
export interface SystemSettingEntry {
  key: string;
  value: string;
  valueType: 'number' | 'boolean' | 'string';
  description: string;
  updatedAt: string;
}
export interface AdminSystemSettings {
  settings: SystemSettingEntry[];
  limits: PublicConfig;
  defaults: PublicConfig;
}
export type ThemePreference = 'light' | 'dark' | 'system';
export interface UserSettings {
  theme: ThemePreference;
  language: string;
  notifyEmail: boolean;
  notifyChat: boolean;
}
export type UserSettingsPatch = Partial<UserSettings>;
