const DiscordEpoch = 1420070400000n

/** Returns the creation time of a snowflake in ms, or 0 when invalid. */
export function extractTimestamp(id: string): number {
    try {
        return Number((BigInt(id) >> 22n) + DiscordEpoch)
    } catch {
        return 0
    }
}
