/**
 * Phase 2+ Supabase Authentication Architecture Placeholder
 *
 * Authentication is intentionally NOT implemented in Phase 1.
 * This module defines the future contract so layout, navigation, and role-based
 * route skeletons can reference consistent types without coupling to unimplemented auth.
 */

export type UserRole = "tourist" | "business" | "admin";

export interface AuthSessionPlaceholder {
  isAuthenticated: false;
  role: UserRole | null;
  provider: "supabase-pending";
}

export const PHASE1_AUTH_STATE: AuthSessionPlaceholder = {
  isAuthenticated: false,
  role: null,
  provider: "supabase-pending",
};
