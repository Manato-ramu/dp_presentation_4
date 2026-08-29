import { NextResponse } from 'next/server';
import { getRankingEntries, getTeamRankingEntries, isDatabaseConfigured, resetRankingEntries, resetTeamRankingEntries } from '../../../lib/supabase';

export async function GET() {
  if (!isDatabaseConfigured()) return NextResponse.json({ error: 'データベースが設定されていません' }, { status: 503 });
  try {
    const entries = await getRankingEntries();
    const average = entries.length ? entries.reduce((sum, entry) => sum + entry.points, 0) / entries.length : null;
    const teamEntries = await getTeamRankingEntries();
    const teamAverage = teamEntries.length ? teamEntries.reduce((sum, entry) => sum + entry.averagePoints, 0) / teamEntries.length : null;
    return NextResponse.json({ entries, average, teamEntries, teamAverage });
  } catch {
    return NextResponse.json({ error: 'ランキングを取得できませんでした' }, { status: 500 });
  }
}

export async function DELETE(_request: Request) {
  if (!isDatabaseConfigured()) return NextResponse.json({ reset: false, error: 'データベースが設定されていません' }, { status: 503 });

  try {
    const rankingReset = await resetRankingEntries();
    const teamReset = await resetTeamRankingEntries();
    return NextResponse.json({ reset: rankingReset && teamReset });
  } catch {
    return NextResponse.json({ reset: false, error: 'ランキングをリセットできませんでした' }, { status: 500 });
  }
}