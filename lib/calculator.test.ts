import { describe, expect, it } from 'vitest';
import { dailyHours, makeRow, mbtiFor, parseDuration, totalPoints } from './calculator';
import { extractDurationTexts, parseScreenTimeText } from './screenTimeOcr';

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
  it('OCRの同一行・別行の時間表記をアプリごとに抽出する', () => expect(parseScreenTimeText('スクリーンタイム\nYouTube 1時間30分\nTikTok\n45分\n合計 2時間15分')).toEqual([
    { appName: 'YouTube', durationText: '1時間30分', hours: 1.5 },
    { appName: 'TikTok', durationText: '45分', hours: 0.75 },
  ]));
  it('右側の時間欄から抽出した時間でアプリ名を補完する', () => expect(parseScreenTimeText('スクリーンタイム\nYouTube\nTikTok', extractDurationTexts('1時間30分\n45分'))).toEqual([
    { appName: 'YouTube', durationText: '1時間30分', hours: 1.5 },
    { appName: 'TikTok', durationText: '45分', hours: 0.75 },
  ]));
  it('OCRの英字時間表記も解釈する', () => expect(parseScreenTimeText('YouTube 1h 30m\nTikTok 45m')).toEqual([
    { appName: 'YouTube', durationText: '1時間30分', hours: 1.5 },
    { appName: 'TikTok', durationText: '45分', hours: 0.75 },
  ]));
  it('4軸の回答から16通りのMBTIコードを判定する', () => expect(mbtiFor([
    { axis: 'F', points: 2 }, { axis: 'S', points: 2 }, { axis: 'R', points: 2 }, { axis: 'N', points: 2 },
  ])).toBe('FSRN'));
  it('反対側の回答も正しく判定する', () => expect(mbtiFor([
    { axis: 'D', points: 2 }, { axis: 'P', points: 2 }, { axis: 'A', points: 2 }, { axis: 'M', points: 2 },
  ])).toBe('DPAM'));
});
