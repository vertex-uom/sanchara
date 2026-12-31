"use client";

import { startTransition, useCallback, useMemo, useOptimistic } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { blockListPath, type BlockFilter } from "../block-filter";

// The blocks filter held in the page address, and a way to change it.
export function useBlockFilter(propertyId: string) {
  const router = useRouter();
  const { unitId } = useParams<{ unitId?: string }>();
  const search = useSearchParams();
  const from = search.get("from") || undefined;
  const to = search.get("to") || undefined;
  const current = useMemo<BlockFilter>(() => ({ unitId, from, to }), [unitId, from, to]);

  // Shows the choice at once while the address is still changing.
  const [filter, setShown] = useOptimistic(current);
  const setFilter = useCallback(
    (next: BlockFilter) => {
      startTransition(() => {
        setShown(next);
        router.replace(blockListPath(propertyId, next), { scroll: false });
      });
    },
    [propertyId, router, setShown],
  );
  return [filter, setFilter] as const;
}
