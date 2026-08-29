import { NextResponse } from 'next/server';
import { analyze, type AnalyzeRequest } from '../../../lib/analysis';
import { GENRES, type MbtiAxis, type Period } from '../../../lib/calculator';
import { isDatabaseConfigured, saveRankingEntry, saveTeamRankingEntry } from '../../../lib/supabase';

const periods: Period[] = ['daily', 'average', 'weekly'];
const axes: MbtiAxis[] = ['F', 'D', 'S', 'P', 'R', 'A', 'N', 'M'];
type AnalyzeSubmitRequest = AnalyzeRequest & { nickname: string; teamName?: string };

function isRequest(value: unknown): value is AnalyzeSubmitRequest {
  if (!value || typeof value !== 'object') return false;
  const request = value as Partial<AnalyzeSubmitRequest>;
  if (typeof request.nickname !== 'string' || request.nickname.trim().length < 1 || request.nickname.length > 30) return false;
  if (request.teamName !== undefined && (typeof request.teamName !== 'string' || request.teamName.trim().length < 1 || request.teamName.trim().length > 30)) return false;
  if (!periods.includes(request.period as Period) || !Array.isArray(request.rows) || !Array.isArray(request.answers)) return false;
  return request.rows.every((row: AnalyzeRequest['rows'][number]) => {
    if (!row || typeof row !== 'object') return false;
    const item = row as Partial<AnalyzeRequest['rows'][number]>;
    return typeof item.id === 'string' && typeof item.appName === 'string' && typeof item.durationText === 'string'
      && typeof item.hours === 'number' && Number.isFinite(item.hours) && item.hours >= 0
      && typeof item.genre === 'string' && GENRES.includes(item.genre as typeof GENRES[number]);
  }) && request.answers.every((answer: AnalyzeRequest['answers'][number]) => {
    if (!answer || typeof answer !== 'object') return false;
    const item = answer as Partial<AnalyzeRequest['answers'][number]>;
    return axes.includes(item.axis as MbtiAxis) && typeof item.points === 'number' && Number.isFinite(item.points);
  });
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!isRequest(body)) return NextResponse.json({ error: '入力形式が不正です' }, { status: 400 });

    const result = analyze(body);
    let rankingSaved = false;
    let teamRankingSaved = false;

    if (isDatabaseConfigured()) {
      try {
        rankingSaved = await saveRankingEntry({ name: body.nickname.trim(), points: result.total, mbti: result.mbti });
      } catch {
        rankingSaved = false;
      }

      if (body.teamName && body.teamName.trim()) {
        try {
          teamRankingSaved = await saveTeamRankingEntry({ teamName: body.teamName.trim(), points: result.total });
        } catch {
          teamRankingSaved = false;
        }
      }
    }

    return NextResponse.json({ ...result, rankingSaved, teamRankingSaved });
  } catch {
    return NextResponse.json({ error: '分析リクエストを処理できませんでした' }, { status: 400 });
  }
}