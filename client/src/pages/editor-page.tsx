import { Link, useParams } from 'react-router-dom';

// Placeholder until the Tiptap editor lands in Phase 5.
export function EditorPage() {
  const { slug } = useParams();
  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <Link to="/" className="text-sm text-slate-500 hover:text-slate-900">
        ← All documents
      </Link>
      <p className="mt-6 text-slate-600">Editor for document {slug} is coming soon.</p>
    </main>
  );
}
