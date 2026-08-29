'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { GENRES, MBTI_QUESTIONS, makeRow, mbtiFor, totalPoints, type Genre, type MbtiAnswer, type Period, type ScreenTimeRow } from '../lib/calculator';
import { extractDurationTexts, parseScreenTimeText } from '../lib/screenTimeOcr';

declare global {
  interface Window { Tesseract?: { createWorker: (language: string) => Promise<{ setParameters: (parameters: Record<string, string>) => Promise<void>; recognize: (image: File | HTMLCanvasElement) => Promise<{ data: { text: string } }>; terminate: () => Promise<void> }> } }
}

const periodLabels: Record<Period, string> = { daily: '1日', average: '日平均', weekly: '1週間' };
const APP_GENRES: Record<string, Genre> = { TikTok: 'TikTok', YouTube: 'YouTube', ゲーム: 'ゲーム', 'Twitter（現X）': 'Twitter（現X）', ニコニコ動画: 'ニコニコ動画', Instagram: 'Instagram', BeReal: 'BeReal', Setlog: 'Setlog', 音楽系: '音楽系', 漫画系: '漫画系', ストリーミング配信系: 'ストリーミング配信系', '本・読書系': '本・読書系', '新聞・ニュース系': '新聞・ニュース系', '運動・フィットネス系': '運動・フィットネス系', '勉強・学習系': '勉強・学習系' };
const APP_NAMES = Object.keys(APP_GENRES);
const LEADERBOARD_KEY = 'dopagaki-checker-leaderboard';

type LeaderboardEntry = { id: string; name: string; points: number; mbti: string; createdAt: string };

type Screen = 'upload' | 'review' | 'quiz' | 'result';

export default function Home() {
  const [screen, setScreen] = useState<Screen>('upload');
  const [name, setName] = useState('');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [rows, setRows] = useState<ScreenTimeRow[]>([makeRow({ id: crypto.randomUUID(), appName: '', durationText: '0分', hours: 0, genre: '未分類' })]);
  const [period, setPeriod] = useState<Period>('daily');
  const [answers, setAnswers] = useState<Record<number, MbtiAnswer>>({});
  const [error, setError] = useState('');
  const [ocrStatus, setOcrStatus] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const savedResult = useRef(false);
  const total = useMemo(() => totalPoints(rows, period), [rows, period]);
  const mbti = mbtiFor(Object.values(answers));
  const insight = useMemo(() => buildInsight(mbti, rows, total), [mbti, rows, total]);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LEADERBOARD_KEY);
      if (stored) setLeaderboard(JSON.parse(stored) as LeaderboardEntry[]);
    } catch { setLeaderboard([]); }
  }, []);

  useEffect(() => {
    if (screen !== 'result' || savedResult.current || !name.trim()) return;
    const entry: LeaderboardEntry = { id: crypto.randomUUID(), name: name.trim().slice(0, 30), points: total, mbti, createdAt: new Date().toISOString() };
    const next = [...leaderboard, entry].sort((a, b) => b.points - a.points).slice(0, 50);
    savedResult.current = true;
    setLeaderboard(next);
    window.localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(next));
  }, [screen, name, total, mbti, leaderboard]);

  function updateRow(id: string, patch: Partial<ScreenTimeRow>) {
    setRows((current) => current.map((row) => {
      if (row.id !== id) return row;
      const next = { ...row, ...patch };
      return makeRow({ id: next.id, appName: next.appName, durationText: next.durationText, hours: next.hours, genre: next.genre });
    }));
  }
  function addRow() { setRows((current) => [...current, makeRow({ id: crypto.randomUUID(), appName: '新しいアプリ', durationText: '0分', hours: 0, genre: '未分類' })]); }
  function reset() { setRows([makeRow({ id: crypto.randomUUID(), appName: '', durationText: '0分', hours: 0, genre: '未分類' })]); setAnswers({}); setName(''); savedResult.current = false; setScreen('upload'); setError(''); setOcrStatus(''); setOcrText(''); setImagePreview(''); }
  function updateAppName(id: string, appName: string) { updateRow(id, { appName, genre: APP_GENRES[appName] || '未分類' }); }
  async function preprocessImage(file: File, timeOnly = false) {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image(); element.onload = () => resolve(element); element.onerror = () => reject(new Error('画像を読み込めませんでした。')); element.src = URL.createObjectURL(file);
    });
    const scale = 2;
    const canvas = document.createElement('canvas');
    const sourceX = timeOnly ? Math.floor(image.naturalWidth * 0.35) : 0;
    const sourceWidth = timeOnly ? image.naturalWidth - sourceX : image.naturalWidth;
    canvas.width = sourceWidth * scale; canvas.height = image.naturalHeight * scale;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('画像の前処理に失敗しました。');
    context.imageSmoothingEnabled = false; context.drawImage(image, sourceX, 0, sourceWidth, image.naturalHeight, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    for (let index = 0; index < pixels.data.length; index += 4) {
      const brightness = pixels.data[index] * 0.299 + pixels.data[index + 1] * 0.587 + pixels.data[index + 2] * 0.114;
      const contrasted = Math.max(0, Math.min(255, (brightness - 128) * 1.8 + 128));
      const binary = contrasted > 172 ? 255 : 0;
      pixels.data[index] = binary; pixels.data[index + 1] = binary; pixels.data[index + 2] = binary;
    }
    context.putImageData(pixels, 0, 0);
    URL.revokeObjectURL(image.src);
    return canvas;
  }
  async function analyzeImage(file: File) {
    setError(''); setOcrStatus('画像を読み込んでいます…'); setImagePreview(URL.createObjectURL(file));
    try {
      if (!window.Tesseract) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script'); script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; script.onload = () => resolve(); script.onerror = () => reject(new Error('OCRエンジンを読み込めませんでした')); document.body.appendChild(script);
        });
      }
      if (!window.Tesseract) throw new Error('OCRエンジンを利用できません');
      setOcrStatus('画像を拡大して二値化しています…');
      const processedImage = await preprocessImage(file);
      setOcrStatus('前処理した画像を解析しています…');
      const worker = await window.Tesseract.createWorker('jpn');
      const processedResult = await worker.recognize(processedImage);
      let recognizedText = processedResult.data.text;
      let extracted = parseScreenTimeText(recognizedText);
      setOcrStatus('右側の時間欄を切り出して再解析しています…');
      const timeRegion = await preprocessImage(file, true);
      await worker.setParameters({
        tessedit_pageseg_mode: '6',
        tessedit_char_whitelist: '0123456789時間分hHmMiInN.:',
        preserve_interword_spaces: '1',
      });
      const timeResult = await worker.recognize(timeRegion);
      const durations = extractDurationTexts(timeResult.data.text);
      extracted = parseScreenTimeText(recognizedText, durations);
      if (!extracted.length) {
        setOcrStatus('通常の画像でも再解析しています…');
        const originalResult = await worker.recognize(file);
        recognizedText = originalResult.data.text;
        extracted = parseScreenTimeText(recognizedText);
      }
      await worker.terminate();
      setOcrText(recognizedText);
      if (!extracted.length) throw new Error('アプリ名と使用時間を読み取れませんでした。画像を確認するか、手入力してください。');
      setRows(extracted.map((row) => makeRow({ id: crypto.randomUUID(), appName: row.appName, durationText: row.durationText, hours: row.hours, genre: APP_GENRES[row.appName] || '未分類' })));
      setOcrStatus(`${extracted.length}件を読み取りました。内容を確認・修正してください。`);
    } catch (caught) { setOcrStatus(''); setError(caught instanceof Error ? caught.message : '画像解析に失敗しました。'); }
  }

  return <main className="shell">
    <header className="topbar"><div className="brand-mark">DP</div><div><p className="eyebrow">SCREEN TIME CHECK</p><h1>ドパガキチェッカー</h1></div><span className="version">v1.0</span></header>
    {screen === 'upload' && <section className="intro"><p className="kicker">あなたのスマホ時間を、楽しく見える化</p><h2>名前を入力して、<br /><em>Dp</em>でチェック。</h2><p className="lead">アプリ名と使用時間を入力し、あなたのドパガキMBTIを見つけましょう。</p>
      <label className="name-field">あなたの名前<input aria-label="名前" value={name} maxLength={30} placeholder="ニックネーム" onChange={(event) => setName(event.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button button-primary full" disabled={!name.trim()} onClick={() => setScreen('review')}>入力をはじめる　→</button>
      <p className="privacy">入力内容はこの画面の診断にのみ使用します。</p>
      <div className="leaderboard"><div className="leaderboard-heading"><div><p className="kicker">LOCAL RANKING</p><h3>Dp値ランキング</h3></div><span>BEST 50</span></div>{leaderboard.length === 0 ? <p className="empty-ranking">まだランキングがありません。最初の診断者になろう。</p> : <ol>{leaderboard.map((entry, index) => <li key={entry.id}><b>{index + 1}</b><span>{entry.name}</span><strong>{entry.points.toFixed(1)} Dp</strong><code>{entry.mbti}</code></li>)}</ol>}<small>この端末に保存されたランキングです。</small></div>
    </section>}

    {screen === 'review' && <section className="review"><div className="section-heading"><div><p className="kicker">STEP 2 / 入力</p><h2>使用時間を入力して、<br />Dpを確認しよう。</h2></div><span className="step-dot">02</span></div>
      <div className="notice">スクリーンタイムのスクショを解析できます。読み取り後の内容は必ず確認してください。</div>
      <label className="upload-zone">{imagePreview ? <img className="image-preview" src={imagePreview} alt="選択したスクリーンタイムのスクリーンショット" /> : <><span className="upload-icon">↥</span><strong>スクショを選択</strong><span>iPhone / Androidの画像に対応</span></>}<input className="file-input" type="file" accept="image/*" onChange={(event) => { const file = event.target.files?.[0]; if (file) void analyzeImage(file); }} /></label>
      {ocrStatus && <p className="analysis-status status-local"><b>画像解析</b><span>{ocrStatus}</span></p>}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="manual-start" onClick={() => { setOcrStatus(''); setError(''); }}><span className="manual-icon">⌨</span><strong>手入力で続ける</strong><span>スクショがない場合はこちら</span></button>
      {ocrText && <details className="raw-output"><summary>読み取った文字を確認</summary><pre>{ocrText}</pre></details>}
      <label className="period-control">対象期間<select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>{Object.entries(periodLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {period === 'weekly' && <p className="conversion">週合計から1日平均へ換算しました</p>}
      <div className="table-wrap"><table><thead><tr><th>アプリ</th><th>使用時間</th><th>ジャンル</th><th>Dp</th><th /></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><input list="app-names" aria-label="アプリ名" placeholder="アプリ名を入力" value={row.appName} onChange={(event) => updateAppName(row.id, event.target.value)} /></td><td><input aria-label="使用時間" value={row.durationText} onChange={(event) => { const value = event.target.value; updateRow(row.id, { durationText: value, hours: parseDurationForInput(value) }); }} /><small>{row.hours.toFixed(2)} h</small></td><td><select aria-label="ジャンル" value={row.genre} onChange={(event) => updateRow(row.id, { genre: event.target.value as ScreenTimeRow['genre'] })}>{GENRES.map((genre) => <option key={genre}>{genre}</option>)}</select></td><td className={row.points < 0 ? 'negative' : ''}>{row.points.toFixed(1)}</td><td><button className="icon-button" aria-label="削除" onClick={() => setRows(rows.filter((item) => item.id !== row.id))}>×</button></td></tr>)}</tbody></table></div><datalist id="app-names">{APP_NAMES.map((name) => <option key={name} value={name} />)}</datalist>
      <button className="add-row" onClick={addRow}>＋ アプリを追加</button>
      <div className="sticky-total"><div><span>1日あたりの合計</span><strong>{total.toFixed(1)} <small>Dp</small></strong></div></div>
      <button className="button button-primary full" onClick={() => setScreen('quiz')}>Dpを確定してアンケートへ　→</button><button className="text-button" onClick={reset}>← 最初から入力する</button>
    </section>}

    {screen === 'quiz' && <section className="quiz"><div className="section-heading"><div><p className="kicker">STEP 3 / MBTI</p><h2>あなたのタイプを<br />見つけよう。</h2></div><span className="step-dot">03</span></div><div className="notice">9問に答えると、4つの軸からドパガキMBTIを判定します。</div>{MBTI_QUESTIONS.map((item, index) => <fieldset className="question" key={item.question}><legend>Q{index + 1}. {item.question}</legend><div className="answer-grid">{item.options.map((option) => <label className={`answer-option ${answers[index]?.axis === option.axis && answers[index]?.points === option.points ? 'selected' : ''}`} key={option.label}><input type="radio" name={`q-${index}`} checked={answers[index]?.axis === option.axis && answers[index]?.points === option.points} onChange={() => setAnswers((current) => ({ ...current, [index]: { axis: option.axis, points: option.points } }))} />{option.label}</label>)}</div></fieldset>)}<button className="button button-primary full" disabled={Object.keys(answers).length < MBTI_QUESTIONS.length} onClick={() => setScreen('result')}>結果を見る　→</button><button className="text-button" onClick={() => setScreen('review')}>← Dp入力に戻る</button></section>}

    {screen === 'result' && <section className="result"><p className="kicker">YOUR RESULT</p><h2>診断結果</h2><div className="score-card result-score"><span>1日あたりのドパガキポイント</span><strong>{total.toFixed(1)}<small>Dp</small></strong><div className="mbti-result">ドパガキMBTI <b>{mbti}</b></div><p>あなたの回答から導いた、4つの軸のドパガキタイプです。</p></div>
      <div className="result-block"><h3>計算の内訳</h3>{rows.map((row) => <div className="breakdown" key={row.id}><div><strong>{row.appName}</strong><span>{row.hours.toFixed(2)}時間 × {row.rate} Dp</span></div><b className={row.points < 0 ? 'negative' : ''}>{row.points >= 0 ? '+' : ''}{row.points.toFixed(1)}</b></div>)}</div>
      <div className="result-block"><h3>影響が大きいアプリ</h3>{[...rows].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 3).map((row) => <div className="impact" key={row.id}><span>{row.appName}</span><div className="impact-bar"><i style={{ width: `${Math.min(100, Math.abs(row.points) / Math.max(1, Math.abs(total)) * 100)}%` }} /></div><b>{row.points.toFixed(1)} Dp</b></div>)}</div>
      <div className="insight-block"><p className="kicker">PERSONAL INSIGHT</p><h3>AI分析</h3><p>{insight.analysis}</p><div className="first-step"><strong>改善の第一歩</strong><span>{insight.firstStep}</span></div><small>入力したDpとアンケート回答をもとにした、娯楽目的の提案です。</small></div>
      <div className="result-actions"><button className="button button-dark" onClick={() => window.print()}>結果を印刷する</button><button className="button button-outline" onClick={() => navigator.share ? navigator.share({ title: 'ドパガキMBTIの結果', text: `${mbti}（${total.toFixed(1)} Dp）` }) : alert('共有機能はこの端末では利用できません')}>共有する</button></div><p className="disclaimer">これは娯楽目的の診断です。医学的・心理学的な診断ではありません。</p><button className="text-button" onClick={reset}>もう一度診断する</button>
    </section>}
    <footer>© DOPAGAKI CHECKER　/　遊びとしてお楽しみください</footer>
  </main>;
}

function parseDurationForInput(value: string) { const match = value.match(/(?:(\d+(?:\.\d+)?)時間)?\s*(?:(\d+(?:\.\d+)?)分)?/); if (!match || (!match[1] && !match[2])) return 0; return Number(match[1] || 0) + Number(match[2] || 0) / 60; }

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
