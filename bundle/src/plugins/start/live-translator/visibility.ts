/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getOldestUnreadTimestamp } from './discord'
import {
    getChannelMode,
    getChannelState,
    getSettings,
    TranslateMode,
} from './settings'
import { extractTimestamp } from './snowflake'
import type { MessageLike } from './discord'

export function shouldTranslateMessage(message: MessageLike, isOwn: boolean) {
    if (!message.content) return false

    const mode = getChannelMode(message.channelId)
    if (mode === TranslateMode.Off) return false
    if (!isOwn && mode !== TranslateMode.Both) return false

    const settings = getSettings()
    if (message.authorBot && !settings.translateBots) return false

    if (!settings.translateHistory) {
        const { since } = getChannelState(message.channelId)
        const oldestUnread = getOldestUnreadTimestamp(message.channelId)
        const cutoff = oldestUnread > 0 ? Math.min(since, oldestUnread) : since
        if (extractTimestamp(message.id) < cutoff) return false
    }

    return true
}
