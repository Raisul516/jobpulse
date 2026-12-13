"use client";

// Job detail page: the same view as the Jobs page's side pane, on a page of its own (phones, links, notifications).
import { Suspense, use } from "react";
import JobDetailView, { DetailSkeleton } from "../../components/JobDetailView";

// The job id comes from the address, which is only known when the page is requested:
// Next.js wants that read inside <Suspense> so the rest of the page can be prepared in advance.
export default function JobDetailPage({ params }: PageProps<"/jobs/[id]">) {
  return (
    <main className="page-narrow">
      <Suspense fallback={<DetailSkeleton />}>
        <Detail params={params} />
      </Suspense>
    </main>
  );
}

function Detail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <JobDetailView id={id} />;
}
