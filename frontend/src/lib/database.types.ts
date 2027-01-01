
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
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
                },"contact_otps": {
                  Row: {
                    "attempts": number,"channel": string,"code_hash": string,"consumed_at": string | null,"created_at": string,"expires_at": string,"id": string,"target": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"channel": string,"code_hash": string,"consumed_at"?: string | null,"created_at"?: string,"expires_at": string,"id"?: string,"target": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"channel"?: string,"code_hash"?: string,"consumed_at"?: string | null,"created_at"?: string,"expires_at"?: string,"id"?: string,"target"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"draws": {
                  Row: {
                    "assigned_box_ids": (string)[],"executed_at": string,"group_id": string,"round_id": string,"seed": number,"undelivered_box_ids": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_box_ids"?: (string)[],"executed_at"?: string,"group_id": string,"round_id": string,"seed": number,"undelivered_box_ids"?: (string)[]
                  }
                  Update: {
                    "assigned_box_ids"?: (string)[],"executed_at"?: string,"group_id"?: string,"round_id"?: string,"seed"?: number,"undelivered_box_ids"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "draws_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "draws_round_fkey"
      columns: ["round_id","group_id"]
isOneToOne: false
      referencedRelation: "gift_rounds"
      referencedColumns: ["id","group_id"]
    }
                  ]
                },"gift_box_contents": {
                  Row: {
                    "box_id": string,"layout": Json | null,"letter": string | null,"letter_drawing_path": string | null,"photo_paths": (string)[],"sender_id": string,"updated_at": string,"youtube_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "box_id": string,"layout"?: Json | null,"letter"?: string | null,"letter_drawing_path"?: string | null,"photo_paths"?: (string)[],"sender_id": string,"updated_at"?: string,"youtube_id"?: string | null
                  }
                  Update: {
                    "box_id"?: string,"layout"?: Json | null,"letter"?: string | null,"letter_drawing_path"?: string | null,"photo_paths"?: (string)[],"sender_id"?: string,"updated_at"?: string,"youtube_id"?: string | null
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
                    "box_color": string,"created_at": string,"faces": NonNullable<Json>,"group_id": string,"id": string,"kind": string,"opened_at": string | null,"recipient_id": string | null,"ribbon_color": string,"round_id": string,"size_d": number,"size_h": number,"size_w": number,"spot_x": number | null,"spot_y": number | null,"stickers": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "box_color": string,"created_at"?: string,"faces"?: NonNullable<Json>,"group_id": string,"id"?: string,"kind": string,"opened_at"?: string | null,"recipient_id"?: string | null,"ribbon_color": string,"round_id": string,"size_d"?: number,"size_h"?: number,"size_w"?: number,"spot_x"?: number | null,"spot_y"?: number | null,"stickers"?: NonNullable<Json>
                  }
                  Update: {
                    "box_color"?: string,"created_at"?: string,"faces"?: NonNullable<Json>,"group_id"?: string,"id"?: string,"kind"?: string,"opened_at"?: string | null,"recipient_id"?: string | null,"ribbon_color"?: string,"round_id"?: string,"size_d"?: number,"size_h"?: number,"size_w"?: number,"spot_x"?: number | null,"spot_y"?: number | null,"stickers"?: NonNullable<Json>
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
    },{
      foreignKeyName: "gift_boxes_round_fkey"
      columns: ["round_id","group_id"]
isOneToOne: false
      referencedRelation: "gift_rounds"
      referencedColumns: ["id","group_id"]
    }
                  ]
                },"gift_replies": {
                  Row: {
                    "box_id": string,"created_at": string,"message": string
                  }
                  ComputedFields: never
                  Insert: {
                    "box_id": string,"created_at"?: string,"message": string
                  }
                  Update: {
                    "box_id"?: string,"created_at"?: string,"message"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gift_replies_box_id_fkey"
      columns: ["box_id"]
isOneToOne: true
      referencedRelation: "gift_boxes"
      referencedColumns: ["id"]
    }
                  ]
                },"gift_rounds": {
                  Row: {
                    "created_at": string,"group_id": string,"id": string,"open_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"group_id": string,"id"?: string,"open_at": string
                  }
                  Update: {
                    "created_at"?: string,"group_id"?: string,"id"?: string,"open_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gift_rounds_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "groups"
      referencedColumns: ["id"]
    }
                  ]
                },"group_members": {
                  Row: {
                    "group_id": string,"joined_at": string,"user_id": string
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
                    "all_manito": boolean,"created_at": string,"created_by": string | null,"id": string,"invite_code": string,"name": string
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
                },"notification_logs": {
                  Row: {
                    "attempts": number,"channel": string,"error": string | null,"provider_message_id": string | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"channel": string,"error"?: string | null,"provider_message_id"?: string | null,"status": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"channel"?: string,"error"?: string | null,"provider_message_id"?: string | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "avatar_path": string | null,"created_at": string,"id": string,"nickname": string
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
                },"toss_push_logs": {
                  Row: {
                    "error": string | null,"message_id": string | null,"round_id": string,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"message_id"?: string | null,"round_id": string,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "error"?: string | null,"message_id"?: string | null,"round_id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "toss_push_logs_round_id_fkey"
      columns: ["round_id"]
isOneToOne: false
      referencedRelation: "gift_rounds"
      referencedColumns: ["id"]
    }
                  ]
                },"toss_push_subscriptions": {
                  Row: {
                    "agreed_at": string,"anon_key": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agreed_at"?: string,"anon_key": string,"user_id": string
                  }
                  Update: {
                    "agreed_at"?: string,"anon_key"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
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
      foreignKeyName: "tree_cards_house_member_fkey"
      columns: ["group_id","house_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
    },{
      foreignKeyName: "tree_cards_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tree_cards_writer_member_fkey"
      columns: ["group_id","user_id"]
isOneToOne: false
      referencedRelation: "group_members"
      referencedColumns: ["group_id","user_id"]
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
            "_check_round_writable":
{ Args: { "p_round_id": string }; Returns: undefined
                           },
"_draw_assign":
{ Args: { "p_round_id": string,"p_seed": number }; Returns: {
              "box_id": string,"recipient_id": string
            }[]
                           },
"_draw_round":
{ Args: { "p_round_id": string,"p_seed"?: number }; Returns: undefined
                           },
"_due_open_pushes":
{ Args: Record<PropertyKey, never>; Returns: {
              "anon_key": string,"group_id": string,"round_id": string,"user_id": string
            }[]
                           },
"_has_banned_word":
{ Args: { "p_text": string }; Returns: boolean
                           },
"_insert_gift_box":
{ Args: { "p_box": Json,"p_kind": string,"p_recipient_id": string,"p_round_id": string,"p_sender_id": string }; Returns: string
                           },
"_is_operator":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"_is_own_face":
{ Args: { "p_path": string,"p_sender_id": string }; Returns: boolean
                           },
"_is_own_flat_path":
{ Args: { "p_path": string,"p_sender_id": string }; Returns: boolean
                           },
"_kst_today_start":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"_my_gift_box":
{ Args: { "p_box_id": string }; Returns: {
              "box_color": string,
"created_at": string,
"faces": NonNullable<Json>,
"group_id": string,
"id": string,
"kind": string,
"opened_at": string | null,
"recipient_id": string | null,
"ribbon_color": string,
"round_id": string,
"size_d": number,
"size_h": number,
"size_w": number,
"spot_x": number | null,
"spot_y": number | null,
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
"_parse_gift_outside":
{ Args: { "p_box": Json,"p_sender_id": string }; Returns: Record<string, unknown>
                           },
"admin_group_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "box_count": number,"drawn_at": string,"group_id": string,"manito_count": number,"member_count": number,"name": string
            }[]
                           },
"admin_list_reports":
{ Args: Record<PropertyKey, never>; Returns: {
              "first_reported_at": string,"hidden": boolean,"last_reported_at": string,"preview": string,"reason_counts": Json,"report_count": number,"target_id": string,"target_type": string
            }[]
                           },
"admin_metrics":
{ Args: Record<PropertyKey, never>; Returns: {
              "basis": string,"denominator": number,"metric": string,"numerator": number
            }[]
                           },
"admin_reset_profile":
{ Args: { "p_user_id": string }; Returns: undefined
                           },
"admin_set_card_hidden":
{ Args: { "p_card_id": string,"p_hidden": boolean }; Returns: undefined
                           },
"admin_set_comment_hidden":
{ Args: { "p_comment_id": string,"p_hidden": boolean }; Returns: undefined
                           },
"check_rate_limit":
{ Args: { "p_kind": string,"p_max": number,"p_window": string }; Returns: undefined
                           },
"check_rate_limit_for":
{ Args: { "p_kind": string,"p_max": number,"p_user_id": string,"p_window": string }; Returns: undefined
                           },
"claim_notifications":
{ Args: { "p_before"?: string,"p_limit"?: number,"p_mode": string }; Returns: {
              "channel": string,"user_id": string
            }[]
                           },
"claim_open_pushes":
{ Args: { "p_limit": number }; Returns: {
              "anon_key": string,"group_id": string,"round_id": string,"user_id": string
            }[]
                           },
"clear_contact":
{ Args: { "p_channel": string }; Returns: undefined
                           },
"complete_profile":
{ Args: { "p_avatar_path": string,"p_kakao_notify": boolean,"p_nickname": string }; Returns: undefined
                           },
"contact_otps_sent_today":
{ Args: { "p_channel": string }; Returns: number
                           },
"create_group":
{ Args: { "p_all_manito": boolean,"p_name": string }; Returns: {
              "group_id": string,"invite_code": string
            }[]
                           },
"delete_gift":
{ Args: { "p_box_id": string }; Returns: undefined
                           },
"draw_round":
{ Args: { "p_round_id": string }; Returns: undefined
                           },
"get_invite":
{ Args: { "p_code": string }; Returns: {
              "all_manito": boolean,"group_id": string,"is_member": boolean,"member_count": number,"name": string,"open_at": string
            }[]
                           },
"group_leader":
{ Args: { "p_group_id": string }; Returns: string
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_card_image_metadata":
{ Args: { "p_metadata": Json }; Returns: boolean
                           },
"is_gift_face_metadata":
{ Args: { "p_metadata": Json }; Returns: boolean
                           },
"is_gift_sender":
{ Args: { "p_box_id": string }; Returns: boolean
                           },
"is_group_member":
{ Args: { "p_group_id": string }; Returns: boolean
                           },
"is_opened_gift_file":
{ Args: { "p_path": string }; Returns: boolean
                           },
"is_own_card_image_path":
{ Args: { "p_path": string }; Returns: boolean
                           },
"is_service_open":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"issue_contact_otp":
{ Args: { "p_channel": string,"p_code": string,"p_target": string,"p_user": string }; Returns: {
              "expires_at": string,"otp_id": string
            }[]
                           },
"join_group":
{ Args: { "p_code": string }; Returns: string
                           },
"mark_home_visit":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"mark_inquiry_read":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"notification_targets":
{ Args: Record<PropertyKey, never>; Returns: {
              "channel": string,"target": string,"user_id": string
            }[]
                           },
"open_gift":
{ Args: { "p_box_id": string }; Returns: Json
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
"set_open_date":
{ Args: { "p_group_id": string,"p_open_at": string,"p_round_id"?: string }; Returns: string
                           },
"update_gift":
{ Args: { "p_box": Json,"p_box_id": string }; Returns: undefined
                           },
"verify_contact":
{ Args: { "p_channel": string,"p_code": string }; Returns: string
                           },
"void_contact_otp":
{ Args: { "p_otp": string }; Returns: undefined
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
  "public": {
          Enums: {
            
          }
        }
} as const
