'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import type { AnalyzeResult } from '../lib/analysis';
import { GENRES, MBTI_QUESTIONS, makeRow, mbtiFor, totalPoints, type Genre, type MbtiAnswer, type Period, type ScreenTimeRow } from '../lib/calculator';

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
  const [rows, setRows] = useState<ScreenTimeRow[]>([makeRow({ id: crypto.randomUUID(), appName: '', durationText: '0', hours: 0, genre: '未分類' })]);
  const [period, setPeriod] = useState<Period>('daily');
  const [answers, setAnswers] = useState<Record<number, MbtiAnswer>>({});
  const [analysisResult, setAnalysisResult] = useState<AnalyzeResult | null>(null);
  const [error, setError] = useState('');
  const savedResult = useRef(false);
  const total = useMemo(() => totalPoints(rows, period), [rows, period]);
  const mbti = mbtiFor(Object.values(answers));
  const displayTotal = analysisResult?.total ?? total;
  const displayMbti = analysisResult?.mbti ?? mbti;
  const insight = analysisResult?.insight;
  const averagePoints = leaderboard.length === 0 ? null : leaderboard.reduce((sum, entry) => sum + entry.points, 0) / leaderboard.length;

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LEADERBOARD_KEY);
      if (stored) setLeaderboard(JSON.parse(stored) as LeaderboardEntry[]);
    } catch { setLeaderboard([]); }
  }, []);

  useEffect(() => {
    if (screen !== 'result' || savedResult.current || !name.trim()) return;
    if (!analysisResult) return;
    const entry: LeaderboardEntry = { id: crypto.randomUUID(), name: name.trim().slice(0, 30), points: analysisResult.total, mbti: analysisResult.mbti, createdAt: new Date().toISOString() };
    const next = [...leaderboard, entry].sort((a, b) => b.points - a.points).slice(0, 50);
    savedResult.current = true;
    setLeaderboard(next);
    window.localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(next));
  }, [screen, name, analysisResult, leaderboard]);

  function updateRow(id: string, patch: Partial<ScreenTimeRow>) {
    setRows((current) => current.map((row) => {
      if (row.id !== id) return row;
      const next = { ...row, ...patch };
      return makeRow({ id: next.id, appName: next.appName, durationText: next.durationText, hours: next.hours, genre: next.genre });
    }));
  }
  function addRow() { setRows((current) => [...current, makeRow({ id: crypto.randomUUID(), appName: '', durationText: '0', hours: 0, genre: '未分類' })]); }
  function reset() { setRows([makeRow({ id: crypto.randomUUID(), appName: '', durationText: '0', hours: 0, genre: '未分類' })]); setAnswers({}); setAnalysisResult(null); setName(''); savedResult.current = false; setScreen('upload'); setError(''); }
  function updateAppName(id: string, appName: string) { updateRow(id, { appName, genre: APP_GENRES[appName] || '未分類' }); }
  async function showResult() {
    setError('');
    try {
      const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows, period, answers: Object.values(answers) }) });
      if (!response.ok) throw new Error('分析に失敗しました');
      setAnalysisResult(await response.json() as AnalyzeResult);
      setScreen('result');
    } catch { setError('分析に失敗しました。もう一度お試しください。'); }
  }

  return <main className="shell">
    <header className="topbar"><div className="brand-mark"><Image src="/logo.png" alt="ドパガキチェッカー" width={180} height={100} priority /></div><div><p className="eyebrow">SCREEN TIME CHECK</p><h1>ドパガキチェッカー</h1></div><span className="version">v1.0</span></header>
    {screen === 'upload' && <section className="intro"><p className="kicker">そこのドパガキ、止まりなさい！</p><h2>君のドパり具合、<br /><em>知りたくないか？</em></h2><p className="lead">アプリ名と使用時間を入力し、あなたのドパガキMBTIを見つけましょう。</p>
      <label className="name-field">あなたの名前<input aria-label="名前" value={name} maxLength={30} placeholder="ニックネーム" onChange={(event) => setName(event.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button button-primary full" disabled={!name.trim()} onClick={() => setScreen('review')}>入力をはじめる　→</button>
      <p className="privacy">名前と診断結果は、この端末のランキング表示にのみ保存されます。</p>
      <div className="leaderboard"><div className="leaderboard-heading"><div><p className="kicker">LOCAL RANKING</p><h3>Dp値ランキング</h3></div><span>BEST 50</span></div>{leaderboard.length === 0 ? <p className="empty-ranking">まだランキングがありません。最初の診断者になろう。</p> : <><ol>{leaderboard.map((entry, index) => <li key={entry.id}><b>{index + 1}</b><span>{entry.name}</span><strong>{entry.points.toFixed(1)} Dp</strong><code>{entry.mbti}</code></li>)}</ol><p className="average-points">参加者の平均：<strong>{averagePoints?.toFixed(1)} Dp</strong></p></>}<small>この端末に保存されたランキングです。</small></div>
    </section>}

    {screen === 'review' && <section className="review"><div className="section-heading"><div><p className="kicker">STEP 2 / 入力</p><h2>使用時間を入力して、<br />Dpを確認しよう。</h2></div><span className="step-dot">02</span></div>
      <div className="notice">アプリ名と使用時間を入力してください。候補にあるアプリはジャンルが自動で選択されます。</div>
      <label className="period-control">対象期間<select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>{Object.entries(periodLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {period === 'weekly' && <p className="conversion">週合計から1日平均へ換算しました</p>}
      <div className="table-wrap"><table><thead><tr><th>アプリ</th><th>使用時間（分）</th><th>ジャンル</th><th>Dp</th><th /></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><input list="app-names" aria-label="アプリ名" placeholder="アプリ名を入力" value={row.appName} onChange={(event) => updateAppName(row.id, event.target.value)} /></td><td><input type="number" min="0" step="1" inputMode="numeric" aria-label="使用時間（分）" value={row.durationText} onChange={(event) => { const value = event.target.value; updateRow(row.id, { durationText: value, hours: value === '' ? 0 : Number(value) / 60 }); }} /><small>{row.hours.toFixed(2)} h</small></td><td><select aria-label="ジャンル" value={row.genre} onChange={(event) => updateRow(row.id, { genre: event.target.value as ScreenTimeRow['genre'] })}>{GENRES.map((genre) => <option key={genre}>{genre}</option>)}</select></td><td className={row.points < 0 ? 'negative' : ''}>{row.points.toFixed(1)}</td><td><button className="icon-button" aria-label="削除" onClick={() => setRows(rows.filter((item) => item.id !== row.id))}>×</button></td></tr>)}</tbody></table></div><datalist id="app-names">{APP_NAMES.map((name) => <option key={name} value={name} />)}</datalist>
      <button className="add-row" onClick={addRow}>＋ アプリを追加</button>
      <div className="sticky-total"><div><span>1日あたりの合計</span><strong>{total.toFixed(1)} <small>Dp</small></strong></div></div>
      <button className="button button-primary full" onClick={() => setScreen('quiz')}>Dpを確定してアンケートへ　→</button><button className="text-button" onClick={reset}>← 最初から入力する</button>
    </section>}

    {screen === 'quiz' && <section className="quiz"><div className="section-heading"><div><p className="kicker">STEP 3 / MBTI</p><h2>あなたのタイプを<br />見つけよう。</h2></div><span className="step-dot">03</span></div><div className="notice">{MBTI_QUESTIONS.length}問に答えると、4つの軸からドパガキMBTIを判定します。</div>{error && <p className="error" role="alert">{error}</p>}{MBTI_QUESTIONS.map((item, index) => <fieldset className="question" key={item.question}><legend>Q{index + 1}. {item.question}</legend><div className="answer-grid">{item.options.map((option) => <label className={`answer-option ${answers[index]?.axis === option.axis && answers[index]?.points === option.points ? 'selected' : ''}`} key={option.label}><input type="radio" name={`q-${index}`} checked={answers[index]?.axis === option.axis && answers[index]?.points === option.points} onChange={() => setAnswers((current) => ({ ...current, [index]: { axis: option.axis, points: option.points } }))} />{option.label}</label>)}</div></fieldset>)}<button className="button button-primary full" disabled={Object.keys(answers).length < MBTI_QUESTIONS.length} onClick={() => void showResult()}>結果を見る　→</button><button className="text-button" onClick={() => setScreen('review')}>← Dp入力に戻る</button></section>}

    {screen === 'result' && insight && <section className="result"><p className="kicker">YOUR RESULT</p><h2>診断結果</h2><div className={`score-card result-score result-intensity-${resultIntensity(displayTotal)}`}><span>1日あたりのドパガキポイント</span><strong>{displayTotal.toFixed(1)}<small>Dp</small></strong><div className="mbti-result">ドパガキMBTI <b>{displayMbti}</b></div><p>あなたの回答から導いた、4つの軸のドパガキタイプです。</p></div>
      <div className="result-block"><h3>計算の内訳</h3>{rows.map((row) => <div className="breakdown" key={row.id}><div><strong>{row.appName}</strong><span>{row.hours.toFixed(2)}時間 × {row.rate} Dp</span></div><b className={row.points < 0 ? 'negative' : ''}>{row.points >= 0 ? '+' : ''}{row.points.toFixed(1)}</b></div>)}</div>
      <div className="result-block"><h3>影響が大きいアプリ</h3>{[...rows].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 3).map((row) => <div className="impact" key={row.id}><span>{row.appName}</span><div className="impact-bar"><i style={{ width: `${Math.min(100, Math.abs(row.points) / Math.max(1, Math.abs(total)) * 100)}%` }} /></div><b>{row.points.toFixed(1)} Dp</b></div>)}</div>
      <div className="insight-block"><p className="kicker">PERSONAL INSIGHT</p><h3>AI分析</h3><p>{insight.analysis}</p><div className="first-step"><strong>改善の第一歩</strong><span>{insight.firstStep}</span></div><small>入力したDpとアンケート回答をもとにした、娯楽目的の提案です。</small></div>
      <div className="result-actions"><button className="button button-dark" onClick={() => window.print()}>結果を印刷する</button><button className="button button-outline" onClick={() => navigator.share ? navigator.share({ title: 'ドパガキMBTIの結果', text: `${displayMbti}（${displayTotal.toFixed(1)} Dp）` }) : alert('共有機能はこの端末では利用できません')}>共有する</button></div><p className="disclaimer">これは娯楽目的の診断です。医学的・心理学的な診断ではありません。</p><button className="text-button" onClick={reset}>もう一度診断する</button>
    </section>}
    <footer>© DOPAGAKI CHECKER　/　遊びとしてお楽しみください</footer>
  </main>;
}

function resultIntensity(points: number) {
  const normalized = Math.max(0, Math.min(100, points));
  return Math.min(4, Math.floor(normalized / 20));
}

