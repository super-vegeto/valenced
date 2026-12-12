/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getCurrentUserId, getLoadedMessages } from './discord'
import { logger } from './logger'
import { getSettings } from './settings'
import { detectLanguage } from './translator'

const SampleSize = 10
const DetectionTtl = 10 * 60_000
const FallbackTtl = 2 * 60_000
const MaxTrackedChannels = 200

interface CachedChannelLanguage {
    language: string | null
    detectedAt: number
    ttl: number
}

const cache = new Map<string, CachedChannelLanguage>()
const inFlight = new Map<string, Promise<string>>()
const listeners = new Set<() => void>()

export function subscribeChannelLanguage(cb: () => void) {
    listeners.add(cb)
    return () => void listeners.delete(cb)
}

export function peekChannelLanguage(channelId: string): string | null {
    return readCache(channelId) ?? null
}

export function getAutoTargetLanguage(channelId: string): Promise<string> {
    const cached = readCache(channelId)
    if (cached !== undefined)
        return Promise.resolve(cached ?? fallbackTargetLanguage())

    let pending = inFlight.get(channelId)
    if (!pending) {
        pending = detectChannelLanguage(channelId)
            .catch(error => {
                logger.debug('Channel language detection failed', error)
                return null
            })
            .then(language => {
                if (language !== undefined) storeCache(channelId, language)
                return language ?? fallbackTargetLanguage()
            })
            .finally(() => inFlight.delete(channelId))

        inFlight.set(channelId, pending)
    }

    return pending
}

export function prefetchChannelLanguage(channelId: string) {
    void getAutoTargetLanguage(channelId)
}

export function clearChannelLanguageCache() {
    cache.clear()
}

function fallbackTargetLanguage() {
    return getSettings().targetLanguage || 'en'
}

function readCache(channelId: string): string | null | undefined {
    const entry = cache.get(channelId)
    if (!entry || Date.now() - entry.detectedAt >= entry.ttl) return undefined

    return entry.language
}

function storeCache(channelId: string, language: string | null) {
    if (!cache.has(channelId) && cache.size >= MaxTrackedChannels)
        cache.delete(cache.keys().next().value!)

    cache.set(channelId, {
        language,
        detectedAt: Date.now(),
        ttl: language ? DetectionTtl : FallbackTtl,
    })

    if (language) for (const cb of listeners) cb()
}

async function detectChannelLanguage(
    channelId: string,
): Promise<string | null | undefined> {
    const currentUserId = getCurrentUserId()

    const candidates = getLoadedMessages(channelId).filter(
        message =>
            message.content.trim() &&
            message.authorId !== currentUserId &&
            !message.authorBot,
    )
    if (!candidates.length) return undefined

    const votes = new Map<string, number>()
    await Promise.all(
        sample(candidates, SampleSize).map(async message => {
            const language = await detectLanguage(message.content)
            if (language) votes.set(language, (votes.get(language) ?? 0) + 1)
        }),
    )

    let best: string | null = null
    let bestVotes = 0
    for (const [language, count] of votes)
        if (count > bestVotes) {
            best = language
            bestVotes = count
        }

    return best
}

export function sample<T>(items: T[], count: number): T[] {
    const copy = [...items]
    const size = Math.min(count, copy.length)

    for (let i = 0; i < size; i++) {
        const j = i + Math.floor(Math.random() * (copy.length - i))
        ;[copy[i], copy[j]] = [copy[j], copy[i]]
    }

    return copy.slice(0, size)
}
