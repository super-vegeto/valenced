/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { langName } from './i18n'
import { GoogleLanguages } from './languages'

export interface LanguageOption {
    value: string
    label: string
}

function capitalize(value: string) {
    return value.charAt(0).toUpperCase() + value.slice(1)
}

export function buildLanguageOptions(): LanguageOption[] {
    return Object.entries(GoogleLanguages)
        .filter(([code]) => code !== 'auto')
        .map(([code, englishName]) => {
            const localName = langName(code)
            const label =
                localName.toLowerCase() !== englishName.toLowerCase() &&
                localName !== code.toUpperCase()
                    ? `${capitalize(localName)} - ${englishName}`
                    : englishName

            return { value: code, label: `${label} (${code})` }
        })
        .sort((a, b) => a.label.localeCompare(b.label))
}

export function filterLanguageOptions(
    options: LanguageOption[],
    query: string,
): LanguageOption[] {
    const needle = query.trim().toLowerCase()
    if (!needle) return options

    return options.filter(option => option.label.toLowerCase().includes(needle))
}
