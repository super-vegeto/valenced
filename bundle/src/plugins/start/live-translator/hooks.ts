/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useReRender } from '@valenced/utils/react'
import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import { getSettings, subscribeSettings } from './settings'
import { getHookStatus, subscribeHookStatus } from './status'
import {
    getCachedTranslation,
    subscribeTranslationCache,
    translateIncoming,
} from './translator'
import type { MessageLike } from './discord'
import type { Settings } from './settings'
import type { HookName, HookState } from './status'
import type { TranslationValue } from './translator'

/** Re-renders when settings change. */
export function useSettings(): Readonly<Settings> {
    const reRender = useReRender()
    useEffect(() => subscribeSettings(reRender), [reRender])

    return getSettings()
}

/** Re-renders when a hook is found or lost. */
export function useHookStatus(): Readonly<Record<HookName, HookState>> {
    const reRender = useReRender()
    useEffect(() => subscribeHookStatus(reRender), [reRender])

    return getHookStatus()
}

function useAppActive(): boolean {
    const [active, setActive] = useState(AppState.currentState === 'active')

    useEffect(() => {
        const subscription = AppState.addEventListener('change', state =>
            setActive(state === 'active'),
        )
        return () => subscription.remove()
    }, [])

    return active
}

/**
 * Returns the cached or fresh translation of a message into the user's language.
 * Does not fetch while disabled or while the app is in the background.
 */
export function useIncomingTranslation(
    message: MessageLike | undefined,
    enabled: boolean,
): TranslationValue | null {
    const id = message?.id
    const content = message?.content
    const { myLanguage } = useSettings()
    const active = useAppActive()

    const [translation, setTranslation] = useState<TranslationValue | null>(
        () =>
            message
                ? (getCachedTranslation(message.id, message.content) ?? null)
                : null,
    )

    // biome-ignore lint/correctness/useExhaustiveDependencies: myLanguage restarts the lookup
    useEffect(() => {
        if (!id || !content) {
            setTranslation(null)
            return
        }

        const cached = getCachedTranslation(id, content)
        if (cached !== undefined) {
            setTranslation(cached)
            return
        }

        setTranslation(null)
        if (!enabled || !active) return

        let cancelled = false
        translateIncoming(id, content).then(value => {
            if (!cancelled) setTranslation(value)
        })

        return () => {
            cancelled = true
        }
    }, [id, content, enabled, active, myLanguage])

    // Cache fills asynchronously for messages translated elsewhere, e.g. replies.
    const reRender = useReRender()
    useEffect(() => {
        if (!id || !content || translation) return

        return subscribeTranslationCache(() => {
            if (getCachedTranslation(id, content)) reRender()
        })
    }, [id, content, translation, reRender])

    return translation
}
