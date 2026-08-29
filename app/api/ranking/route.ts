import { NextResponse } from 'next/server';
import { getRankingEntries, isDatabaseConfigured } from '../../../lib/supabase';

export async function GET() {
  if (!isDatabaseConfigured()) return NextResponse.json({ error: 'データベースが設定されていません' }, { status: 503 });
  try {
    const entries = await getRankingEntries();
    const average = entries.length ? entries.reduce((sum, entry) => sum + entry.points, 0) / entries.length : null;
    return NextResponse.json({ entries, average });
  } catch {
    return NextResponse.json({ error: 'ランキングを取得できませんでした' }, { status: 500 });
  }
}