import { createClient } from '@supabase/supabase-js';
import { normalizeTeamName } from './ranking';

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

export type EpisodeEntry = {
  id: string;
  nickname: string;
  teamName: string;
  content: string;
  dpValue: number;
  moodTag: string;
  createdAt: string;
  likesCount: number;
  userLiked?: boolean;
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
  const trimmed = entry.teamName.trim();
  const canonical = trimmed.replace(/\s+/g, ' ');
  const normalized = normalizeTeamName(trimmed);
  if (!canonical || !normalized) return false;
  const { error } = await client.from('team_results').insert({ team_name: canonical, points: entry.points });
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

  const grouped = new Map<string, { teamName: string; total: number; count: number; userKeys: Set<string>; lastUpdated: string }>();
  for (const row of data ?? []) {
    const rawTeamName = String(row.team_name ?? '').trim();
    if (!rawTeamName) continue;

    const key = rawTeamName.replace(/\s+/g, '').replace(/[　 ]+/g, '').trim().toLowerCase();
    if (!key) continue;

    const current = grouped.get(key) ?? {
      teamName: rawTeamName,
      total: 0,
      count: 0,
      userKeys: new Set<string>(),
      lastUpdated: String(row.created_at ?? new Date().toISOString()),
    };

    current.total += Number(row.points ?? 0);
    current.count += 1;
    current.userKeys.add(String(rawTeamName).trim().toLowerCase());
    if (new Date(String(row.created_at ?? 0)).getTime() > new Date(current.lastUpdated).getTime()) {
      current.lastUpdated = String(row.created_at ?? current.lastUpdated);
    }
    grouped.set(key, current);
  }

  return Array.from(grouped.values())
    .map((entry) => ({
      teamName: entry.teamName,
      averagePoints: Number((entry.total / Math.max(entry.count, entry.userKeys.size || 1)).toFixed(1)),
      memberCount: Math.max(entry.userKeys.size, 1),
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

export async function saveEpisode(episode: { nickname: string; teamName: string; content: string; dpValue: number; moodTag: string }) {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('episodes').insert({
    nickname: episode.nickname,
    team_name: episode.teamName || '',
    content: episode.content,
    dp_value: episode.dpValue,
    mood_tag: episode.moodTag,
  });
  if (error) throw error;
  return true;
}

export async function getEpisodes(limit: number = 10): Promise<EpisodeEntry[]> {
  const client = getClient();
  if (!client) return [];
  const { data, error } = await client
    .from('episodes')
    .select('id, nickname, team_name, content, dp_value, mood_tag, created_at, likes_count')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.id,
    nickname: row.nickname,
    teamName: row.team_name || '無所属',
    content: row.content,
    dpValue: Number(row.dp_value ?? 0),
    moodTag: row.mood_tag || 'ドパガキ',
    createdAt: row.created_at,
    likesCount: Number(row.likes_count ?? 0),
  }));
}

export async function toggleEpisodeLike(episodeId: string) {
  const client = getClient();
  if (!client) return false;

  try {
    const { data: existing, error: checkError } = await client
      .from('episode_likes')
      .select('id')
      .eq('episode_id', episodeId)
      .single();

    if (checkError?.code !== 'PGRST116') {
      const { error: deleteError } = await client
        .from('episode_likes')
        .delete()
        .eq('episode_id', episodeId);
      if (deleteError) throw deleteError;

      const { error: updateError } = await client
        .from('episodes')
        .update({ likes_count: Math.max(0, (await getEpisodeCurrentLikes(episodeId)) - 1) })
        .eq('id', episodeId);
      if (updateError) throw updateError;

      return false;
    }

    const { error: insertError } = await client
      .from('episode_likes')
      .insert({ episode_id: episodeId });
    if (insertError) throw insertError;

    const { error: updateError } = await client
      .from('episodes')
      .update({ likes_count: (await getEpisodeCurrentLikes(episodeId)) + 1 })
      .eq('id', episodeId);
    if (updateError) throw updateError;

    return true;
  } catch {
    return false;
  }
}

export async function resetEpisodes() {
  const client = getClient();
  if (!client) return false;
  const { error } = await client.from('episodes').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  if (error) throw error;
  return true;
}

async function getEpisodeCurrentLikes(episodeId: string): Promise<number> {
  const client = getClient();
  if (!client) return 0;
  
  const { data, error } = await client
    .from('episodes')
    .select('likes_count')
    .eq('id', episodeId)
    .single();
  
  if (error) return 0;
  return Number(data?.likes_count ?? 0);
}

export function isDatabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}