export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type InstitutionStatus = "active" | "suspended" | "archived";
export type InstitutionRole =
  | "institution_admin"
  | "department_admin"
  | "lecturer"
  | "student"
  | "event_organizer";
export type MembershipStatus =
  | "pending_verification"
  | "active"
  | "suspended"
  | "rejected";
export type VerificationMethod = "roster_match" | "admin_approved" | "invite";
export type AttendanceStatus =
  | "present"
  | "absent"
  | "excused"
  | "pending_correction";
export type AttendanceMethod = "qr" | "manual" | "system_close";

type Rel = {
  foreignKeyName: string;
  columns: string[];
  isOneToOne?: boolean;
  referencedRelation: string;
  referencedColumns: string[];
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          email: string;
          full_name: string;
          avatar_url: string | null;
          is_super_admin: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          email: string;
          full_name: string;
          avatar_url?: string | null;
          is_super_admin?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          email?: string;
          full_name?: string;
          avatar_url?: string | null;
          is_super_admin?: boolean;
          updated_at?: string;
        };
        Relationships: Rel[];
      };
      institutions: {
        Row: {
          id: string;
          name: string;
          short_name: string;
          slug: string;
          country: string;
          city: string;
          allowed_email_domains: string[];
          status: InstitutionStatus;
          settings: Json;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          short_name: string;
          slug: string;
          country?: string;
          city?: string;
          allowed_email_domains?: string[];
          status?: InstitutionStatus;
          settings?: Json;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          short_name?: string;
          slug?: string;
          country?: string;
          city?: string;
          allowed_email_domains?: string[];
          status?: InstitutionStatus;
          settings?: Json;
        };
        Relationships: Rel[];
      };
      departments: {
        Row: {
          id: string;
          institution_id: string;
          code: string;
          name: string;
          description: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          code: string;
          name: string;
          description?: string | null;
        };
        Update: {
          code?: string;
          name?: string;
          description?: string | null;
        };
        Relationships: Rel[];
      };
      institution_memberships: {
        Row: {
          id: string;
          institution_id: string;
          user_id: string;
          department_id: string | null;
          institutional_id_number: string | null;
          role: InstitutionRole;
          status: MembershipStatus;
          verification_method: VerificationMethod | null;
          verification_note: string | null;
          verified_by: string | null;
          verified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          user_id: string;
          department_id?: string | null;
          institutional_id_number?: string | null;
          role: InstitutionRole;
          status?: MembershipStatus;
          verification_method?: VerificationMethod | null;
          verification_note?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
        };
        Update: {
          department_id?: string | null;
          institutional_id_number?: string | null;
          role?: InstitutionRole;
          status?: MembershipStatus;
          verification_method?: VerificationMethod | null;
          verification_note?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
        };
        Relationships: Rel[];
      };
      department_assignments: {
        Row: {
          id: string;
          institution_id: string;
          department_id: string;
          user_id: string;
          role: "department_admin" | "lecturer" | "student";
          created_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          department_id: string;
          user_id: string;
          role: "department_admin" | "lecturer" | "student";
        };
        Update: {
          role?: "department_admin" | "lecturer" | "student";
        };
        Relationships: Rel[];
      };
      institutional_roster_entries: {
        Row: {
          id: string;
          institution_id: string;
          department_id: string | null;
          institutional_id_number: string;
          email: string;
          full_name: string;
          intended_role: InstitutionRole;
          claimed_by_user_id: string | null;
          claimed_at: string | null;
          imported_by: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          department_id?: string | null;
          institutional_id_number: string;
          email: string;
          full_name: string;
          intended_role: InstitutionRole;
          claimed_by_user_id?: string | null;
          claimed_at?: string | null;
          imported_by?: string | null;
        };
        Update: {
          department_id?: string | null;
          email?: string;
          full_name?: string;
          intended_role?: InstitutionRole;
          claimed_by_user_id?: string | null;
          claimed_at?: string | null;
        };
        Relationships: Rel[];
      };
      academic_years: {
        Row: {
          id: string;
          institution_id: string;
          name: string;
          starts_on: string;
          ends_on: string;
          is_current: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          name: string;
          starts_on: string;
          ends_on: string;
          is_current?: boolean;
        };
        Update: {
          name?: string;
          starts_on?: string;
          ends_on?: string;
          is_current?: boolean;
        };
        Relationships: Rel[];
      };
      academic_terms: {
        Row: {
          id: string;
          institution_id: string;
          academic_year_id: string;
          name: string;
          term_number: number;
          starts_on: string;
          ends_on: string;
          is_current: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          academic_year_id: string;
          name: string;
          term_number: number;
          starts_on: string;
          ends_on: string;
          is_current?: boolean;
        };
        Update: {
          name?: string;
          term_number?: number;
          starts_on?: string;
          ends_on?: string;
          is_current?: boolean;
        };
        Relationships: Rel[];
      };
      sections: {
        Row: {
          id: string;
          institution_id: string;
          department_id: string;
          academic_year_id: string;
          name: string;
          year_of_study: number;
          program_type: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          department_id: string;
          academic_year_id: string;
          name: string;
          year_of_study: number;
          program_type?: string;
        };
        Update: {
          name?: string;
          year_of_study?: number;
          program_type?: string;
        };
        Relationships: Rel[];
      };
      courses: {
        Row: {
          id: string;
          institution_id: string;
          department_id: string;
          code: string;
          title: string;
          credit_hours: number;
          description: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          department_id: string;
          code: string;
          title: string;
          credit_hours?: number;
          description?: string | null;
          is_active?: boolean;
        };
        Update: {
          code?: string;
          title?: string;
          credit_hours?: number;
          description?: string | null;
          is_active?: boolean;
        };
        Relationships: Rel[];
      };
      course_offerings: {
        Row: {
          id: string;
          institution_id: string;
          department_id: string;
          course_id: string;
          academic_term_id: string;
          section_id: string;
          min_attendance_pct: number | null;
          status: "planned" | "active" | "completed" | "archived";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          department_id: string;
          course_id: string;
          academic_term_id: string;
          section_id: string;
          min_attendance_pct?: number | null;
          status?: "planned" | "active" | "completed" | "archived";
        };
        Update: {
          min_attendance_pct?: number | null;
          status?: "planned" | "active" | "completed" | "archived";
        };
        Relationships: Rel[];
      };
      class_schedules: {
        Row: {
          id: string;
          institution_id: string;
          course_offering_id: string;
          day_of_week: number;
          starts_at_time: string;
          ends_at_time: string;
          room_label: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          course_offering_id: string;
          day_of_week: number;
          starts_at_time: string;
          ends_at_time: string;
          room_label: string;
        };
        Update: {
          day_of_week?: number;
          starts_at_time?: string;
          ends_at_time?: string;
          room_label?: string;
        };
        Relationships: Rel[];
      };
      course_lecturers: {
        Row: {
          id: string;
          institution_id: string;
          course_offering_id: string;
          lecturer_user_id: string;
          is_primary: boolean;
          assigned_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          course_offering_id: string;
          lecturer_user_id: string;
          is_primary?: boolean;
        };
        Update: {
          is_primary?: boolean;
        };
        Relationships: Rel[];
      };
      enrollments: {
        Row: {
          id: string;
          institution_id: string;
          course_offering_id: string;
          student_user_id: string;
          status: "enrolled" | "dropped" | "completed";
          enrolled_at: string;
        };
        Insert: {
          id?: string;
          institution_id: string;
          course_offering_id: string;
          student_user_id: string;
          status?: "enrolled" | "dropped" | "completed";
        };
        Update: {
          status?: "enrolled" | "dropped" | "completed";
        };
        Relationships: Rel[];
      };
      organizations: {
        Row: {
          id: string;
          institution_id: string | null;
          name: string;
          slug: string;
          kind: "club" | "community" | "society" | "external";
          description: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id?: string | null;
          name: string;
          slug: string;
          kind?: "club" | "community" | "society" | "external";
          description?: string | null;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          kind?: "club" | "community" | "society" | "external";
          description?: string | null;
        };
        Relationships: Rel[];
      };
      organization_memberships: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: "organizer" | "member";
          status: "active" | "pending" | "suspended";
          joined_at: string;
        };
        Insert: {
          id?: string;
          organization_id: string;
          user_id: string;
          role?: "organizer" | "member";
          status?: "active" | "pending" | "suspended";
        };
        Update: {
          role?: "organizer" | "member";
          status?: "active" | "pending" | "suspended";
        };
        Relationships: Rel[];
      };
      events: {
        Row: {
          id: string;
          institution_id: string | null;
          organization_id: string | null;
          created_by: string;
          title: string;
          description: string | null;
          venue: string;
          starts_at: string;
          ends_at: string;
          eligibility_mode:
            | "open_authenticated"
            | "institution_members"
            | "organization_members"
            | "registered_only";
          status: "draft" | "published" | "cancelled" | "completed";
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id?: string | null;
          organization_id?: string | null;
          created_by: string;
          title: string;
          description?: string | null;
          venue: string;
          starts_at: string;
          ends_at: string;
          eligibility_mode?:
            | "open_authenticated"
            | "institution_members"
            | "organization_members"
            | "registered_only";
          status?: "draft" | "published" | "cancelled" | "completed";
        };
        Update: {
          title?: string;
          description?: string | null;
          venue?: string;
          starts_at?: string;
          ends_at?: string;
          eligibility_mode?:
            | "open_authenticated"
            | "institution_members"
            | "organization_members"
            | "registered_only";
          status?: "draft" | "published" | "cancelled" | "completed";
        };
        Relationships: Rel[];
      };
      event_registrations: {
        Row: {
          id: string;
          event_id: string;
          user_id: string;
          status: "registered" | "cancelled";
          registered_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          user_id: string;
          status?: "registered" | "cancelled";
        };
        Update: {
          status?: "registered" | "cancelled";
        };
        Relationships: Rel[];
      };
      attendance_sessions: {
        Row: {
          id: string;
          institution_id: string | null;
          course_offering_id: string | null;
          event_id: string | null;
          opened_by: string;
          title: string;
          status: "open" | "closed" | "cancelled";
          starts_at: string;
          closes_at: string;
          closed_at: string | null;
          qr_rotation_seconds: number;
          require_pin: boolean;
          require_geofence: boolean;
          geofence_lat: number | null;
          geofence_lng: number | null;
          geofence_radius_meters: number | null;
          snapshot_taken_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          institution_id?: string | null;
          course_offering_id?: string | null;
          event_id?: string | null;
          opened_by: string;
          title: string;
          status?: "open" | "closed" | "cancelled";
          starts_at?: string;
          closes_at: string;
          qr_rotation_seconds?: number;
          require_pin?: boolean;
          require_geofence?: boolean;
          geofence_lat?: number | null;
          geofence_lng?: number | null;
          geofence_radius_meters?: number | null;
        };
        Update: {
          status?: "open" | "closed" | "cancelled";
          closes_at?: string;
          closed_at?: string | null;
        };
        Relationships: Rel[];
      };
      attendance_session_secrets: {
        Row: {
          session_id: string;
          current_token_hash: string | null;
          previous_token_hash: string | null;
          token_rotated_at: string | null;
          room_pin_code: string | null;
          updated_at: string;
        };
        Insert: {
          session_id: string;
          current_token_hash?: string | null;
          previous_token_hash?: string | null;
          token_rotated_at?: string | null;
          room_pin_code?: string | null;
        };
        Update: {
          current_token_hash?: string | null;
          previous_token_hash?: string | null;
          token_rotated_at?: string | null;
          room_pin_code?: string | null;
        };
        Relationships: Rel[];
      };
      attendance_session_participants: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          eligibility_source:
            | "course_enrollment"
            | "event_registration"
            | "organization_membership"
            | "walk_in";
          snapshot_created_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id: string;
          eligibility_source:
            | "course_enrollment"
            | "event_registration"
            | "organization_membership"
            | "walk_in";
        };
        Update: Record<string, never>;
        Relationships: Rel[];
      };
      attendance_records: {
        Row: {
          id: string;
          session_id: string;
          institution_id: string | null;
          user_id: string;
          status: AttendanceStatus;
          method: AttendanceMethod;
          recorded_by: string | null;
          recorded_at: string;
          manual_reason: string | null;
          anomaly_flags: Json;
          anomaly_resolution: "cleared" | "confirmed_issue" | null;
          anomaly_reviewed_by: string | null;
          anomaly_reviewed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          session_id: string;
          institution_id?: string | null;
          user_id: string;
          status: AttendanceStatus;
          method: AttendanceMethod;
          recorded_by?: string | null;
          recorded_at?: string;
          manual_reason?: string | null;
          anomaly_flags?: Json;
        };
        Update: {
          status?: AttendanceStatus;
          method?: AttendanceMethod;
          recorded_by?: string | null;
          manual_reason?: string | null;
          anomaly_resolution?: "cleared" | "confirmed_issue" | null;
          anomaly_reviewed_by?: string | null;
          anomaly_reviewed_at?: string | null;
        };
        Relationships: Rel[];
      };
      correction_requests: {
        Row: {
          id: string;
          attendance_record_id: string;
          session_id: string;
          institution_id: string | null;
          student_user_id: string;
          previous_status: AttendanceStatus;
          requested_status: "present" | "excused";
          reason: string;
          evidence_note: string | null;
          status: "pending" | "approved" | "rejected";
          reviewed_by: string | null;
          reviewed_at: string | null;
          review_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          attendance_record_id: string;
          session_id: string;
          institution_id?: string | null;
          student_user_id: string;
          previous_status: AttendanceStatus;
          requested_status: "present" | "excused";
          reason: string;
          evidence_note?: string | null;
        };
        Update: {
          status?: "pending" | "approved" | "rejected";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          review_note?: string | null;
        };
        Relationships: Rel[];
      };
      attendance_audit_logs: {
        Row: {
          id: string;
          institution_id: string | null;
          session_id: string | null;
          attendance_record_id: string | null;
          actor_user_id: string | null;
          action: string;
          previous_status: AttendanceStatus | null;
          new_status: AttendanceStatus | null;
          reason: string | null;
          metadata: Json;
          created_at: string;
        };
        Insert: {
          id?: string;
          institution_id?: string | null;
          session_id?: string | null;
          attendance_record_id?: string | null;
          actor_user_id?: string | null;
          action: string;
          previous_status?: AttendanceStatus | null;
          new_status?: AttendanceStatus | null;
          reason?: string | null;
          metadata?: Json;
        };
        Update: Record<string, never>;
        Relationships: Rel[];
      };
      user_notifications: {
        Row: {
          id: string;
          user_id: string;
          institution_id: string | null;
          category:
            | "attendance_recorded"
            | "session_opened"
            | "threshold_warning"
            | "correction_reviewed"
            | "event_update"
            | "verification_status";
          title: string;
          body: string;
          action_url: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          institution_id?: string | null;
          category:
            | "attendance_recorded"
            | "session_opened"
            | "threshold_warning"
            | "correction_reviewed"
            | "event_update"
            | "verification_status";
          title: string;
          body: string;
          action_url?: string | null;
        };
        Update: {
          read_at?: string | null;
        };
        Relationships: Rel[];
      };
    };
    Views: Record<string, never>;
    Functions: {
      ensure_my_profile: {
        Args: Record<string, never>;
        Returns: Json;
      };
      claim_institutional_onboarding: {
        Args: {
          p_institution_id: string;
          p_institutional_id_number: string;
          p_intended_role: InstitutionRole;
          p_department_id?: string | null;
          p_note?: string | null;
        };
        Returns: Json;
      };
      open_attendance_session: {
        Args: {
          p_course_offering_id: string | null;
          p_event_id: string | null;
          p_title: string;
          p_window_minutes: number;
          p_qr_rotation_seconds: number;
          p_initial_token_hash: string;
          p_require_pin?: boolean;
          p_room_pin_code?: string | null;
          p_require_geofence?: boolean;
          p_geofence_lat?: number | null;
          p_geofence_lng?: number | null;
          p_geofence_radius_meters?: number | null;
        };
        Returns: string;
      };
      rotate_session_qr_token: {
        Args: {
          p_session_id: string;
          p_new_token_hash: string;
        };
        Returns: string;
      };
      submit_qr_attendance: {
        Args: {
          p_session_id: string;
          p_token_hash: string;
          p_pin_code?: string | null;
          p_anomaly_flags?: Json;
        };
        Returns: Json;
      };
      close_attendance_session: {
        Args: {
          p_session_id: string;
        };
        Returns: Json;
      };
      mark_manual_attendance: {
        Args: {
          p_session_id: string;
          p_student_user_id: string;
          p_status: AttendanceStatus;
          p_reason: string;
        };
        Returns: string;
      };
      review_correction_request: {
        Args: {
          p_request_id: string;
          p_decision: "approved" | "rejected";
          p_review_note?: string | null;
        };
        Returns: Json;
      };
      submit_correction_request: {
        Args: {
          p_attendance_record_id: string;
          p_requested_status: "present" | "excused";
          p_reason: string;
          p_evidence_note?: string | null;
        };
        Returns: string;
      };
    };
    Enums: {
      institution_status: InstitutionStatus;
      institution_role: InstitutionRole;
      membership_status: MembershipStatus;
      verification_method: VerificationMethod;
      attendance_status: AttendanceStatus;
      attendance_method: AttendanceMethod;
    };
  };
};
