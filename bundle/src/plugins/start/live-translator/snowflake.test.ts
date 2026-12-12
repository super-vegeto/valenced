import { expect, test } from 'vitest'
import { extractTimestamp } from './snowflake'

test('extracts the creation time of a snowflake', () => {
    // 175928847299117063 was created on 2016-04-30T11:18:25.796Z
    expect(extractTimestamp('175928847299117063')).toBe(
        Date.UTC(2016, 3, 30, 11, 18, 25, 796),
    )
})

test('returns 0 for invalid ids', () => {
    expect(extractTimestamp('not-a-snowflake')).toBe(0)
})
