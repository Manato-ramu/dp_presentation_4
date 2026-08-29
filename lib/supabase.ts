import { createClient } from '@supabase/supabase-js';

export type RankingEntry = {
  id: string;
  name: string;
  points: number;
  mbti: string;
  createdAt: string;
};

export type TeamRankingEntry = {
  teamName: string;
  averagePoints: number;
  memberCount: number;
  lastUpdated: string;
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

export async function saveTeamRankingEntry(entry: { teamName: string; points: number }) {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('team_results').insert({ team_name: entry.teamName.trim(), points: entry.points });
  if (error) throw error;
  return true;
}

export async function getRankingEntries(): Promise<RankingEntry[]> {
  const client = getClient();
  if (!client) return [];
  const { data, error } = await client.from('ranking_entries').select('id, nickname, points, mbti, created_at').order('points', { ascending: false }).order('created_at', { ascending: true }).limit(50);
  if (error) throw error;

  const bestByName = new Map<string, RankingEntry>();
  for (const entry of (data ?? []).map((row) => ({ id: row.id, name: row.nickname, points: Number(row.points), mbti: row.mbti, createdAt: row.created_at }))) {
    const key = entry.name.trim().toLowerCase();
    const current = bestByName.get(key);
    if (!current || entry.points > current.points || (entry.points === current.points && new Date(entry.createdAt).getTime() > new Date(current.createdAt).getTime())) {
      bestByName.set(key, entry);
    }
  }

  return Array.from(bestByName.values()).sort((a, b) => b.points - a.points || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export async function getTeamRankingEntries(): Promise<TeamRankingEntry[]> {
  const client = getClient();
  if (!client) return [];
  const { data, error } = await client.from('team_results').select('team_name, points, created_at');
  if (error) throw error;

  const grouped = new Map<string, { teamName: string; total: number; count: number; lastUpdated: string }>();
  for (const row of data ?? []) {
    const key = String(row.team_name).trim();
    if (!key) continue;
    const current = grouped.get(key) ?? { teamName: key, total: 0, count: 0, lastUpdated: String(row.created_at ?? new Date().toISOString()) };
    current.total += Number(row.points ?? 0);
    current.count += 1;
    if (new Date(String(row.created_at ?? 0)).getTime() > new Date(current.lastUpdated).getTime()) {
      current.lastUpdated = String(row.created_at ?? current.lastUpdated);
    }
    grouped.set(key, current);
  }

  return Array.from(grouped.values())
    .map((entry) => ({
      teamName: entry.teamName,
      averagePoints: Number((entry.total / entry.count).toFixed(1)),
      memberCount: entry.count,
      lastUpdated: entry.lastUpdated,
    }))
    .sort((a, b) => b.averagePoints - a.averagePoints || a.teamName.localeCompare(b.teamName));
}

export async function resetRankingEntries() {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('ranking_entries').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) throw error;
  return true;
}

export async function resetTeamRankingEntries() {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('team_results').delete().neq('team_name', '');
  if (error) throw error;
  return true;
}

export function isDatabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}