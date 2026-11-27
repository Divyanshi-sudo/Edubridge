import type { AppState } from '../types';

// Blank initial state — all data comes from Supabase.
// No demo users, groups, bookings, or hardcoded content.
export const seedState: AppState = {
  users: [],
  groups: [],
  groupInvitations: [],
  bookings: [],
  guideAvailability: [],
  documents: [],
  papers: [],
  conferences: [],
  tasks: [],
  meetingMinutes: [],
  announcements: [],
  notifications: [],
};

export const demoCredentials: { email: string; password: string; role: string }[] = [];
