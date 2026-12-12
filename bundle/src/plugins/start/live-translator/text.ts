/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const PROTECTED_TOKEN_RE =
    /```[\s\S]*?```|`[^`\n]+`|https?:\/\/\S+|<a?:\w+:\d+>|<[@#][!&]?\d+>|<\/[\w -]+:\d+>|<t:-?\d+(?::[tTdDfFR])?>|@(?:everyone|here)/g
const PLACEHOLDER_RE = /⟦\s*(\d+)\s*⟧/g

export function protect(text: string) {
    const tokens: string[] = []
    const masked = text.replace(PROTECTED_TOKEN_RE, match => {
        tokens.push(match)
        return `⟦${tokens.length - 1}⟧`
    })

    return { masked, tokens }
}

export function restore(text: string, tokens: string[]) {
    const used = new Set<number>()
    let restored = text.replace(PLACEHOLDER_RE, (match, index) => {
        used.add(+index)
        return tokens[+index] ?? match
    })

    const lost = tokens.filter((_, index) => !used.has(index))
    if (lost.length)
        restored += (restored.endsWith('\n') ? '' : ' ') + lost.join(' ')

    return restored
}

export function hasTranslatableText(masked: string) {
    return /\p{L}/u.test(masked.replace(PLACEHOLDER_RE, ''))
}

export function isSameLanguage(a: string, b: string) {
    const left = a.toLowerCase()
    const right = b.toLowerCase()
    if (left === right) return true

    const leftBase = left.split('-')[0]
    const rightBase = right.split('-')[0]
    return leftBase === rightBase && leftBase !== 'zh'
}

/** Returns the text without its leading backslash, or null if there is no bypass. */
export function stripTranslationBypass(content: string): string | null {
    return content.length > 1 && content.startsWith('\\')
        ? content.slice(1)
        : null
}
