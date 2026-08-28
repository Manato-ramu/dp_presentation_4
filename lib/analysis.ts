import { makeRow, mbtiFor, parseDuration, totalPoints, type MbtiAnswer, type Period, type ScreenTimeRow } from './calculator';

export type AnalyzeInputRow = Pick<ScreenTimeRow, 'id' | 'appName' | 'durationText' | 'hours' | 'genre'>;

export type AnalyzeRequest = {
  rows: AnalyzeInputRow[];
  period: Period;
  answers: MbtiAnswer[];
};

export type AnalyzeResult = {
  total: number;
  mbti: string;
  insight: { analysis: string; firstStep: string };
};

export function analyze(input: AnalyzeRequest): AnalyzeResult {
  const rows = input.rows.map((row) => makeRow({ ...row, hours: parseDuration(row.durationText) }));
  const total = totalPoints(rows, input.period);
  const mbti = mbtiFor(input.answers);
  return { total, mbti, insight: buildInsight(mbti, rows, total) };
}

function buildInsight(mbti: string, rows: ScreenTimeRow[], total: number) {
  const topApp = [...rows].sort((a, b) => Math.abs(b.points) - Math.abs(a.points))[0];
  const focus = mbti[0] === 'F' ? 'ひとつのことに深く入り込める集中力' : '複数の刺激を切り替えながら動ける柔軟さ';
  const rhythm = mbti[3] === 'N' ? '夜の時間に力を発揮しやすい生活リズム' : '朝から流れを作りやすい生活リズム';
  const direction = mbti[2] === 'R' ? '通知やおすすめに引っ張られやすい傾向' : '目的を決めてスマホを使える傾向';
  const timing = mbti[1] === 'S' ? '勢いがつくと長時間使いやすい' : '使う時間を自分で区切りやすい';
  const firstStep = mbti[2] === 'R' ? 'スマホを開く前に「何をするか」を一言だけ決める' : mbti[1] === 'S' ? '使い始める前に15分のタイマーを1回だけ設定する' : '今日いちばん大切な用途を1つだけ先に終わらせる';
  return {
    analysis: `${mbti}のあなたは、${focus}を持ち、${rhythm}です。${direction}があり、${timing}タイプ。${topApp?.appName ? `今回のDpでは${topApp.appName}の影響が最も大きく、合計は${total.toFixed(1)} Dpでした。` : 'アプリの入力が増えるほど、より具体的な傾向を確認できます。'}`,
    firstStep,
  };
}