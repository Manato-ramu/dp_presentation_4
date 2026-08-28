import { NextResponse } from 'next/server';
import { analyze, type AnalyzeRequest } from '../../../lib/analysis';
import { GENRES, type MbtiAxis, type Period } from '../../../lib/calculator';

const periods: Period[] = ['daily', 'average', 'weekly'];
const axes: MbtiAxis[] = ['F', 'D', 'S', 'P', 'R', 'A', 'N', 'M'];

function isRequest(value: unknown): value is AnalyzeRequest {
  if (!value || typeof value !== 'object') return false;
  const request = value as Partial<AnalyzeRequest>;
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
    return NextResponse.json(analyze(body));
  } catch {
    return NextResponse.json({ error: '分析リクエストを処理できませんでした' }, { status: 400 });
  }
}