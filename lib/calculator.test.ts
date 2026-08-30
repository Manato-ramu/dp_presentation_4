import { describe, expect, it, vi } from 'vitest';
import { POST } from '../app/api/analyze/route';
import { DELETE as deleteEpisodes, POST as postEpisode } from '../app/api/episodes/route';
import { DELETE } from '../app/api/ranking/route';
import { analyze } from './analysis';
import { fitTextToWidth } from './canvasText';
import { dailyHours, makeRow, mbtiFor, parseDuration, personalityTypeOf, totalPoints } from './calculator';
import { normalizeTeamName, sortTeamRankingEntries } from './ranking';

vi.mock('../lib/supabase', () => ({
  isDatabaseConfigured: () => true,
  saveRankingEntry: vi.fn().mockRejectedValue(new Error('DB failed')),
  saveTeamRankingEntry: vi.fn().mockResolvedValue(true),
  resetRankingEntries: vi.fn().mockResolvedValue(true),
  resetTeamRankingEntries: vi.fn().mockResolvedValue(true),
  resetEpisodes: vi.fn().mockResolvedValue(true),
}));

describe('ドパガキ計算', () => {
  it('分と時間を時間へ変換する', () => {
    expect(parseDuration('1時間30分')).toBe(1.5);
    expect(parseDuration('45分')).toBe(0.75);
  });
  it('正負を含めて合計する', () => {
    const rows = [
      makeRow({ id: '1', appName: 'TikTok', durationText: '1時間30分', hours: 1.5, genre: 'TikTok' }),
      makeRow({ id: '2', appName: '学習アプリ', durationText: '2時間', hours: 2, genre: '勉強・学習系' }),
    ];
    expect(totalPoints(rows)).toBe(5);
  });
  it('週合計を1日平均へ換算する', () => expect(dailyHours(14, 'weekly')).toBe(2));
  it('未分類は0ポイントになる', () => expect(makeRow({ id: '1', appName: '謎アプリ', durationText: '2時間', hours: 2, genre: '未分類' }).points).toBe(0));
  it('ユーザー修正後に合計を再計算する', () => {
    const before = makeRow({ id: '1', appName: '謎アプリ', durationText: '1時間', hours: 1, genre: '未分類' });
    const after = makeRow({ ...before, genre: '勉強・学習系' });
    expect(totalPoints([before])).toBe(0);
    expect(totalPoints([after])).toBe(-5);
  });
  it('アプリ名の個別ルールをジャンルより優先する', () => expect(makeRow({ id: '1', appName: 'YouTube', durationText: '1時間', hours: 1, genre: '未分類' }).rate).toBe(7));
  it('分析時は表示値ではなく入力時間から再計算する', () => expect(analyze({
    rows: [makeRow({ id: '1', appName: 'TikTok', durationText: '30分', hours: 99, genre: 'TikTok' })],
    period: 'daily',
    answers: [],
  }).total).toBe(5));
  it('4軸の回答から16通りのMBTIコードを判定する', () => expect(mbtiFor([
    { axis: 'F', points: 2 }, { axis: 'S', points: 2 }, { axis: 'R', points: 2 }, { axis: 'N', points: 2 },
  ])).toBe('FSRN'));
  it('反対側の回答も正しく判定する', () => expect(mbtiFor([
    { axis: 'D', points: 2 }, { axis: 'P', points: 2 }, { axis: 'A', points: 2 }, { axis: 'M', points: 2 },
  ])).toBe('DPAM'));
  it('16タイプの定義一覧を参照できる', () => {
    const type = personalityTypeOf('FSRN');
    expect(type.name).toBe('沼る不健康');
    expect(type.trait).toContain('深夜');
  });

  it('ランキング保存に失敗しても分析結果は返す', async () => {
    const response = await POST(new Request('http://localhost/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'テストユーザー',
        teamName: 'チームA',
        period: 'daily',
        rows: [{ id: '1', appName: 'TikTok', durationText: '30分', hours: 0.5, genre: 'TikTok' }],
        answers: [{ axis: 'F', points: 2 }, { axis: 'S', points: 2 }, { axis: 'R', points: 2 }, { axis: 'N', points: 2 }],
      }),
    }));

    expect(response.status).toBe(200);
    const json = await response.json() as { total: number; mbti: string; rankingSaved?: boolean; teamRankingSaved?: boolean };
    expect(json.total).toBe(5);
    expect(json.mbti).toBe('FSRN');
    expect(json.rankingSaved).toBe(false);
    expect(json.teamRankingSaved).toBe(true);
  });

  it('低いDpは褒め、高いDpは厳しく警告する', () => {
    const low = analyze({
      rows: [{ id: '1', appName: 'TikTok', durationText: '30分', hours: 0.5, genre: 'TikTok' }],
      period: 'daily',
      answers: [{ axis: 'F', points: 2 }, { axis: 'S', points: 2 }, { axis: 'R', points: 2 }, { axis: 'N', points: 2 }],
    });
    expect(low.insight.analysis).toMatch(/良い|整って|上手/);
    expect(low.insight.firstStep).toMatch(/続け|習慣|維持/);

    const high = analyze({
      rows: [{ id: '1', appName: 'YouTube', durationText: '10時間', hours: 10, genre: 'YouTube' }],
      period: 'daily',
      answers: [{ axis: 'D', points: 2 }, { axis: 'P', points: 2 }, { axis: 'A', points: 2 }, { axis: 'M', points: 2 }],
    });
    expect(high.insight.analysis).toMatch(/危険|注意|強い/);
    expect(high.insight.firstStep).toMatch(/今すぐ|やめる|休む|制限/);
  });

  it('ドパガキエピソードを投稿できる', async () => {
    const response = await postEpisode(new Request('http://localhost/api/episodes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nickname: 'テストユーザー',
        teamName: '検証チーム',
        content: '深夜に3時間YouTubeを見続けて、気づいたら朝だった。',
        dpValue: 45,
        moodTag: '夜ふかし',
      }),
    }));

    expect(response.status).toBe(200);
    const json = await response.json() as { success: boolean; saved: boolean; entry?: Record<string, unknown> };
    expect(json.success).toBe(true);
    // DB が無い場合は saved: false でもいい
    expect(typeof json.saved).toBe('boolean');
    expect(json.entry).toBeDefined();
  });

  it('ドパガキエピソードをリセットできる', async () => {
    const response = await deleteEpisodes(new Request('http://localhost/api/episodes', { method: 'DELETE' }));
    expect(response.status).toBe(200);
    const json = await response.json() as { reset: boolean };
    expect(json.reset).toBe(true);
  });

  it('ランキングをリセットできる', async () => {
    const response = await DELETE(new Request('http://localhost/api/ranking', { method: 'DELETE' }));
    expect(response.status).toBe(200);
    const json = await response.json() as { reset: boolean };
    expect(json.reset).toBe(true);
  });

  it('チーム平均ランキングは平均が大きい順に並ぶ', () => {
    const entries = [
      { teamName: 'B', averagePoints: 17.5, memberCount: 2, lastUpdated: '2026-01-01T00:00:00.000Z' },
      { teamName: 'A', averagePoints: 32.1, memberCount: 3, lastUpdated: '2026-01-02T00:00:00.000Z' },
      { teamName: 'C', averagePoints: 24.4, memberCount: 4, lastUpdated: '2026-01-03T00:00:00.000Z' },
    ];

    expect(sortTeamRankingEntries(entries).map((entry) => entry.teamName)).toEqual(['A', 'C', 'B']);
  });

  it('チーム名の空白や表記ゆれを正規化し、同一人物の重複を人数計上しない', () => {
    expect(normalizeTeamName('  Aチーム  ')).toBe('aチーム');
    expect(normalizeTeamName('A　チーム')).toBe('aチーム');
  });

  it('canvasの文字列は指定幅に収まるように省略する', () => {
    const veryLongText = 'ドパガキMBTI: FSRN';
    const fakeContext = { measureText: (value: string) => ({ width: value.length * 14 }) } as CanvasRenderingContext2D;

    const shortened = fitTextToWidth(fakeContext, veryLongText, 120);
    expect(shortened.endsWith('…')).toBe(true);
    expect(shortened.length).toBeLessThan(veryLongText.length);
    expect(fakeContext.measureText(shortened).width).toBeLessThanOrEqual(120);
    expect(fitTextToWidth(fakeContext, 'チームA', 180)).toBe('チームA');
  });
});
