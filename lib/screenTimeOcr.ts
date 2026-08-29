export type ExtractedScreenTime = { appName: string; durationText: string; hours: number };

const durationPattern = /(?:(\d+(?:[.,]\d+)?)\s*時間(?:\s*(\d+)\s*分)?|(\d+)\s*分)/;
const ignoredLinePattern = /^(スクリーンタイム|screen time|合計|total|今日|週間|日平均|すべてを表示|すべて表示)/i;

function durationFromText(value: string): { text: string; hours: number } | null {
  const normalized = value.replace(/[hH]/g, '時間').replace(/[mM]/g, '分');
  const match = normalized.match(durationPattern);
  if (!match || (!match[1] && !match[2] && !match[3])) return null;
  const hourText = match[1] || '0';
  const minuteText = match[2] || match[3] || '0';
  const hours = Number(hourText.replace(',', '.')) + Number(minuteText) / 60;
  return { text: `${match[1] ? `${match[1]}時間` : ''}${minuteText !== '0' ? `${minuteText}分` : ''}`, hours };
}

export function extractDurationTexts(text: string): string[] {
  return [...text.matchAll(/(?:\d+(?:[.,]\d+)?\s*(?:時間|h|H)(?:\s*\d+\s*(?:分|m|M))?|\d+\s*(?:分|m|M))/g)].map((match) => match[0].replace(/\s+/g, ''));
}

export function parseScreenTimeText(text: string, fallbackDurations: string[] = []): ExtractedScreenTime[] {
  const lines = text.split(/\r?\n/).map((line) => line.replace(/[|｜]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const result: ExtractedScreenTime[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (ignoredLinePattern.test(line)) continue;
    const inlineDuration = durationFromText(line);
    if (inlineDuration) {
      const normalizedLine = line.replace(/[hH]/g, '時間').replace(/[mM]/g, '分');
      const appName = normalizedLine.replace(durationPattern, '').replace(/[·•,、:：]+$/, '').trim();
      if (appName.length >= 2 && !ignoredLinePattern.test(appName)) result.push({ appName, durationText: inlineDuration.text, hours: inlineDuration.hours });
      continue;
    }
    const nextDuration = durationFromText(lines[index + 1] || '');
    if (nextDuration && line.length >= 2 && !ignoredLinePattern.test(line)) {
      result.push({ appName: line, durationText: nextDuration.text, hours: nextDuration.hours });
      index += 1;
    }
  }
  const unique = result.filter((row, index, rows) => rows.findIndex((item) => item.appName === row.appName) === index);
  if (!fallbackDurations.length) return unique;

  const usedNames = new Set(unique.map((row) => row.appName));
  const appCandidates = lines.filter((line) => line.length >= 2 && line.length <= 30 && !ignoredLinePattern.test(line) && !/\d/.test(line) && !usedNames.has(line));
  const missingDurations = fallbackDurations.slice(unique.length);
  const completed = appCandidates.slice(0, missingDurations.length).map((appName, index) => {
    const duration = durationFromText(missingDurations[index]);
    return duration ? { appName, durationText: duration.text, hours: duration.hours } : null;
  }).filter((row): row is ExtractedScreenTime => row !== null);
  return [...unique, ...completed];
}