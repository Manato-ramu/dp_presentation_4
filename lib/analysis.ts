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

  let analysis = `${mbti}のあなたは、${focus}を持ち、${rhythm}です。${direction}があり、${timing}タイプ。`;
  const lowToneOptions = [
    '全体としてかなり整っていて、スマホの使い方は比較的コントロールできている状態です。',
    'かなり良いバランスです。今の習慣を維持できれば、さらに安心して使えそうです。',
    '落ち着いていて、必要な時だけ上手に使えているタイプです。',
  ];
  const midToneOptions = [
    'あと少しだけ気を使えば、かなり良い状態を保てそうです。',
    '少しの工夫で、スマホの支配力を下げられる可能性があります。',
    'ここからの調整で、使い方をぶれなくできる状態です。',
  ];
  const highToneOptions = [
    'ドパガキ度がかなり高くなっていて、気づかないうちに時間を消費しやすい状態です。注意が必要です。',
    'スマホの影響力が強くなっていて、集中や自律が揺らぎやすいです。強い対策が必要です。',
    'この水準だと、意志よりも反射で使ってしまうリスクが高く、注意が必要です。',
  ];
  const dangerToneOptions = [
    'ドパガキ度が非常に高く、生活のリズムや集中力に強い負担がかかっている危険な状態です。',
    'スマホ依存の強さがかなり目立っていて、今のままでは後戻りしにくくなります。注意が必要です。',
    'ここまでくると、気づいた時には時間を失っている可能性が高く、危険な水準です。',
  ];

  if (total <= 10) {
    analysis += lowToneOptions[Math.floor(Math.random() * lowToneOptions.length)];
  } else if (total <= 30) {
    analysis += midToneOptions[Math.floor(Math.random() * midToneOptions.length)];
  } else if (total <= 50) {
    analysis += highToneOptions[Math.floor(Math.random() * highToneOptions.length)];
  } else {
    analysis += dangerToneOptions[Math.floor(Math.random() * dangerToneOptions.length)];
  }

  const lowStepOptions = [
    '今の習慣を維持しながら、いいバランスを続けることが大事です。',
    '1日の中で少しだけ「思い出す時間」を作ると、今の良い習慣を維持しやすくなります。',
    '使う前に一度だけ「これは本当に必要か」を考えるだけでも、習慣を続けやすいです。',
  ];
  const midStepOptions = [
    '1回だけスマホを開く前に、やることを決めて習慣として続けましょう。',
    '使い始める前に10分だけタイマーをセットして、整えた時間を大切にしましょう。',
    '今日は「まず一つ」の作業を先に決めると、ズレにくくなります。',
  ];
  const highStepOptions = [
    '今すぐ「10分だけ使う」をルールにして、スマホの利用を一段制限しましょう。',
    '今すぐ通知をオフにして、最初にやることを固定するだけでも強く効きます。',
    '今すぐ気分で開く前に、目的を一文で決める習慣を取り入れてください。',
  ];
  const dangerStepOptions = [
    '今すぐスマホの使用を一時的にやめて、最優先の作業か休憩に切り替えることが必要です。',
    '今すぐスマホを別の場所に置いて、最初の30分を本当に大事なことに使ってください。',
    '今のままでは時間が溶けるので、使用時間を今すぐ制限して一気に環境を整えましょう。',
  ];

  let firstStep = mbti[2] === 'R' ? 'スマホを開く前に「何をするか」を一言だけ決める' : mbti[1] === 'S' ? '使い始める前に15分のタイマーを1回だけ設定する' : '今日いちばん大切な用途を1つだけ先に終わらせる';

  if (total <= 10) {
    firstStep = lowStepOptions[Math.floor(Math.random() * lowStepOptions.length)];
  } else if (total <= 30) {
    firstStep = midStepOptions[Math.floor(Math.random() * midStepOptions.length)];
  } else if (total <= 50) {
    firstStep = highStepOptions[Math.floor(Math.random() * highStepOptions.length)];
  } else {
    firstStep = dangerStepOptions[Math.floor(Math.random() * dangerStepOptions.length)];
  }

  analysis += topApp?.appName ? `今回のDpでは${topApp.appName}の影響が最も大きく、合計は${total.toFixed(1)} Dpでした。` : 'アプリの入力が増えるほど、より具体的な傾向を確認できます。';

  return { analysis, firstStep };
}