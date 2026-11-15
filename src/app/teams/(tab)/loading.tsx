import { PageSkeleton } from "@/components/PageSkeleton";

export default function Loading() {
  return <PageSkeleton title="Teams" eyebrow="Your squads" hero={false} rows={3} />;
}
