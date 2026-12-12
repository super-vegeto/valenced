/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getSettings } from './settings'

const en = {
    toast_send_failed:
        'Live Translator: translation failed. The message was not sent or edited. Try again, or start with \\ to skip translation.',
    translated_from: 'Translated from {lang}',
    title_my: 'Your language',
    title_target: 'Send language',
    title_bots: 'Translate bots',
    title_history: 'Translate history',
    title_global: 'Global mode',
    title_auto: 'Automatic send language',
    title_mode: 'Translation mode',
    set_bots: 'Also translate bot messages',
    set_history: 'Also translate older messages when scrolling back',
    set_global:
        'One mode applies to all channels. Turn off to keep a mode per channel',
    set_auto:
        "Detects each channel's language from a random sample of 10 messages and translates what you send into it",
    mode_off: 'Off',
    mode_send: 'Send',
    mode_both: 'Both',
    mode_off_desc: 'Messages are not translated',
    mode_send_desc: 'Messages you send are translated',
    mode_both_desc: 'Sent and received messages are translated',
    scope_global: 'All channels',
    scope_channel: 'Current channel',
    pick_placeholder: 'Search languages',
    no_results: 'No languages found',
    not_set: 'Not set',
    auto_active: 'automatic',
    status_title: 'Hook status',
    status_send: 'Outgoing messages',
    status_edit: 'Edited messages',
    status_incoming: 'Incoming messages',
    status_ok: 'Active',
    status_missing: 'Not found on this Discord build',
    status_waiting: 'Waiting',
    your_language_needed:
        'Pick your language to turn on incoming translation. Outgoing translation works without it.',
    privacy:
        'Text that needs translation is sent to Google. Do not use this for confidential messages.',
}

export type Strings = typeof en

const displayNames = new Map<string, Intl.DisplayNames>()

function format(template: string, vars?: Record<string, string>) {
    if (!vars) return template

    let value = template
    for (const [name, replacement] of Object.entries(vars))
        value = value.replaceAll(`{${name}}`, () => replacement)

    return value
}

export function currentLang(): string {
    return (getSettings().myLanguage || 'en').split('-')[0].toLowerCase()
}

export function t(key: keyof Strings, vars?: Record<string, string>): string {
    return format(en[key], vars)
}

/** Localized language name, or the upper-cased code when `Intl.DisplayNames` is missing. */
export function langName(code: string, locale = currentLang()): string {
    try {
        let names = displayNames.get(locale)
        if (!names) {
            names = new Intl.DisplayNames([locale], { type: 'language' })
            displayNames.set(locale, names)
        }

        const name = names.of(code)
        if (name && name !== code) return name
    } catch {}

    return code.toUpperCase()
}

export function langNameEnglish(code: string): string {
    return langName(code, 'en')
}
