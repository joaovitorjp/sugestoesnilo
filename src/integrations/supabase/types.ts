export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      branches: {
        Row: {
          code: string
          created_at: string
          id: string
          name: string
          sort_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code?: string
          created_at?: string
          id?: string
          name: string
          sort_order?: number
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          name?: string
          sort_order?: number
          user_id?: string
        }
        Relationships: []
      }
      round_branch_links: {
        Row: {
          branch_code: string
          branch_id: string
          branch_name: string
          closed_at: string | null
          created_at: string
          id: string
          respondent_name: string
          round_id: string
          signature: Json | null
          submitted_at: string | null
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_code?: string
          branch_id: string
          branch_name: string
          closed_at?: string | null
          created_at?: string
          id?: string
          respondent_name?: string
          round_id: string
          signature?: Json | null
          submitted_at?: string | null
          token?: string
          user_id: string
        }
        Update: {
          branch_code?: string
          branch_id?: string
          branch_name?: string
          closed_at?: string | null
          created_at?: string
          id?: string
          respondent_name?: string
          round_id?: string
          signature?: Json | null
          submitted_at?: string | null
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_branch_links_branch_id_fkey"
            columns: ["branch_id"]
            isOneToOne: false
            referencedRelation: "branches"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_branch_links_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "suggestion_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_items: {
        Row: {
          code: string
          created_at: string
          id: string
          image_url: string
          name: string
          nilo_code: string
          price_checked_at: string | null
          price_lock_cheaper_cost: number | null
          price_lock_cheaper_supplier: string
          price_lock_item_cost: number | null
          price_lock_message: string
          price_locked: boolean
          price_unlocked_at: string | null
          product_id: string | null
          round_id: string
          sort_order: number
          supplier_code: string
          user_id: string
          weight: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          image_url?: string
          name: string
          nilo_code?: string
          price_checked_at?: string | null
          price_lock_cheaper_cost?: number | null
          price_lock_cheaper_supplier?: string
          price_lock_item_cost?: number | null
          price_lock_message?: string
          price_locked?: boolean
          price_unlocked_at?: string | null
          product_id?: string | null
          round_id: string
          sort_order?: number
          supplier_code?: string
          user_id: string
          weight?: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          image_url?: string
          name?: string
          nilo_code?: string
          price_checked_at?: string | null
          price_lock_cheaper_cost?: number | null
          price_lock_cheaper_supplier?: string
          price_lock_item_cost?: number | null
          price_lock_message?: string
          price_locked?: boolean
          price_unlocked_at?: string | null
          product_id?: string | null
          round_id?: string
          sort_order?: number
          supplier_code?: string
          user_id?: string
          weight?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "supplier_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_items_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "suggestion_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      round_responses: {
        Row: {
          branch_link_id: string
          id: string
          quantity: number
          round_id: string
          round_item_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          branch_link_id: string
          id?: string
          quantity?: number
          round_id: string
          round_item_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          branch_link_id?: string
          id?: string
          quantity?: number
          round_id?: string
          round_item_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "round_responses_branch_link_id_fkey"
            columns: ["branch_link_id"]
            isOneToOne: false
            referencedRelation: "round_branch_links"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_responses_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "suggestion_rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "round_responses_round_item_id_fkey"
            columns: ["round_item_id"]
            isOneToOne: false
            referencedRelation: "round_items"
            referencedColumns: ["id"]
          },
        ]
      }
      suggestion_rounds: {
        Row: {
          closed_at: string | null
          created_at: string
          id: string
          status: string
          supplier_id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          closed_at?: string | null
          created_at?: string
          id?: string
          status?: string
          supplier_id: string
          title: string
          user_id: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          id?: string
          status?: string
          supplier_id?: string
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "suggestion_rounds_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_price_links: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          last_submitted_at: string | null
          respondent_name: string
          supplier_id: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_submitted_at?: string | null
          respondent_name?: string
          supplier_id: string
          token?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          last_submitted_at?: string | null
          respondent_name?: string
          supplier_id?: string
          token?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_price_links_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: true
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_products: {
        Row: {
          code: string
          cost: number | null
          cost_updated_at: string | null
          created_at: string
          id: string
          image_url: string
          name: string
          nilo_code: string
          sort_order: number
          supplier_code: string
          supplier_id: string
          user_id: string
          weight: string
        }
        ComputedFields: never
        Insert: {
          code: string
          cost?: number | null
          cost_updated_at?: string | null
          created_at?: string
          id?: string
          image_url?: string
          name: string
          nilo_code?: string
          sort_order?: number
          supplier_code?: string
          supplier_id: string
          user_id: string
          weight?: string
        }
        Update: {
          code?: string
          cost?: number | null
          cost_updated_at?: string | null
          created_at?: string
          id?: string
          image_url?: string
          name?: string
          nilo_code?: string
          sort_order?: number
          supplier_code?: string
          supplier_id?: string
          user_id?: string
          weight?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          created_at: string
          id: string
          name: string
          rep_name: string
          user_id: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          rep_name?: string
          user_id: string
          whatsapp?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          rep_name?: string
          user_id?: string
          whatsapp?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_branch_form: { Args: { p_token: string }; Returns: Json }
      get_supplier_price_form: { Args: { p_token: string }; Returns: Json }
      submit_branch_form:
        | {
            Args: {
              p_quantities: Json
              p_respondent_name: string
              p_token: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_quantities: Json
              p_respondent_name: string
              p_signature: Json
              p_token: string
            }
            Returns: Json
          }
      submit_supplier_price_form: {
        Args: { p_prices: Json; p_respondent_name: string; p_token: string }
        Returns: Json
      }
      valid_branch_signature: { Args: { p_signature: Json }; Returns: boolean }
    }
    Enums: {
      [_ in never]: never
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
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
