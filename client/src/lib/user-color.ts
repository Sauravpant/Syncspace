const CURSOR_COLORS = [
  '#E5484D',
  '#12A594',
  '#0090FF',
  '#30A46C',
  '#F5A524',
  '#AB4ABA',
  '#3E63DD',
  '#E54666',
  '#8E4EC6',
  '#0D74CE',
  '#D6409F',
  '#46A758',
];

/** Deterministic: the same user always gets the same color. */
export function userColor(userId: string): string {
  let hash = 0;
  for (const ch of userId) hash = (ch.charCodeAt(0) + ((hash << 5) - hash)) | 0;
  return CURSOR_COLORS[Math.abs(hash) % CURSOR_COLORS.length]!;
}
