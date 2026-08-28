export const GENRES = [
  '未分類', 'TikTok', 'YouTube', 'ゲーム', 'Twitter（現X）', 'ニコニコ動画',
  'Instagram', 'BeReal', 'Setlog', '音楽系', '漫画系', 'ストリーミング配信系',
  '本・読書系', '新聞・ニュース系', '運動・フィットネス系', '勉強・学習系',
] as const;

export type Genre = (typeof GENRES)[number];
export type Period = 'daily' | 'average' | 'weekly';
export type ScreenTimeRow = {
  id: string;
  appName: string;
  durationText: string;
  hours: number;
  genre: Genre;
  rate: number;
  points: number;
};

export const POINTS: Record<Genre, number> = {
  '未分類': 0, TikTok: 10, YouTube: 7, ゲーム: 8, 'Twitter（現X）': 6,
  ニコニコ動画: 5, Instagram: 4, BeReal: 1, Setlog: 2, 音楽系: 1, 漫画系: 3,
  ストリーミング配信系: 2, '本・読書系': -2, '新聞・ニュース系': -4,
  '運動・フィットネス系': -4, '勉強・学習系': -5,
};

export function parseDuration(value: string): number {
  const normalized = value.trim().replace(/時間/g, ':').replace(/分/g, '').replace(/秒/g, '');
  const parts = normalized.split(':').map((part) => Number(part.trim()));
  if (parts.some((part) => Number.isNaN(part))) return 0;
  if (parts.length >= 2) return parts[0] + parts[1] / 60;
  const minutes = Number(normalized);
  return Number.isFinite(minutes) ? minutes / 60 : 0;
}

export function rateFor(appName: string, genre: Genre): number {
  const name = appName.toLowerCase();
  if (name.includes('tiktok')) return POINTS.TikTok;
  if (name.includes('youtube')) return POINTS.YouTube;
  if (name === 'x' || name.includes('twitter')) return POINTS['Twitter（現X）'];
  return POINTS[genre];
}

export function makeRow(input: Omit<ScreenTimeRow, 'rate' | 'points'>): ScreenTimeRow {
  const rate = rateFor(input.appName, input.genre);
  return { ...input, rate, points: input.hours * rate };
}

export function dailyHours(hours: number, period: Period): number {
  return period === 'weekly' ? hours / 7 : hours;
}

export function totalPoints(rows: ScreenTimeRow[], period: Period = 'daily'): number {
  return rows.reduce((sum, row) => sum + row.points, 0) / (period === 'weekly' ? 7 : 1);
}

export type MbtiAxis = 'F' | 'D' | 'S' | 'P' | 'R' | 'A' | 'N' | 'M';
export type MbtiAnswer = { axis: MbtiAxis; points: number };

export const MBTI_QUESTIONS = [
  { question: 'スマホを使うとき、どちらに近い？', options: [{ label: 'ひとつのことをじっくり続ける', axis: 'F', points: 2 }, { label: 'だいたいひとつに集中する', axis: 'F', points: 1 }, { label: 'いくつかを並行して進める', axis: 'D', points: 1 }, { label: '次々と興味を切り替える', axis: 'D', points: 2 }] },
  { question: '新しいアプリを見つけたら？', options: [{ label: '今のアプリを深く使いこむ', axis: 'F', points: 2 }, { label: '今の使い方を少し工夫する', axis: 'F', points: 1 }, { label: 'いくつか試して比べる', axis: 'D', points: 1 }, { label: 'すぐ別のアプリも探す', axis: 'D', points: 2 }] },
  { question: '自由時間の過ごし方は？', options: [{ label: '好きなことを長く楽しむ', axis: 'F', points: 2 }, { label: 'ひとつを中心に楽しむ', axis: 'F', points: 1 }, { label: '複数のことを少しずつ楽しむ', axis: 'D', points: 1 }, { label: 'その時の気分で次々変える', axis: 'D', points: 2 }] },
  { question: '一番集中できる時間帯は？', options: [{ label: '🌙 夜（20時以降）', axis: 'N', points: 2 }, { label: '夕方', axis: 'N', points: 1 }, { label: '午前', axis: 'M', points: 1 }, { label: '朝', axis: 'M', points: 2 }] },
  { question: '寝る前の30分は何をすることが多い？', options: [{ label: 'ショート動画・SNS', axis: 'N', points: 2 }, { label: 'YouTube・ゲーム', axis: 'N', points: 1 }, { label: '読書', axis: 'M', points: 1 }, { label: 'すぐ寝る', axis: 'M', points: 2 }] },
  { question: '休日の起床時間は？', options: [{ label: '10時以降', axis: 'N', points: 2 }, { label: '9時頃', axis: 'N', points: 1 }, { label: '8時頃', axis: 'M', points: 1 }, { label: '7時以前', axis: 'M', points: 2 }] },
  { question: '空き時間ができたら？', options: [{ label: 'TikTok・Shorts', axis: 'R', points: 2 }, { label: 'SNSを見る', axis: 'R', points: 1 }, { label: '本や記事を読む', axis: 'A', points: 1 }, { label: '勉強や趣味を進める', axis: 'A', points: 2 }] },
  { question: 'YouTubeでは何を見る？', options: [{ label: 'Shortsばかり', axis: 'R', points: 2 }, { label: 'おすすめ動画', axis: 'R', points: 1 }, { label: '検索して見る', axis: 'A', points: 1 }, { label: '学習動画', axis: 'A', points: 2 }] },
  { question: 'スマホを開く理由は？', options: [{ label: '気づいたら開いてる', axis: 'R', points: 2 }, { label: '通知が気になる', axis: 'R', points: 1 }, { label: '調べ物', axis: 'A', points: 1 }, { label: '必要な作業', axis: 'A', points: 2 }] },
  { question: '「5分だけ」のつもりが…', options: [{ label: '毎回30分以上', axis: 'S', points: 2 }, { label: 'よくある', axis: 'S', points: 1 }, { label: 'あまりない', axis: 'P', points: 1 }, { label: 'ほぼない', axis: 'P', points: 2 }] },
  { question: '課題はいつ始める？', options: [{ label: '前日', axis: 'S', points: 2 }, { label: '締切近く', axis: 'S', points: 1 }, { label: '数日前', axis: 'P', points: 1 }, { label: 'すぐ取りかかる', axis: 'P', points: 2 }] },
  { question: '一日の予定は？', options: [{ label: 'ノリで決める', axis: 'S', points: 2 }, { label: 'ざっくり', axis: 'S', points: 1 }, { label: 'メモする', axis: 'P', points: 1 }, { label: 'スケジュール管理する', axis: 'P', points: 2 }] },
] as const;

export function mbtiFor(answers: MbtiAnswer[]): string {
  const scores = answers.reduce<Record<MbtiAxis, number>>((result, answer) => {
    result[answer.axis] += answer.points;
    return result;
  }, { F: 0, D: 0, S: 0, P: 0, R: 0, A: 0, N: 0, M: 0 });
  return `${scores.F >= scores.D ? 'F' : 'D'}${scores.S >= scores.P ? 'S' : 'P'}${scores.R >= scores.A ? 'R' : 'A'}${scores.N >= scores.M ? 'N' : 'M'}`;
}
