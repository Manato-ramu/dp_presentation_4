'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import type { EpisodeEntry } from '../lib/supabase';
import type { AnalyzeResult } from '../lib/analysis';
import { GENRES, MBTI_QUESTIONS, PERSONALITY_TYPE_ROWS, makeRow, mbtiFor, personalityTypeOf, totalPoints, type Genre, type MbtiAnswer, type Period, type ScreenTimeRow } from '../lib/calculator';
import { dedupeLeaderboardEntries } from '../lib/ranking';

const periodLabels: Record<Period, string> = { daily: '1日', average: '日平均', weekly: '1週間' };
const APP_GENRES: Record<string, Genre> = { TikTok: 'TikTok', YouTube: 'YouTube', ゲーム: 'ゲーム', 'Twitter（現X）': 'Twitter（現X）', Spotify: '音楽系', 'Apple Music': '音楽系', ニコニコ動画: 'ニコニコ動画', Instagram: 'Instagram', BeReal: 'BeReal', Setlog: 'Setlog', 音楽系: '音楽系', 漫画系: '漫画系', ストリーミング配信系: 'ストリーミング配信系', '本・読書系': '本・読書系', '新聞・ニュース系': '新聞・ニュース系', '運動・フィットネス系': '運動・フィットネス系', '勉強・学習系': '勉強・学習系' };
const APP_ICONS: Record<string, string> = {
  TikTok: 'https://svgl.app/library/tiktok-icon-light.svg',
  YouTube: 'https://svgl.app/library/youtube.svg',
  ゲーム: 'https://svgl.app/library/playstation.svg',
  'Twitter（現X）': 'https://svgl.app/library/x.svg',
  Spotify: 'https://svgl.app/library/spotify.svg',
  'Apple Music': 'https://svgl.app/library/apple-music-icon.svg',
  ニコニコ動画: 'https://svgl.app/library/niconico.svg',
  Instagram: 'https://svgl.app/library/instagram-icon.svg',
  BeReal: 'https://svgl.app/library/bereal.svg',
  Setlog: 'https://svgl.app/library/clickup.svg',
  音楽系: 'https://svgl.app/library/spotify.svg',
  漫画系: 'https://svgl.app/library/book-open.svg',
  ストリーミング配信系: 'https://svgl.app/library/youtube.svg',
  '本・読書系': 'https://svgl.app/library/book.svg',
  '新聞・ニュース系': 'https://svgl.app/library/newspaper.svg',
  '運動・フィットネス系': 'https://svgl.app/library/fitbit.svg',
  '勉強・学習系': 'https://svgl.app/library/brain.svg',
};
const APP_NAMES = Object.keys(APP_GENRES);
const DEFAULT_APP_CANDIDATES = ['TikTok', 'YouTube', 'ゲーム', 'Instagram', 'Twitter（現X）', 'Spotify', 'Apple Music'];
const LEADERBOARD_KEY = 'dopagaki-checker-leaderboard';

function createInitialRows(): ScreenTimeRow[] {
  const presetRows = DEFAULT_APP_CANDIDATES.map((appName) => makeRow({
    id: crypto.randomUUID(),
    appName,
    durationText: '0',
    hours: 0,
    genre: APP_GENRES[appName] || '未分類',
  }));

  return [
    ...presetRows,
    makeRow({ id: crypto.randomUUID(), appName: '', durationText: '0', hours: 0, genre: '未分類' }),
  ];
}

type LeaderboardEntry = { id: string; name: string; points: number; mbti: string; createdAt: string };
type TeamRankingEntry = { teamName: string; averagePoints: number; memberCount: number; lastUpdated: string };
type RankingResponse = { entries: LeaderboardEntry[]; average: number | null; teamEntries?: TeamRankingEntry[]; teamAverage?: number | null };

type Screen = 'upload' | 'review' | 'quiz' | 'result';

export default function Home() {
  const [screen, setScreen] = useState<Screen>('upload');
  const [name, setName] = useState('');
  const [teamName, setTeamName] = useState('');
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [teamLeaderboard, setTeamLeaderboard] = useState<TeamRankingEntry[]>([]);
  const [episodes, setEpisodes] = useState<EpisodeEntry[]>([]);
  const [episodeText, setEpisodeText] = useState('');
  const [rows, setRows] = useState<ScreenTimeRow[]>(createInitialRows());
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
  const axisSummary = useMemo(() => buildAxisSummary(answers), [answers]);
  const typeProfile = personalityTypeOf(displayMbti);
  const currentTypeCode = displayMbti.toUpperCase();
  const dpRank = getDpRank(displayTotal);
  const resultRankClass = {
    セロガキ: 'rank-segokaki',
    ドパガキ予備軍: 'rank-prep',
    ドパガキ: 'rank-dopagaki',
    ドパ神: 'rank-dopagami',
  }[dpRank] ?? 'rank-dopagaki';
  const impactRows = useMemo(() => [...rows].map((row) => ({ ...row, impact: Math.abs(row.points) })).sort((a, b) => b.impact - a.impact).slice(0, 3), [rows]);
  const impactTotal = impactRows.reduce((sum, row) => sum + row.impact, 0) || 1;
  const impactChart = useMemo(() => {
    if (impactRows.length === 0) return 'conic-gradient(#dfeee5 0deg 360deg)';
    let start = 0;
    const palette = ['#20b870', '#53d49a', '#cfe7d9'];
    const segments = impactRows.map((row, index) => {
      const end = start + (row.impact / impactTotal) * 360;
      const value = `${palette[index % palette.length]} ${start}deg ${end}deg`;
      start = end;
      return value;
    });
    return `conic-gradient(${segments.join(', ')})`;
  }, [impactRows, impactTotal]);
  const averagePoints = leaderboard.length === 0 ? null : leaderboard.reduce((sum, entry) => sum + entry.points, 0) / leaderboard.length;

  useEffect(() => {
    void fetch('/api/ranking').then(async (response) => {
      if (!response.ok) throw new Error('ranking unavailable');
      const data = await response.json() as RankingResponse;
      setLeaderboard(dedupeLeaderboardEntries(data.entries ?? []));
      setTeamLeaderboard(data.teamEntries ?? []);
    }).catch(() => {
      try {
        const stored = window.localStorage.getItem(LEADERBOARD_KEY);
        if (stored) setLeaderboard(dedupeLeaderboardEntries(JSON.parse(stored) as LeaderboardEntry[]));
      } catch { setLeaderboard([]); }
      setTeamLeaderboard([]);
    });

    void fetch('/api/episodes').then(async (response) => {
      if (!response.ok) return;
      const data = await response.json() as { entries?: EpisodeEntry[] };
      setEpisodes(data.entries ?? []);
    }).catch(() => setEpisodes([]));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [screen]);

  useEffect(() => {
    if (screen !== 'result' || savedResult.current || !name.trim()) return;
    if (!analysisResult) return;
    const entry: LeaderboardEntry = { id: crypto.randomUUID(), name: name.trim().slice(0, 30), points: analysisResult.total, mbti: analysisResult.mbti, createdAt: new Date().toISOString() };
    const next = dedupeLeaderboardEntries([...leaderboard, entry]).sort((a, b) => b.points - a.points).slice(0, 50);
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
  function getAppIcon(appName: string, isDefaultRow: boolean) {
    if (!isDefaultRow || !appName) return null;
    const iconUrl = APP_ICONS[appName] ?? 'https://svgl.app/library/browser.svg';
    return <img src={iconUrl} alt="" className="app-logo" />;
  }
  function reset() { setRows(createInitialRows()); setAnswers({}); setAnalysisResult(null); setName(''); savedResult.current = false; setScreen('upload'); setError(''); }
  async function resetRankings() {
    const confirmed = window.confirm('ランキングをリセットしますか？');
    if (!confirmed) return;

    try {
      await fetch('/api/ranking', { method: 'DELETE' });
    } catch {
      // no-op: DB がない場合でもローカルの表示だけをクリアする
    }

    setLeaderboard([]);
    setTeamLeaderboard([]);
    window.localStorage.removeItem(LEADERBOARD_KEY);
  }
  function updateAppName(id: string, appName: string) { updateRow(id, { appName, genre: APP_GENRES[appName] || '未分類' }); }
  async function showResult() {
    setError('');
    try {
      const response = await fetch('/api/analyze', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname: name.trim(), teamName: teamName.trim(), rows, period, answers: Object.values(answers) }) });
      if (!response.ok) throw new Error('分析に失敗しました');
      const result = await response.json() as AnalyzeResult & { rankingSaved?: boolean; teamRankingSaved?: boolean };
      setAnalysisResult(result);
      if (result.rankingSaved) {
        const rankingResponse = await fetch('/api/ranking');
        if (rankingResponse.ok) {
          const data = await rankingResponse.json() as RankingResponse;
          setLeaderboard(dedupeLeaderboardEntries(data.entries ?? []));
          setTeamLeaderboard(data.teamEntries ?? []);
        }
      }
      setScreen('result');
    } catch { setError('分析に失敗しました。もう一度お試しください。'); }
  }

  async function submitEpisode() {
    const content = episodeText.trim();
    if (!name.trim() || content.length < 10) {
      setError('名前を入力して、感想を10文字以上で書いてください。');
      return;
    }

    try {
      const response = await fetch('/api/episodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nickname: name.trim(), teamName: teamName.trim() || '無所属', content, dpValue: displayTotal || 0, moodTag: 'ドパガキ' }),
      });
      if (!response.ok) throw new Error('投稿に失敗しました');
      const data = await response.json() as { entry?: EpisodeEntry };
      if (data.entry) {
        setEpisodes((current) => [data.entry!, ...current].slice(0, 10));
      }
      setEpisodeText('');
      setError('');
    } catch {
      setError('エピソードの投稿に失敗しました。');
    }
  }

  async function toggleLike(episodeId: string) {
    try {
      const response = await fetch('/api/episodes', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ episodeId }),
      });
      if (!response.ok) throw new Error('ハート操作に失敗しました');
      
      // 投稿一覧をリロード
      const getResponse = await fetch('/api/episodes');
      if (getResponse.ok) {
        const data = await getResponse.json() as { entries?: EpisodeEntry[] };
        setEpisodes(data.entries ?? []);
      }
    } catch {
      // エラーを無視（ハート操作の失敗）
    }
  }

  return <main className="shell">
    <header className="topbar"><div className="brand-mark"><Image src="/logo.png" alt="ドパガキチェッカー" width={180} height={100} priority /></div><div><p className="eyebrow">SCREEN TIME CHECK</p><h1>ドパガキチェッカー</h1></div><span className="version">v1.0</span></header>
    {screen === 'upload' && <section className="intro"><p className="kicker">そこのドパガキ、止まりなさい！</p><h2>君のドパり具合、<br /><em>知りたくないか？</em></h2><p className="lead">アプリ名と使用時間を入力し、あなたのドパり具合を可視化しましょう。</p>
      <label className="name-field">あなたの名前<input aria-label="名前" value={name} maxLength={30} placeholder="ニックネーム" onChange={(event) => setName(event.target.value)} /></label>
      <label className="name-field">チーム名<input aria-label="チーム名" value={teamName} maxLength={30} placeholder="チーム名" onChange={(event) => setTeamName(event.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="button button-primary full" disabled={!name.trim()} onClick={() => setScreen('review')}>入力をはじめる　→</button>
      <p className="privacy">名前と診断結果は、この端末のランキング表示にのみ保存されます。</p>
      <div className="leaderboard"><div className="leaderboard-heading"><div><p className="kicker">LOCAL RANKING</p><h3>個人ランキング</h3></div><div className="leaderboard-tools"><span>BEST 50</span><button className="mini-reset-button" onClick={() => void resetRankings()}>リセット</button></div></div>{leaderboard.length === 0 ? <p className="empty-ranking">まだランキングがありません。最初の診断者になろう。</p> : <><ol>{leaderboard.map((entry, index) => <li key={entry.id}><b>{index + 1}</b><span>{entry.name}</span><strong>{entry.points.toFixed(1)} Dp</strong><code>{entry.mbti}</code></li>)}</ol><p className="average-points">参加者の平均：<strong>{averagePoints?.toFixed(1)} Dp</strong></p></>}<small>この端末に保存されたランキングです。</small></div>
      <div className="leaderboard"><div className="leaderboard-heading"><div><p className="kicker">TEAM RANKING</p><h3>チーム平均ランキング</h3></div><div className="leaderboard-tools"><span>BEST 10</span><button className="mini-reset-button" onClick={() => void resetRankings()}>リセット</button></div></div>{teamLeaderboard.length === 0 ? <p className="empty-ranking">まだチームランキングがありません。</p> : <><ol>{teamLeaderboard.map((entry, index) => <li key={`${entry.teamName}-${index}`}><b>{index + 1}</b><span>{entry.teamName}</span><strong>{entry.averagePoints.toFixed(1)} Dp</strong><code>{entry.memberCount}人</code></li>)}</ol></>}<small>チームごとの平均 Dp で並びます。</small></div>
      <div className="episode-section"><h3>ドパガキエピソード</h3>
        <div className="episode-form"><textarea value={episodeText} onChange={(event) => setEpisodeText(event.target.value)} rows={3} placeholder="例：深夜の3時間、気づいたらYouTubeに吸い込まれていた..." maxLength={300} /><button className="button button-dark" onClick={() => void submitEpisode()}>投稿する</button></div>
        <div className="episode-list">{episodes.length === 0 ? <p className="empty-ranking">まだ投稿がありません。あなたのドパガキエピソードを残そう。</p> : episodes.map((entry) => <article className="episode-item" key={entry.id}><div className="episode-header"><strong>{entry.nickname}</strong><span>{entry.teamName}</span></div><p>{entry.content}</p><div className="episode-footer"><span>{entry.dpValue.toFixed(1)} Dp</span><span>{new Date(entry.createdAt).toLocaleDateString('ja-JP')}</span><button className="heart-button" onClick={() => void toggleLike(entry.id)}>❤ {entry.likesCount}</button></div></article>)}</div>
      </div>
    </section>}

    {screen === 'review' && <section className="review"><div className="section-heading"><div><p className="kicker">STEP 2 / 入力</p><h2>使用時間を入力して、<br />Dpを確認しよう。</h2></div><span className="step-dot">02</span></div>
      <div className="notice">よく使うアプリはあらかじめ入っています。時間だけ入力して、必要なら追加でアプリを増やせます。</div>
      <label className="period-control">対象期間<select value={period} onChange={(event) => setPeriod(event.target.value as Period)}>{Object.entries(periodLabels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
      {period === 'weekly' && <p className="conversion">週合計から1日平均へ換算しました</p>}
      <div className="table-wrap"><table><thead><tr><th>アプリ</th><th>使用時間（分）</th><th>ジャンル</th><th /></tr></thead><tbody>{rows.map((row) => {
        const isDefaultRow = DEFAULT_APP_CANDIDATES.includes(row.appName);
        const genreSelect = isDefaultRow ? <span className="genre-readonly">{row.genre}</span> : <select aria-label="ジャンル" value={row.genre} onChange={(event) => updateRow(row.id, { genre: event.target.value as ScreenTimeRow['genre'] })}>{GENRES.map((genre) => <option key={genre}>{genre}</option>)}</select>;
        return (
          <tr key={row.id}><td><div className="app-name-field"><span className="app-icon" aria-hidden="true">{getAppIcon(row.appName, isDefaultRow)}</span><input list="app-names" aria-label="アプリ名" placeholder="アプリ名を入力" value={row.appName} onChange={(event) => updateAppName(row.id, event.target.value)} /></div></td><td><input type="number" min="0" step="1" inputMode="numeric" aria-label="使用時間（分）" value={row.durationText} onChange={(event) => { const value = event.target.value; updateRow(row.id, { durationText: value, hours: value === '' ? 0 : Number(value) / 60 }); }} /></td><td>{genreSelect}</td><td><button className="icon-button" aria-label="削除" onClick={() => setRows(rows.filter((item) => item.id !== row.id))}>×</button></td></tr>
        );
      })}</tbody></table></div><datalist id="app-names">{APP_NAMES.map((name) => <option key={name} value={name} />)}</datalist>
      <button className="add-row" onClick={addRow}>＋ アプリを追加</button>
      <button className="button button-primary full" onClick={() => setScreen('quiz')}>Dpを確定してアンケートへ　→</button><button className="text-button" onClick={reset}>← 最初から入力する</button>
    </section>}

    {screen === 'quiz' && <section className="quiz"><div className="section-heading"><div><p className="kicker">STEP 3 / MBTI</p><h2>あなたのタイプを<br />見つけよう。</h2></div><span className="step-dot">03</span></div><div className="notice">{MBTI_QUESTIONS.length}問に答えると、4つの軸からドパガキMBTIを判定します。</div>{error && <p className="error" role="alert">{error}</p>}{MBTI_QUESTIONS.map((item, index) => <fieldset className="question" key={item.question}><legend>Q{index + 1}. {item.question}</legend><div className="answer-grid">{item.options.map((option) => <label className={`answer-option ${answers[index]?.axis === option.axis && answers[index]?.points === option.points ? 'selected' : ''}`} key={option.label}><input type="radio" name={`q-${index}`} checked={answers[index]?.axis === option.axis && answers[index]?.points === option.points} onChange={() => setAnswers((current) => ({ ...current, [index]: { axis: option.axis, points: option.points } }))} />{option.label}</label>)}</div></fieldset>)}<button className="button button-primary full" disabled={Object.keys(answers).length < MBTI_QUESTIONS.length} onClick={() => void showResult()}>結果を見る　→</button><button className="text-button" onClick={() => setScreen('review')}>← Dp入力に戻る</button></section>}

    {screen === 'result' && insight && <section className={`result ${resultRankClass}`}><p className="kicker">YOUR RESULT</p><h2>診断結果</h2><div className={`score-card result-score result-intensity-${resultIntensity(displayTotal)} ${resultRankClass}`}><span>1日あたりのドパガキポイント</span><strong>{displayTotal.toFixed(1)}<small>Dp</small></strong><div className="dp-rank">{dpRank}</div><div className="mbti-result"><span className="mbti-label">ドパガキMBTI</span><b>{displayMbti}</b></div><div className="type-inline"><span>{typeProfile.code}</span><strong>{typeProfile.name}</strong><small>{typeProfile.trait}</small></div><p>あなたの回答から導いた、4つの軸のドパガキタイプです。</p></div>
      <div className="axis-breakdown"><div className="axis-header"><p className="kicker">AXIS BALANCE</p><h3>四つの軸の傾向</h3></div>{axisSummary.map((axis) => <div className="axis-item" key={axis.label}><div className="axis-meta"><span>{axis.label} ({axis.leftCode}/{axis.rightCode})</span><strong>{axis.leftPercent}% {axis.leftLabel}</strong></div><div className="axis-rail" aria-label={`${axis.label}: ${axis.leftLabel} ${axis.leftPercent}%, ${axis.rightLabel} ${axis.rightPercent}%`}><div className="axis-segment axis-left" style={{ width: `${axis.leftPercent}%` }} /><div className="axis-segment axis-right" style={{ width: `${axis.rightPercent}%` }} /></div><div className="axis-legend"><span>{axis.leftLabel} ({axis.leftCode})</span><span>{axis.rightLabel} ({axis.rightCode})</span></div></div>)}</div>
      <div className="result-block"><h3>計算の内訳</h3>{rows.map((row) => <div className="breakdown" key={row.id}><div><strong>{row.appName}</strong><span>{row.hours.toFixed(2)}時間 × {row.rate} Dp</span></div><b className={row.points < 0 ? 'negative' : ''}>{row.points >= 0 ? '+' : ''}{row.points.toFixed(1)}</b></div>)}</div>
      <div className="result-block impact-block"><h3>影響が大きいアプリ</h3><div className="impact-chart-wrap"><div className="impact-donut" style={{ background: impactChart }}><div className="impact-donut-center"><strong>{impactRows[0]?.appName || 'アプリなし'}</strong><span>{impactRows[0]?.points.toFixed(1) ?? '0.0'} Dp</span></div></div><div className="impact-legend">{impactRows.map((row, index) => <div className="impact-legend-item" key={row.id}><span className="impact-swatch" style={{ background: ['#20b870', '#53d49a', '#cfe7d9'][index % 3] }} /> <div><strong>{row.appName}</strong><small>{row.points.toFixed(1)} Dp</small></div></div>)}</div></div></div>
      <div className="insight-block"><p className="kicker">PERSONAL INSIGHT</p><h3>AI分析</h3><p>{insight.analysis}</p><div className="first-step"><strong>改善の第一歩</strong><span>{insight.firstStep}</span></div><small>入力したDpとアンケート回答をもとにした、娯楽目的の提案です。</small></div>
      <div className="result-actions"><button className="button button-dark" onClick={() => window.print()}>結果を印刷する</button><button className="button button-outline" onClick={() => {
        const shareTeam = teamName.trim() || '無所属';
        const shareText = `${name.trim() || '匿名ユーザー'} / ${shareTeam} / ${displayTotal.toFixed(1)} Dp / ${dpRank} / ${displayMbti}`;
        if (navigator.share) {
          navigator.share({ title: 'ドパガキMBTIの結果', text: shareText });
          return;
        }
        void navigator.clipboard?.writeText(shareText);
        alert('共有内容をコピーしました。\n' + shareText);
      }}>共有する</button></div><p className="disclaimer">これは娯楽目的の診断です。医学的・心理学的な診断ではありません。</p><button className="text-button" onClick={reset}>もう一度診断する</button>
    </section>}
    <footer>© DOPAGAKI CHECKER　/　遊びとしてお楽しみください</footer>
  </main>;
}

function buildAxisSummary(answers: Record<number, MbtiAnswer>) {
  const totals = { F: 0, D: 0, S: 0, P: 0, R: 0, A: 0, N: 0, M: 0 };
  Object.values(answers).forEach((answer) => {
    totals[answer.axis] += answer.points;
  });

  const groups = [
    { label: '没入度', leftKey: 'F', rightKey: 'D', leftLabel: '没入型', rightLabel: '切替型', leftCode: 'F', rightCode: 'D' },
    { label: '自己管理', leftKey: 'S', rightKey: 'P', leftLabel: '衝動型', rightLabel: '計画型', leftCode: 'S', rightCode: 'P' },
    { label: '刺激反応', leftKey: 'R', rightKey: 'A', leftLabel: '反応型', rightLabel: '目的型', leftCode: 'R', rightCode: 'A' },
    { label: '生活リズム', leftKey: 'N', rightKey: 'M', leftLabel: '夜型', rightLabel: '朝型', leftCode: 'N', rightCode: 'M' },
  ] as const;

  return groups.map((group) => {
    const left = totals[group.leftKey];
    const right = totals[group.rightKey];
    const total = left + right || 1;
    const leftPercent = Math.round((left / total) * 100);
    const rightPercent = 100 - leftPercent;

    return {
      label: group.label,
      leftLabel: group.leftLabel,
      rightLabel: group.rightLabel,
      leftCode: group.leftCode,
      rightCode: group.rightCode,
      leftPercent,
      rightPercent,
    };
  });
}

function resultIntensity(points: number) {
  const normalized = Math.max(0, Math.min(100, points));
  return Math.min(4, Math.floor(normalized / 20));
}

function getDpRank(points: number): string {
  if (points <= 10) return 'セロガキ';
  if (points <= 30) return 'ドパガキ予備軍';
  if (points <= 50) return 'ドパガキ';
  return 'ドパ神';
}

