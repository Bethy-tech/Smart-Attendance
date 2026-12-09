/**
 * Placeholder Database schema type for Phase 0 client architecture.
 * Will be replaced with generated PostgreSQL types in Phase 1 once core migrations are authored.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: Record<
      string,
      {
        Row: Record<string, unknown>;
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
        Relationships: [];
      }
    >;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      attendance_status: "present" | "absent" | "excused" | "pending_correction";
      institution_role:
        | "institution_admin"
        | "department_admin"
        | "lecturer"
        | "student"
        | "event_organizer";
      membership_status: "pending_verification" | "active" | "suspended";
    };
  };
}
