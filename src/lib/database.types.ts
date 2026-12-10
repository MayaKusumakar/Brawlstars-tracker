// Types for the tables in supabase/migrations/0001_init.sql.
// Written by hand to match that file. To regenerate from your project instead:
//   npx supabase gen types typescript --project-id <your-project-ref> > src/lib/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      games: {
        Row: {
          id: string;
          player: string;
          mode: string;
          map: string;
          brawler: string;
          result: string;
          star_player: boolean;
          duo: boolean;
          partner_brawler: string | null;
          kills: number | null;
          deaths: number | null;
          damage: number | null;
          healing: number | null;
          damage_taken: number | null;
          objective: number | null;
          elo: number | null;
          notes: string;
          played_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          player: string;
          mode: string;
          map: string;
          brawler: string;
          result: string;
          star_player?: boolean;
          duo?: boolean;
          partner_brawler?: string | null;
          kills?: number | null;
          deaths?: number | null;
          damage?: number | null;
          healing?: number | null;
          damage_taken?: number | null;
          objective?: number | null;
          elo?: number | null;
          notes?: string;
          played_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database['public']['Tables']['games']['Insert']>;
        Relationships: [];
      };
      settings: {
        Row: { key: string; value: Json; updated_at: string };
        Insert: { key: string; value: Json; updated_at?: string };
        Update: { key?: string; value?: Json; updated_at?: string };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type GameRow = Database['public']['Tables']['games']['Row'];
export type GameInsert = Database['public']['Tables']['games']['Insert'];
