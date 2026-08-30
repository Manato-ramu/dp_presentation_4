export type LeaderboardEntry = {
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

export function normalizeTeamName(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\s\u3000]+/g, '')
    .trim()
    .toLowerCase();
}

export function dedupeLeaderboardEntries(entries: LeaderboardEntry[]): LeaderboardEntry[] {
  const bestByName = new Map<string, LeaderboardEntry>();

  for (const entry of entries) {
    const key = entry.name.trim().toLowerCase();
    const current = bestByName.get(key);
    if (!current || entry.points > current.points || (entry.points === current.points && new Date(entry.createdAt).getTime() > new Date(current.createdAt).getTime())) {
      bestByName.set(key, entry);
    }
  }

  return Array.from(bestByName.values()).sort((a, b) => b.points - a.points || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export function sortTeamRankingEntries(entries: TeamRankingEntry[]): TeamRankingEntry[] {
  return [...entries].sort((a, b) => b.averagePoints - a.averagePoints || a.teamName.localeCompare(b.teamName));
}
