
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "app_config": {
                  Row: {
                    "deadline_at": string,"id": boolean,"open_at": string,"react_deadline_at": string,"service_open_at": string,"tree_deadline_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "deadline_at": string,"id"?: boolean,"open_at": string,"react_deadline_at": string,"service_open_at": string,"tree_deadline_at": string
                  }
                  Update: {
                    "deadline_at"?: string,"id"?: boolean,"open_at"?: string,"react_deadline_at"?: string,"service_open_at"?: string,"tree_deadline_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"banned_words": {
                  Row: {
                    "word": string
                  }
                  ComputedFields: never
                  Insert: {
                    "word": string
                  }
                  Update: {
                    "word"?: string
                  }
                  Relationships: [
                    
                  ]
                },"card_comments": {
                  Row: {
                    "body": string,"card_id": string,"created_at": string,"hidden": boolean,"id": string,"like_count": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"card_id": string,"created_at"?: string,"hidden"?: boolean,"id"?: string,"like_count"?: number,"user_id"?: string
                  }
                  Update: {
                    "body"?: string,"card_id"?: string,"created_at"?: string,"hidden"?: boolean,"id"?: string,"like_count"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "card_comments_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "tree_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "card_comments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"comment_likes": {
                  Row: {
                    "comment_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment_id": string,"created_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "comment_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comment_likes_comment_id_fkey"
      columns: ["comment_id"]
isOneToOne: false
      referencedRelation: "card_comments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "comment_likes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"card_likes": {
                  Row: {
                    "card_id": string,"created_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_id": string,"created_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "card_id"?: string,"created_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "card_likes_card_id_fkey"
      columns: ["card_id"]
isOneToOne: false
      referencedRelation: "tree_cards"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "card_likes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gift_box_contents": {
                  Row: {
                    "box_id": string,"letter": string | null,"photo_paths": (string)[],"sender_id": string,"updated_at": string,"youtube_id": string | null,"letter_drawing_path": string | null,"layout": Json | null
                  }
                  ComputedFields: never
                  Insert: {
                    "box_id": string,"letter"?: string | null,"photo_paths"?: (string)[],"sender_id": string,"updated_at"?: string,"youtube_id"?: string | null,"letter_drawing_path"?: string | null,"layout"?: Json | null
                  }
                  Update: {
                    "box_id"?: string,"letter"?: string | null,"photo_paths"?: (string)[],"sender_id"?: string,"updated_at"?: string,"youtube_id"?: string | null,"letter_drawing_path"?: string | null,"layout"?: Json | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "gift_box_contents_box_id_fkey"
      columns: ["box_id"]
isOneToOne: true
      referencedRelation: "gift_boxes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gift_box_contents_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"gift_boxes": {
                  Row: {
                    "box_color": string,"group_id": string,"id": string,"kind": string,"opened_at": string | null,"recipient_id": string | null,"ribbon_color": string,"stickers": NonNullable<Json>,"faces": NonNullable<Json>,"size_w": number,"size_d": number,"size_h": number,"spot_x": number | null,"spot_y": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "box_color": string,"created_at"?: string,"group_id": string,"id"?: string,"kind": string,"opened_at"?: string | null,"recipient_id"?: string | null,"ribbon_color": string,"stickers"?: NonNullable<Json>,"faces"?: NonNullable<Json>,"size_w"?: number,"size_d"?: number,"size_h"?: number,"spot_x"?: number | null,"spot_y"?: number | null
                  }
                  Update: {
                    "box_color"?: string,"created_at"?: string,"group_id"?: string,"id"?: string,"kind"?: string,"opened_at"?: string | null,"recipient_id"?: string | null,"ribbon_color"?: string,"stickers"?: NonNullable<Json>,"faces"?: NonNullable<Json>,"size_w"?: number,"size_d"?: number,"size_h"?: number,"spot_x"?: number | null,"spot_y"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "gift_boxes_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "gift_boxes_recipient_id_fkey"
      columns: ["recipient_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "group_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"joined_at"?: string,"user_id": string
                  }
                  Update: {
                    "group_id"?: string,"joined_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "group_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"groups": {
                  Row: {
                    "all_manito": boolean,"id": string,"invite_code": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_manito"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invite_code"?: string,"name": string
                  }
                  Update: {
                    "all_manito"?: boolean,"created_at"?: string,"created_by"?: string | null,"id"?: string,"invite_code"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"inquiry_messages": {
                  Row: {
                    "body": string,"created_at": string,"id": number,"read_at": string | null,"sender": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: never,"read_at"?: string | null,"sender": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: never,"read_at"?: string | null,"sender"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "inquiry_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"kakao_tokens": {
                  Row: {
                    "enc_refresh_token": string,"iv": string,"kakao_user_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "enc_refresh_token": string,"iv": string,"kakao_user_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "enc_refresh_token"?: string,"iv"?: string,"kakao_user_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"id": string,"nickname": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avatar_path"?: string | null,"created_at"?: string,"id": string,"nickname": string
                  }
                  Update: {
                    "avatar_path"?: string | null,"created_at"?: string,"id"?: string,"nickname"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reports": {
                  Row: {
                    "created_at": string,"id": string,"reason": string,"reporter_id": string,"target_id": string,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"reason": string,"reporter_id"?: string,"target_id": string,"target_type": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"reason"?: string,"reporter_id"?: string,"target_id"?: string,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reports_reporter_id_fkey"
      columns: ["reporter_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"tree_cards": {
                  Row: {
                    "comment_count": number,"created_at": string,"drawing_path": string | null,"group_id": string,"hidden": boolean,"house_id": string,"id": string,"letter": string,"like_count": number,"stickers": NonNullable<Json>,"template": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "comment_count"?: number,"created_at"?: string,"drawing_path"?: string | null,"group_id": string,"hidden"?: boolean,"house_id": string,"id"?: string,"letter": string,"like_count"?: number,"stickers"?: NonNullable<Json>,"template": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "comment_count"?: number,"created_at"?: string,"drawing_path"?: string | null,"group_id"?: string,"hidden"?: boolean,"house_id"?: string,"id"?: string,"letter"?: string,"like_count"?: number,"stickers"?: NonNullable<Json>,"template"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tree_cards_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tree_cards_house_id_fkey"
      columns: ["house_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tree_cards_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"user_settings": {
                  Row: {
                    "age14_agreed_at": string,"email": string | null,"email_verified_at": string | null,"first_home_visit_at": string | null,"kakao_notify": boolean,"phone": string | null,"phone_verified_at": string | null,"privacy_agreed_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "age14_agreed_at": string,"email"?: string | null,"email_verified_at"?: string | null,"first_home_visit_at"?: string | null,"kakao_notify"?: boolean,"phone"?: string | null,"phone_verified_at"?: string | null,"privacy_agreed_at": string,"user_id": string
                  }
                  Update: {
                    "age14_agreed_at"?: string,"email"?: string | null,"email_verified_at"?: string | null,"first_home_visit_at"?: string | null,"kakao_notify"?: boolean,"phone"?: string | null,"phone_verified_at"?: string | null,"privacy_agreed_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"write_events": {
                  Row: {
                    "created_at": string,"id": number,"kind": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"kind": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "_add_member":
{ Args: { "p_group_id": string,"p_manito_box": Json,"p_user_id": string }; Returns: undefined
                           },
"_insert_gift_box":
{ Args: { "p_box": Json,"p_group_id": string,"p_kind": string,"p_recipient_id": string,"p_sender_id": string }; Returns: string
                           },
"_my_gift_box":
{ Args: { "p_box_id": string }; Returns: {
              "box_color": string,
"created_at": string,
"group_id": string,
"id": string,
"kind": string,
"opened_at": string | null,
"recipient_id": string | null,
"ribbon_color": string,
"stickers": NonNullable<Json>
            }
                          SetofOptions: {
        from: "*"
        to: "gift_boxes"
        isOneToOne: true
        isSetofReturn: false
      } },
"_parse_gift_contents":
{ Args: { "p_box": Json,"p_sender_id": string }; Returns: Record<string, unknown>
                           },
"check_rate_limit":
{ Args: { "p_kind": string,"p_max": number,"p_window": string }; Returns: undefined
                           },
"check_rate_limit_for":
{ Args: { "p_kind": string,"p_max": number,"p_user_id": string,"p_window": string }; Returns: undefined
                           },
"clear_contact":
{ Args: { "p_channel": string }; Returns: undefined
                           },
"complete_profile":
{ Args: { "p_avatar_path": string,"p_kakao_notify": boolean,"p_nickname": string }; Returns: undefined
                           },
"verify_contact":
{ Args: { "p_channel": string,"p_code": string }; Returns: string
                           },
"create_group":
{ Args: { "p_all_manito": boolean,"p_manito_box"?: Json,"p_name": string }; Returns: {
              "group_id": string,"invite_code": string
            }[]
                           },
"delete_gift":
{ Args: { "p_box_id": string }; Returns: undefined
                           },
"get_invite":
{ Args: { "p_code": string }; Returns: {
              "all_manito": boolean,"group_id": string,"is_member": boolean,"member_count": number,"name": string
            }[]
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_group_member":
{ Args: { "p_group_id": string }; Returns: boolean
                           },
"is_service_open":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"join_group":
{ Args: { "p_code": string,"p_manito_box"?: Json }; Returns: string
                           },
"mark_home_visit":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_inquiry_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"place_gift":
{ Args: { "p_box": Json,"p_group_id": string,"p_kind": string,"p_recipient_id": string }; Returns: string
                           },
"send_inquiry":
{ Args: { "p_body": string }; Returns: {
              "body": string,
"created_at": string,
"id": number,
"read_at": string | null,
"sender": string,
"user_id": string
            }
                          SetofOptions: {
        from: "*"
        to: "inquiry_messages"
        isOneToOne: true
        isSetofReturn: false
      } },
"update_gift":
{ Args: { "p_box": Json,"p_box_id": string }; Returns: undefined
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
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
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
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
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
