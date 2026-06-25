import type { ItemType } from '@warblock/shared'
import { ITEM_UNLOCK_TIERS } from '@warblock/shared'

/** Returns all items unlocked after `gamesPlayed` completed games. */
export function getUnlockedItems(gamesPlayed: number): ItemType[] {
  return ITEM_UNLOCK_TIERS
    .filter(tier => gamesPlayed >= tier.gamesNeeded)
    .flatMap(tier => [...tier.items])
}
