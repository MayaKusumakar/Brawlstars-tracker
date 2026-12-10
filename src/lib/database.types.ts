// Types for the tables in supabase/migrations (0001_init.sql, 0002_sets.sql).
// Written by hand to match those files. To regenerate from your project instead:
//   npx supabase gen types typescript --project-id <your-project-ref> > src/lib/database.types.ts

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type SetRow = {
  id: string;
  mode: string;
  map: string;
  format: string;
  rounds: string[];
  result: string | null;
  brawler_a: string | null;
  brawler_b: string | null;
  ally_brawlers: string[];
  enemy_brawlers: string[];
  our_bans: string[];
  enemy_bans: string[];
  first_pick: boolean | null;
  notes: string;
  created_by: string;
  played_at: string;
  created_at: string;
  updated_at: string;
};

type PerformanceRow = {
  set_id: string;
  player: string;
  gadget: string | null;
  star_power: string | null;
  kills: number | null;
  deaths: number | null;
  damage: number | null;
  healing: number | null;
  damage_taken: number | null;
  objective: number | null;
  star_player_rounds: number | null;
  elo_after: number | null;
  notes: string;
  created_at: string;
  updated_at: string;
};

type Writable<Row, Defaults extends keyof Row> = Omit<Row, Defaults> & Partial<Pick<Row, Defaults>>;

export type Database = {
  public: {
    Tables: {
      sets: {
        Row: SetRow;
        Insert: Writable<SetRow, 'id' | 'format' | 'result' | 'ally_brawlers' | 'our_bans' | 'enemy_bans' | 'first_pick' | 'notes' | 'played_at' | 'created_at' | 'updated_at' | 'brawler_a' | 'brawler_b'>;
        Update: Partial<SetRow>;
        Relationships: [];
      };
      performances: {
        Row: PerformanceRow;
        Insert: Writable<PerformanceRow, 'gadget' | 'star_power' | 'kills' | 'deaths' | 'damage' | 'healing' | 'damage_taken' | 'objective' | 'star_player_rounds' | 'elo_after' | 'notes' | 'created_at' | 'updated_at'>;
        Update: Partial<PerformanceRow>;
        Relationships: [{ foreignKeyName: 'performances_set_id_fkey'; columns: ['set_id']; isOneToOne: false; referencedRelation: 'sets'; referencedColumns: ['id'] }];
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

export type { PerformanceRow, SetRow };
export type SetInsert = Database['public']['Tables']['sets']['Insert'];
export type PerformanceInsert = Database['public']['Tables']['performances']['Insert'];
