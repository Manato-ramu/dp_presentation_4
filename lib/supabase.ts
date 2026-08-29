import { createClient } from '@supabase/supabase-js';

export type RankingEntry = {
  id: string;
  name: string;
  points: number;
  mbti: string;
  createdAt: string;
};

function getClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } }) : null;
}

export async function saveRankingEntry(entry: Omit<RankingEntry, 'id' | 'createdAt'>) {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('ranking_entries').insert({ nickname: entry.name, points: entry.points, mbti: entry.mbti });
  if (error) throw error;
  return true;
}

export async function getRankingEntries(): Promise<RankingEntry[]> {
  const client = getClient();
  if (!client) return [];
  const { data, error } = await client.from('ranking_entries').select('id, nickname, points, mbti, created_at').order('points', { ascending: false }).order('created_at', { ascending: true }).limit(50);
  if (error) throw error;
  return (data ?? []).map((entry) => ({ id: entry.id, name: entry.nickname, points: Number(entry.points), mbti: entry.mbti, createdAt: entry.created_at }));
}

export function isDatabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}