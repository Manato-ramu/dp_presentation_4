import { NextResponse } from 'next/server';
import { getEpisodes, isDatabaseConfigured, resetEpisodes, saveEpisode, toggleEpisodeLike } from '../../../lib/supabase';

type EpisodePayload = {
  nickname: string;
  teamName?: string;
  content: string;
  dpValue: number;
  moodTag?: string;
};

function isEpisodePayload(value: unknown): value is EpisodePayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<EpisodePayload>;
  if (typeof candidate.nickname !== 'string' || candidate.nickname.trim().length < 1 || candidate.nickname.length > 30) return false;
  if (candidate.teamName !== undefined && (typeof candidate.teamName !== 'string' || candidate.teamName.trim().length > 30)) return false;
  if (typeof candidate.content !== 'string' || candidate.content.trim().length < 1 || candidate.content.length > 300) return false;
  if (typeof candidate.dpValue !== 'number' || !Number.isFinite(candidate.dpValue) || candidate.dpValue < 0) return false;
  if (candidate.moodTag !== undefined && (typeof candidate.moodTag !== 'string' || candidate.moodTag.trim().length < 1 || candidate.moodTag.length > 30)) return false;
  return true;
}

export async function GET() {
  try {
    if (!isDatabaseConfigured()) {
      return NextResponse.json({ entries: [] });
    }

    const entries = await getEpisodes(10);
    return NextResponse.json({ entries });
  } catch {
    return NextResponse.json({ error: 'エピソードを取得できませんでした' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!isEpisodePayload(body)) {
      return NextResponse.json({ error: '入力形式が不正です' }, { status: 400 });
    }

    const normalized = {
      nickname: body.nickname.trim(),
      teamName: (body.teamName ?? '無所属').trim() || '無所属',
      content: body.content.trim(),
      dpValue: Number(body.dpValue),
      moodTag: (body.moodTag ?? 'ドパガキ').trim() || 'ドパガキ',
    };

    const entry = {
      id: crypto.randomUUID(),
      nickname: normalized.nickname,
      teamName: normalized.teamName,
      content: normalized.content,
      dpValue: normalized.dpValue,
      moodTag: normalized.moodTag,
      createdAt: new Date().toISOString(),
      likesCount: 0,
    };

    let saved = false;
    if (isDatabaseConfigured()) {
      try {
        saved = await saveEpisode({
          nickname: normalized.nickname,
          teamName: normalized.teamName,
          content: normalized.content,
          dpValue: normalized.dpValue,
          moodTag: normalized.moodTag,
        });
      } catch {
        saved = false;
      }
    }

    return NextResponse.json({ success: true, saved, entry });
  } catch {
    return NextResponse.json({ error: 'エピソードを保存できませんでした' }, { status: 400 });
  }
}

export async function PUT(request: Request) {
  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || !('episodeId' in body) || typeof (body as { episodeId?: unknown }).episodeId !== 'string') {
      return NextResponse.json({ error: 'いいね対象が不正です' }, { status: 400 });
    }

    const episodeId = (body as { episodeId: string }).episodeId;
    const liked = isDatabaseConfigured() ? await toggleEpisodeLike(episodeId) : false;
    return NextResponse.json({ success: true, liked });
  } catch {
    return NextResponse.json({ error: 'いいねを更新できませんでした' }, { status: 400 });
  }
}

export async function DELETE(_request: Request) {
  try {
    if (!isDatabaseConfigured()) {
      return NextResponse.json({ reset: false, error: 'データベースが設定されていません' }, { status: 503 });
    }

    const reset = await resetEpisodes();
    return NextResponse.json({ reset });
  } catch {
    return NextResponse.json({ reset: false, error: 'エピソードをリセットできませんでした' }, { status: 500 });
  }
}
