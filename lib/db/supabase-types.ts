// TEMPORARY (Neon migration, ticket 82): the old Supabase-generated types, kept only for the auth modules that tickets 83
// and 84 replace. Deleted in ticket 87. Do not import from new code.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      audit_events: {
        Row: {
          action: string
          actor: string
          at: string
          db_role: string
          details: NonNullable<Json>
          id: number
          subject_user: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor: string
          at?: string
          db_role?: string
          details?: NonNullable<Json>
          id?: never
          subject_user?: string | null
        }
        Update: {
          action?: string
          actor?: string
          at?: string
          db_role?: string
          details?: NonNullable<Json>
          id?: never
          subject_user?: string | null
        }
        Relationships: []
      }
      consents: {
        Row: {
          email: string
          given_at: string
          id: string
          purpose: string
          submission_id: string
        }
        ComputedFields: never
        Insert: {
          email: string
          given_at?: string
          id?: string
          purpose: string
          submission_id: string
        }
        Update: {
          email?: string
          given_at?: string
          id?: string
          purpose?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consents_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      coverage_areas: {
        Row: {
          boundary: unknown
          country: string
          source_id: string
        }
        ComputedFields: never
        Insert: {
          boundary: unknown
          country: string
          source_id: string
        }
        Update: {
          boundary?: unknown
          country?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coverage_areas_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      nomination_requests: {
        Row: {
          key_hash: string
          requested_at: string
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          requested_at?: string
        }
        Update: {
          key_hash?: string
          requested_at?: string
        }
        Relationships: []
      }
      places: {
        Row: {
          aliases: string[]
          country: string
          id: string
          land_area_km2: number
          municipality: string
          name_de: string | null
          name_en: string
          name_fr: string | null
          name_nl: string | null
          postal_codes: string[]
          province: string | null
          reference_point: unknown
          region: string | null
          slug: string
          source_id: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          country: string
          id?: string
          land_area_km2: number
          municipality: string
          name_de?: string | null
          name_en: string
          name_fr?: string | null
          name_nl?: string | null
          postal_codes?: string[]
          province?: string | null
          reference_point: unknown
          region?: string | null
          slug: string
          source_id: string
        }
        Update: {
          aliases?: string[]
          country?: string
          id?: string
          land_area_km2?: number
          municipality?: string
          name_de?: string | null
          name_en?: string
          name_fr?: string | null
          name_nl?: string | null
          postal_codes?: string[]
          province?: string | null
          reference_point?: unknown
          region?: string | null
          slug?: string
          source_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "places_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
        ]
      }
      role_assignments: {
        Row: {
          granted_at: string
          granted_by: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      shop_capabilities: {
        Row: {
          confirmed_at: string
          evidence_level: Database["public"]["Enums"]["evidence_level"]
          provision: Database["public"]["Enums"]["provision"]
          shop_id: string
          source_id: string | null
          term_id: string
        }
        ComputedFields: never
        Insert: {
          confirmed_at: string
          evidence_level: Database["public"]["Enums"]["evidence_level"]
          provision: Database["public"]["Enums"]["provision"]
          shop_id: string
          source_id?: string | null
          term_id: string
        }
        Update: {
          confirmed_at?: string
          evidence_level?: Database["public"]["Enums"]["evidence_level"]
          provision?: Database["public"]["Enums"]["provision"]
          shop_id?: string
          source_id?: string | null
          term_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_capabilities_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "public_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_capabilities_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_ranking_source"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_capabilities_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_capabilities_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_capabilities_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "taxonomy_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_memberships: {
        Row: {
          granted_at: string
          granted_by: string
          shop_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          granted_at?: string
          granted_by: string
          shop_id: string
          user_id: string
        }
        Update: {
          granted_at?: string
          granted_by?: string
          shop_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_memberships_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "public_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_memberships_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_ranking_source"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_memberships_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
        ]
      }
      shops: {
        Row: {
          catalogue_number: number | null
          claim_status: Database["public"]["Enums"]["claim_status"]
          claimed_at: string | null
          contact_permission_on: string | null
          contact_source: Database["public"]["Enums"]["source_type"] | null
          created_at: string
          description: string | null
          id: string
          is_demo: boolean
          last_checked_at: string | null
          last_owner_update_at: string | null
          listing_status: Database["public"]["Enums"]["listing_status"]
          location: unknown
          location_precision: Database["public"]["Enums"]["location_precision"]
          name: string
          place_id: string
          postal_code: string | null
          public_email: string | null
          public_phone: string | null
          slug: string
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          catalogue_number?: number | null
          claim_status?: Database["public"]["Enums"]["claim_status"]
          claimed_at?: string | null
          contact_permission_on?: string | null
          contact_source?: Database["public"]["Enums"]["source_type"] | null
          created_at?: string
          description?: string | null
          id?: string
          is_demo?: boolean
          last_checked_at?: string | null
          last_owner_update_at?: string | null
          listing_status?: Database["public"]["Enums"]["listing_status"]
          location?: unknown
          location_precision: Database["public"]["Enums"]["location_precision"]
          name: string
          place_id: string
          postal_code?: string | null
          public_email?: string | null
          public_phone?: string | null
          slug: string
          updated_at?: string
          website?: string | null
        }
        Update: {
          catalogue_number?: number | null
          claim_status?: Database["public"]["Enums"]["claim_status"]
          claimed_at?: string | null
          contact_permission_on?: string | null
          contact_source?: Database["public"]["Enums"]["source_type"] | null
          created_at?: string
          description?: string | null
          id?: string
          is_demo?: boolean
          last_checked_at?: string | null
          last_owner_update_at?: string | null
          listing_status?: Database["public"]["Enums"]["listing_status"]
          location?: unknown
          location_precision?: Database["public"]["Enums"]["location_precision"]
          name?: string
          place_id?: string
          postal_code?: string | null
          public_email?: string | null
          public_phone?: string | null
          slug?: string
          updated_at?: string
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shops_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
      sign_in_requests: {
        Row: {
          key_hash: string
          requested_at: string
        }
        ComputedFields: never
        Insert: {
          key_hash: string
          requested_at?: string
        }
        Update: {
          key_hash?: string
          requested_at?: string
        }
        Relationships: []
      }
      sources: {
        Row: {
          attribution: string | null
          captured_at: string
          id: string
          license: string
          name: string
          origin_url: string | null
          source_type: Database["public"]["Enums"]["source_type"]
          version: string | null
        }
        ComputedFields: never
        Insert: {
          attribution?: string | null
          captured_at?: string
          id?: string
          license: string
          name: string
          origin_url?: string | null
          source_type: Database["public"]["Enums"]["source_type"]
          version?: string | null
        }
        Update: {
          attribution?: string | null
          captured_at?: string
          id?: string
          license?: string
          name?: string
          origin_url?: string | null
          source_type?: Database["public"]["Enums"]["source_type"]
          version?: string | null
        }
        Relationships: []
      }
      staff_enrolment_codes: {
        Row: {
          code_hash: string
          created_at: string
          created_by: string
          expires_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code_hash: string
          created_at?: string
          created_by: string
          expires_at: string
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          created_by?: string
          expires_at?: string
          user_id?: string
        }
        Relationships: []
      }
      staff_factors: {
        Row: {
          factor_id: string
          registered_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          factor_id: string
          registered_at?: string
          user_id: string
        }
        Update: {
          factor_id?: string
          registered_at?: string
          user_id?: string
        }
        Relationships: []
      }
      submissions: {
        Row: {
          context: string | null
          created_at: string
          hinted_shop_id: string | null
          id: string
          identification: string | null
          name_key: string
          place_id: string
          possible_duplicate_of: string | null
          shop_name: string
          status: Database["public"]["Enums"]["submission_status"]
          website: string | null
        }
        ComputedFields: never
        Insert: {
          context?: string | null
          created_at?: string
          hinted_shop_id?: string | null
          id?: string
          identification?: string | null
          name_key: string
          place_id: string
          possible_duplicate_of?: string | null
          shop_name: string
          status?: Database["public"]["Enums"]["submission_status"]
          website?: string | null
        }
        Update: {
          context?: string | null
          created_at?: string
          hinted_shop_id?: string | null
          id?: string
          identification?: string | null
          name_key?: string
          place_id?: string
          possible_duplicate_of?: string | null
          shop_name?: string
          status?: Database["public"]["Enums"]["submission_status"]
          website?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_hinted_shop_id_fkey"
            columns: ["hinted_shop_id"]
            isOneToOne: false
            referencedRelation: "public_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_hinted_shop_id_fkey"
            columns: ["hinted_shop_id"]
            isOneToOne: false
            referencedRelation: "shop_ranking_source"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_hinted_shop_id_fkey"
            columns: ["hinted_shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_possible_duplicate_of_fkey"
            columns: ["possible_duplicate_of"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      taxonomy_groups: {
        Row: {
          id: string
          kind: Database["public"]["Enums"]["taxonomy_kind"]
          label: string
        }
        ComputedFields: never
        Insert: {
          id: string
          kind: Database["public"]["Enums"]["taxonomy_kind"]
          label: string
        }
        Update: {
          id?: string
          kind?: Database["public"]["Enums"]["taxonomy_kind"]
          label?: string
        }
        Relationships: []
      }
      taxonomy_terms: {
        Row: {
          active: boolean
          aliases_fr: string[]
          aliases_nl: string[]
          definition: string
          group_id: string | null
          id: string
          kind: Database["public"]["Enums"]["taxonomy_kind"]
          label: string
          sort: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          aliases_fr?: string[]
          aliases_nl?: string[]
          definition?: string
          group_id?: string | null
          id: string
          kind: Database["public"]["Enums"]["taxonomy_kind"]
          label: string
          sort?: number
        }
        Update: {
          active?: boolean
          aliases_fr?: string[]
          aliases_nl?: string[]
          definition?: string
          group_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["taxonomy_kind"]
          label?: string
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "taxonomy_terms_group_id_kind_fkey"
            columns: ["group_id", "kind"]
            isOneToOne: false
            referencedRelation: "taxonomy_groups"
            referencedColumns: ["id", "kind"]
          },
        ]
      }
    }
    Views: {
      public_shop_capabilities: {
        Row: {
          confirmed_at: string
          evidence_level: Database["public"]["Enums"]["evidence_level"]
          kind: Database["public"]["Enums"]["taxonomy_kind"]
          label: string
          provision: Database["public"]["Enums"]["provision"]
          shop_id: string
          sort: number
          source_name: string | null
          term_id: string
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "shop_capabilities_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "public_shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_capabilities_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shop_ranking_source"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_capabilities_shop_id_fkey"
            columns: ["shop_id"]
            isOneToOne: false
            referencedRelation: "shops"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_capabilities_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "taxonomy_terms"
            referencedColumns: ["id"]
          },
        ]
      }
      public_shops: {
        Row: {
          catalogue_number: number | null
          claim_status: Database["public"]["Enums"]["claim_status"]
          claimed_at: string | null
          country: string
          description: string | null
          id: string
          is_demo: boolean
          last_checked_at: string | null
          last_owner_update_at: string | null
          location_precision: Database["public"]["Enums"]["location_precision"]
          name: string
          place_name: string
          place_slug: string
          postal_code: string | null
          public_email: string | null
          public_phone: string | null
          slug: string
          website: string | null
        }
        ComputedFields: never
        Relationships: []
      }
      shop_ranking_source: {
        Row: {
          id: string
          location_precision: Database["public"]["Enums"]["location_precision"]
          name: string
          place_id: string
          published_point: unknown
        }
        ComputedFields: never
        Insert: {
          id?: string | null
          location_precision?: Database["public"]["Enums"]["location_precision"] | null
          name?: string | null
          place_id?: string | null
          published_point?: never
        }
        Update: {
          id?: string | null
          location_precision?: Database["public"]["Enums"]["location_precision"] | null
          name?: string | null
          place_id?: string | null
          published_point?: never
        }
        Relationships: [
          {
            foreignKeyName: "shops_place_id_fkey"
            columns: ["place_id"]
            isOneToOne: false
            referencedRelation: "places"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      discard_auth_email: { Args: { event: Json }; Returns: Json }
      expected_distance_factor: { Args: { u: number }; Returns: number }
      ranking_distance_m: {
        Args: {
          anchor: unknown
          land_area_km2: number
          listing_precision: Database["public"]["Enums"]["location_precision"]
          published_point: unknown
          reference_point: unknown
        }
        Returns: number
      }
      register_staff_factor: {
        Args: { account: string; factor: string; setup_code: string }
        Returns: boolean
      }
      search_shops: {
        Args: { place_slug: string; result_limit?: number }
        Returns: {
          distance_m: number
          id: string
          total: number
        }[]
      }
      setup_code_hash: { Args: { code: string }; Returns: string }
      setup_code_valid: { Args: { account: string; setup_code: string }; Returns: boolean }
      take_nomination_slot: { Args: { key: string }; Returns: number }
      take_sign_in_slot: { Args: { email_key: string; ip_key: string }; Returns: number }
    }
    Enums: {
      app_role: "editor" | "admin"
      claim_status: "unclaimed" | "approved"
      evidence_level: "imported" | "owner_declared" | "editor_verified"
      listing_status: "draft" | "pending" | "published" | "suppressed" | "archived"
      location_precision: "exact" | "city" | "hidden"
      provision: "in_house" | "outsourced" | "unknown"
      source_type: "osm" | "shop_website" | "self_report" | "manual" | "other"
      submission_status: "pending" | "approved" | "rejected"
      taxonomy_kind: "process" | "product" | "finishing" | "client_type"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      app_role: ["editor", "admin"],
      claim_status: ["unclaimed", "approved"],
      evidence_level: ["imported", "owner_declared", "editor_verified"],
      listing_status: ["draft", "pending", "published", "suppressed", "archived"],
      location_precision: ["exact", "city", "hidden"],
      provision: ["in_house", "outsourced", "unknown"],
      source_type: ["osm", "shop_website", "self_report", "manual", "other"],
      submission_status: ["pending", "approved", "rejected"],
      taxonomy_kind: ["process", "product", "finishing", "client_type"],
    },
  },
} as const
