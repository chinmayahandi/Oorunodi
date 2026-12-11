import { Container } from "@/components/common/Container";
import { CardGridSkeleton } from "@/components/common/LoadingScreen";
import { Skeleton } from "@/components/ui/skeleton";

export default function PublicSectionLoading() {
  return (
    <div className="py-10 sm:py-14">
      <Container className="space-y-8">
        <div className="space-y-3">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-9 w-72 sm:w-96" />
          <Skeleton className="h-4 w-full max-w-xl" />
        </div>
        <CardGridSkeleton count={6} />
      </Container>
    </div>
  );
}
