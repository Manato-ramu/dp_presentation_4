export function fitTextToWidth(
  context: Pick<CanvasRenderingContext2D, 'measureText'>,
  text: string,
  maxWidth: number,
  ellipsis = '…',
): string {
  const safeText = text.trim() || '';
  if (!safeText) return '';
  if (context.measureText(safeText).width <= maxWidth) return safeText;

  let truncated = safeText;
  while (truncated.length > 1 && context.measureText(`${truncated}${ellipsis}`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }

  return `${truncated}${ellipsis}`;
}
