import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { toast } from '@/stores/toast-store';
import type { DocumentList, DocumentSummary } from '@/types/document';

type Analysis = {
  entities: {
    entities: { text: string; type: string; count: number }[];
    top_topics: string[];
  };
  readability: {
    level: string | null;
    description: string;
    scores: Record<string, number>;
    stats: {
      word_count: number;
      sentence_count: number;
      avg_sentence_length: number;
      paragraph_count: number;
    };
    suggestions: string[];
  };
  toc: {
    toc: { level: number; text: string; id: string }[];
    word_count_per_section: Record<string, number>;
  };
};

type Similarity = {
  cosine_similarity: number;
  jaccard_similarity: number;
  is_similar: boolean;
  similar_passages: { text_a_excerpt: string; text_b_excerpt: string; similarity: number }[];
};

const SCORE_LABELS: Record<string, string> = {
  flesch_reading_ease: 'Flesch reading ease',
  flesch_kincaid_grade: 'Flesch-Kincaid grade',
  gunning_fog: 'Gunning Fog',
  coleman_liau: 'Coleman-Liau',
};

const pct = (n: number) => `${Math.round(n * 100)}%`;

function Heading({ children }: { children: string }) {
  return <h3 className="text-xs font-medium uppercase tracking-wide text-slate-500">{children}</h3>;
}

export function AiInsights({ slug }: { slug: string }) {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [docs, setDocs] = useState<DocumentSummary[]>([]);
  const [otherSlug, setOtherSlug] = useState('');
  const [similarity, setSimilarity] = useState<Similarity | null>(null);
  const [comparing, setComparing] = useState(false);

  useEffect(() => {
    api<DocumentList>('/api/documents?limit=50')
      .then((list) => setDocs(list.documents.filter((d) => d.slug !== slug)))
      .catch(() => setDocs([]));
  }, [slug]);

  const analyze = async () => {
    setAnalyzing(true);
    try {
      setAnalysis(
        await api<Analysis>('/api/analysis/analyze', {
          method: 'POST',
          body: JSON.stringify({ slug }),
        }),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const compare = async () => {
    if (!otherSlug) return;
    setComparing(true);
    try {
      setSimilarity(
        await api<Similarity>('/api/analysis/similarity', {
          method: 'POST',
          body: JSON.stringify({ slug, otherSlug }),
        }),
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Comparison failed');
    } finally {
      setComparing(false);
    }
  };

  const r = analysis?.readability;
  const entities = analysis?.entities.entities.slice(0, 15) ?? [];

  return (
    <div className="flex-1 space-y-5 overflow-y-auto p-4">
      <button
        type="button"
        onClick={() => void analyze()}
        disabled={analyzing}
        className="w-full rounded-md bg-violet-600 px-3 py-1.5 text-sm font-medium text-white hover:brightness-110 disabled:opacity-50"
      >
        {analyzing ? 'Analyzing…' : analysis ? 'Re-analyze document' : 'Analyze document'}
      </button>

      {r && (
        <section className="space-y-2">
          <Heading>Readability</Heading>
          {r.level ? (
            <>
              <p className="text-sm">
                <span className="font-semibold text-slate-900">{r.level}</span>
                <span className="text-slate-500"> · {r.description}</span>
              </p>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                {Object.entries(SCORE_LABELS).map(([key, label]) => (
                  <div key={key} className="flex justify-between gap-2">
                    <dt className="text-slate-500">{label}</dt>
                    <dd className="font-medium tabular-nums text-slate-800">{r.scores[key]}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-slate-500">
                {r.stats.word_count} words · {r.stats.sentence_count} sentences ·{' '}
                {r.stats.paragraph_count} paragraphs · {r.stats.avg_sentence_length} words/sentence
              </p>
              {r.suggestions.length > 0 && (
                <ul className="list-disc space-y-1 pl-4 text-xs text-amber-700">
                  {r.suggestions.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-400">{r.description}</p>
          )}
        </section>
      )}

      {analysis && (
        <section className="space-y-2">
          <Heading>Entities</Heading>
          {entities.length ? (
            <ul className="flex flex-wrap gap-1">
              {entities.map((e) => (
                <li
                  key={`${e.type}:${e.text}`}
                  title={e.type}
                  className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-700"
                >
                  {e.text}
                  <span className="ml-1 text-slate-400">{e.type}</span>
                  {e.count > 1 && <span className="ml-1 text-slate-400">×{e.count}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-slate-400">No named entities found.</p>
          )}
          {analysis.entities.top_topics.length > 0 && (
            <p className="text-xs text-slate-500">
              Topics: {analysis.entities.top_topics.join(', ')}
            </p>
          )}
        </section>
      )}

      {analysis && (
        <section className="space-y-2">
          <Heading>Outline</Heading>
          {analysis.toc.toc.length ? (
            <ol className="space-y-0.5 text-sm">
              {analysis.toc.toc.map((h) => (
                <li
                  key={h.id}
                  style={{ paddingLeft: `${(h.level - 1) * 0.75}rem` }}
                  className="flex justify-between gap-2"
                >
                  <span className="truncate text-slate-700">{h.text}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-400">
                    {analysis.toc.word_count_per_section[h.text] ?? 0} words
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-slate-400">Add headings to build an outline.</p>
          )}
        </section>
      )}

      <section className="space-y-2 border-t border-slate-100 pt-4">
        <Heading>Compare with another document</Heading>
        <div className="flex gap-1.5">
          <select
            value={otherSlug}
            onChange={(e) => setOtherSlug(e.target.value)}
            aria-label="Document to compare with"
            className="min-w-0 flex-1 rounded-md border border-slate-200 px-1.5 py-1 text-sm text-slate-700"
          >
            <option value="">Choose a document…</option>
            {docs.map((d) => (
              <option key={d.slug} value={d.slug}>
                {d.title}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void compare()}
            disabled={!otherSlug || comparing}
            className="rounded-md border border-slate-200 px-2.5 text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-40"
          >
            {comparing ? '…' : 'Compare'}
          </button>
        </div>
        {similarity && (
          <div className="space-y-2 text-sm">
            <p>
              <span
                className={
                  similarity.is_similar
                    ? 'font-semibold text-amber-700'
                    : 'font-semibold text-slate-900'
                }
              >
                {pct(similarity.cosine_similarity)} similar
              </span>
              <span className="text-xs text-slate-500">
                {' '}
                · {pct(similarity.jaccard_similarity)} word overlap
              </span>
            </p>
            {similarity.similar_passages.map((p) => (
              <figure
                key={p.text_a_excerpt}
                className="rounded-md bg-slate-50 p-2 text-xs text-slate-600"
              >
                <p>“{p.text_a_excerpt}”</p>
                <p className="mt-1 text-slate-400">
                  ≈ “{p.text_b_excerpt}” ({pct(p.similarity)})
                </p>
              </figure>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
