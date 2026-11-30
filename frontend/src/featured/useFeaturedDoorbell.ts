import { DOORBELL } from "@ttapp/shared";
import { useCoalesced } from "../common/useCoalesced.ts";
import { useDoorbell } from "../common/useDoorbell.ts";

// The Featured row's doorbell: an item was added, edited or removed. The row reloads its list.
export function useFeaturedDoorbell(reload: () => void) {
  const ring = useCoalesced(reload, 1500);
  useDoorbell(DOORBELL.featured.topic, DOORBELL.featured.events, ring);
}
