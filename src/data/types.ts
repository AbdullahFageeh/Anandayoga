export interface Instructor {
  id: string;
  name: string;
  nameAr: string;
  title: string;
  bio: string;
  specialties: string[];
  avatar: string;
}

export type ClassCategory =
  | "hatha"
  | "sivananda"
  | "yin"
  | "vinyasa"
  | "pranayama"
  | "meditation"
  | "sound-healing"
  | "flexibility"
  | "private";

export type DifficultyLevel = "beginner" | "intermediate" | "advanced" | "all";

export interface YogaClass {
  id: string;
  name: string;
  nameAr: string;
  category: ClassCategory;
  description: string;
  duration: number; // minutes
  difficulty: DifficultyLevel;
  maxCapacity: number;
  price: number; // SAR
  color: string;
}

export interface ScheduledSession {
  id: string;
  classId: string;
  instructorId: string;
  date: string; // ISO date
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  enrolled: number;
  waitlist: number;
  status: "open" | "full" | "waitlist" | "cancelled";
}

export interface MembershipPackage {
  id: string;
  name: string;
  nameAr: string;
  sessionsIncluded: number | "unlimited";
  validDays: number;
  price: number;
  popular?: boolean;
  perks: string[];
}

export interface Testimonial {
  id: string;
  author: string;
  rating: number;
  text: string;
  date: string;
}

export interface Workshop {
  id: string;
  title: string;
  titleAr: string;
  description: string;
  date: string;
  durationDays: number;
  price: number;
  location: string;
  spotsLeft: number;
  totalSpots: number;
  image: string;
}

export interface StudioInfo {
  name: string;
  nameAr: string;
  tagline: string;
  taglineAr: string;
  address: string;
  addressAr: string;
  phone: string;
  email: string;
  instagram: string;
  rating: number;
  totalReviews: number;
}

export interface DashboardMetrics {
  todayClasses: number;
  todayEnrolled: number;
  todayCapacity: number;
  weekRevenue: number;
  activeMembers: number;
  waitlistTotal: number;
}

export type AuthMethod = "local" | "google" | "apple" | "facebook" | "phone";

export interface AuthUser {
  name: string;
  email?: string;
  phone?: string;
  method: AuthMethod;
  phoneVerified: boolean;
}

export interface Booking {
  id: string;
  sessionId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  status: "confirmed" | "waitlisted" | "cancelled";
  bookedAt: string;
}
