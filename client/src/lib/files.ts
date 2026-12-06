import { API_URL } from '@/lib/api';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

async function errorFrom(res: Response, fallback: string): Promise<Error> {
  const body = (await res.json().catch(() => null)) as { error?: string } | null;
  return new Error(body?.error ?? fallback);
}

/** Fetches an authenticated file and saves it under `filename`. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const res = await fetch(`${API_URL}${path}`, { credentials: 'include' });
  if (!res.ok) throw await errorFrom(res, 'Download failed');
  const url = URL.createObjectURL(await res.blob());
  Object.assign(document.createElement('a'), { href: url, download: filename }).click();
  URL.revokeObjectURL(url);
}

/** Appends a markdown file to the end of a document. */
export async function importMarkdown(slug: string, file: File): Promise<void> {
  if (file.size > MAX_IMPORT_BYTES) throw new Error('Markdown files can be at most 5 MB');
  const res = await fetch(`${API_URL}/api/documents/${slug}/import`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'text/markdown' },
    body: await file.text(),
  });
  if (!res.ok) throw await errorFrom(res, 'Import failed');
}

export const MARKDOWN_ACCEPT = '.md,.markdown,text/markdown';
