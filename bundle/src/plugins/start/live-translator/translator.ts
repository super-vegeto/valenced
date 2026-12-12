/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Google Translate request adapted from the official Vencord Translate plugin
 * (c) 2023 Vendicated and contributors, GPL-3.0-or-later
 */

import { logger } from './logger'
import { getSettings } from './settings'
import { hasTranslatableText, isSameLanguage, protect, restore } from './text'

export interface TranslationValue {
    sourceCode: string
    text: string
}

interface GoogleResponse {
    translation?: string
    sourceLanguage?: string
}

const GoogleTranslateUrl = 'https://translate-pa.googleapis.com/v1/translate'
const GoogleApiKey = 'AIzaSyDLEeFI5OtFBwYBIoK_jj5m32rZK5CkCXA'
const RequestTimeoutMs = 15_000
const MaxConcurrentRequests = 3
const TextCacheLimit = 500
const MessageCacheLimit = 1000

function setBounded<K, V>(cache: Map<K, V>, key: K, value: V, limit: number) {
    if (!cache.has(key) && cache.size >= limit)
        cache.delete(cache.keys().next().value!)

    cache.set(key, value)
}

function buildQuery(params: Record<string, string>) {
    return Object.entries(params)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&')
}

/** Hermes has no `AbortSignal.timeout`, so abort by hand. */
async function fetchWithTimeout(url: string, timeoutMs: number) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
        return await fetch(url, { signal: controller.signal })
    } finally {
        clearTimeout(timer)
    }
}

async function requestTranslation(
    text: string,
    sourceLang: string,
    targetLang: string,
): Promise<TranslationValue> {
    const query = buildQuery({
        'params.client': 'gtx',
        dataTypes: 'TRANSLATION',
        key: GoogleApiKey,
        'query.sourceLanguage': sourceLang,
        'query.targetLanguage': targetLang,
        'query.text': text,
    })

    const response = await fetchWithTimeout(
        `${GoogleTranslateUrl}?${query}`,
        RequestTimeoutMs,
    )

    if (!response.ok)
        throw new Error(
            `Google Translate request failed: ${response.status} ${response.statusText}`,
        )

    const data: GoogleResponse = await response.json()
    if (typeof data.translation !== 'string')
        throw new Error('Google Translate returned no translation')

    return {
        sourceCode: data.sourceLanguage ?? sourceLang,
        text: data.translation,
    }
}

const requestQueue: Array<() => void> = []
let activeRequests = 0

async function acquireRequestSlot() {
    while (activeRequests >= MaxConcurrentRequests)
        await new Promise<void>(resolve => requestQueue.push(resolve))

    activeRequests++
}

function releaseRequestSlot() {
    activeRequests--
    requestQueue.shift()?.()
}

const textCache = new Map<string, TranslationValue>()
const pendingTextRequests = new Map<string, Promise<TranslationValue>>()

async function translateText(
    masked: string,
    targetLang: string,
    sourceLang = 'auto',
): Promise<TranslationValue> {
    const key = `${sourceLang}\0${targetLang}\0${masked}`

    const cached = textCache.get(key)
    if (cached) {
        textCache.delete(key)
        textCache.set(key, cached)
        return cached
    }

    let pending = pendingTextRequests.get(key)
    if (!pending) {
        pending = (async () => {
            await acquireRequestSlot()
            try {
                const value = await requestTranslation(
                    masked,
                    sourceLang,
                    targetLang,
                )
                setBounded(textCache, key, value, TextCacheLimit)
                return value
            } finally {
                releaseRequestSlot()
            }
        })().finally(() => pendingTextRequests.delete(key))

        pendingTextRequests.set(key, pending)
    }

    return pending
}

interface CachedTranslation {
    original: string
    value: TranslationValue | null
}

const messageCache = new Map<string, CachedTranslation>()
const latestContent = new Map<string, string>()
const pendingMessageTranslations = new Map<
    string,
    Promise<TranslationValue | null>
>()
const cacheListeners = new Set<() => void>()

export function subscribeTranslationCache(cb: () => void) {
    cacheListeners.add(cb)
    return () => void cacheListeners.delete(cb)
}

function notifyTranslationCache() {
    for (const cb of cacheListeners) cb()
}

function storeTranslation(
    id: string,
    original: string,
    language: string,
    value: TranslationValue | null,
) {
    if (latestContent.get(id) !== original) return

    setBounded(
        messageCache,
        `${id}\0${language}`,
        { original, value },
        MessageCacheLimit,
    )
    notifyTranslationCache()
}

export function getCachedTranslation(
    id: string,
    content: string,
): TranslationValue | null | undefined {
    const language = getSettings().myLanguage
    if (!language) return undefined

    const entry = messageCache.get(`${id}\0${language}`)
    if (!entry || entry.original !== content) return undefined

    return entry.value
}

export async function detectLanguage(text: string): Promise<string | null> {
    const { masked } = protect(text)
    if (!hasTranslatableText(masked)) return null

    try {
        const result = await translateText(
            masked,
            getSettings().myLanguage || 'en',
        )
        return result.sourceCode || null
    } catch (error) {
        logger.debug('Language detection failed', error)
        return null
    }
}

export async function translateOutgoing(
    content: string,
    targetLang: string,
    sourceLang = 'auto',
    fallbackSourceLang?: string,
): Promise<string | null> {
    const { masked, tokens } = protect(content)
    if (!hasTranslatableText(masked)) return null

    let result = await translateText(masked, targetLang, sourceLang)
    let restored = restore(result.text, tokens)

    if (
        fallbackSourceLang &&
        !isSameLanguage(fallbackSourceLang, targetLang) &&
        (isSameLanguage(result.sourceCode, targetLang) || restored === content)
    ) {
        const fallback = await translateText(
            masked,
            targetLang,
            fallbackSourceLang,
        )
        const fallbackRestored = restore(fallback.text, tokens)
        if (fallbackRestored !== content) {
            result = fallback
            restored = fallbackRestored
        }
    }

    if (isSameLanguage(result.sourceCode, targetLang)) return null
    return restored === content ? null : restored
}

export function translateIncoming(
    id: string,
    content: string,
): Promise<TranslationValue | null> {
    const { myLanguage } = getSettings()
    if (!myLanguage) return Promise.resolve(null)

    setBounded(latestContent, id, content, MessageCacheLimit)

    const cached = getCachedTranslation(id, content)
    if (cached !== undefined) return Promise.resolve(cached)

    const key = `${id}\0${myLanguage}\0${content}`
    let pending = pendingMessageTranslations.get(key)
    if (!pending) {
        pending = translateIncomingNow(id, content, myLanguage).finally(() =>
            pendingMessageTranslations.delete(key),
        )

        pendingMessageTranslations.set(key, pending)
    }

    return pending
}

async function translateIncomingNow(
    id: string,
    content: string,
    myLanguage: string,
): Promise<TranslationValue | null> {
    const { masked, tokens } = protect(content)
    if (!hasTranslatableText(masked)) {
        storeTranslation(id, content, myLanguage, null)
        return null
    }

    try {
        const result = await translateText(masked, myLanguage)
        const restored = restore(result.text, tokens)
        const value =
            isSameLanguage(result.sourceCode, myLanguage) ||
            restored === content
                ? null
                : { sourceCode: result.sourceCode, text: restored }

        storeTranslation(id, content, myLanguage, value)
        return value
    } catch (error) {
        logger.error('Failed to translate incoming message', error)
        return null
    }
}

export function clearTranslationCache() {
    messageCache.clear()
    latestContent.clear()
    textCache.clear()
    notifyTranslationCache()
}
