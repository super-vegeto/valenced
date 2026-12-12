/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const TranslateMode = {
    Off: 0,
    Send: 1,
    Both: 2,
} as const

export type TranslateMode = (typeof TranslateMode)[keyof typeof TranslateMode]

const ModeCount = 3
const MaxTrackedChannels = 100

export interface ChannelState {
    mode: TranslateMode
    since: number
}

export interface Settings {
    /** Language incoming messages are translated into. Empty until chosen. */
    myLanguage: string
    /** Fixed target language for outgoing messages. */
    targetLanguage: string
    /** Detects the channel language and ignores `targetLanguage`. */
    autoTarget: boolean
    translateBots: boolean
    translateHistory: boolean
    useGlobalMode: boolean
    globalMode: TranslateMode
    globalSince: number
    channelModes: Record<string, ChannelState>
}

export const DefaultSettings: Settings = {
    myLanguage: '',
    targetLanguage: 'en',
    autoTarget: true,
    translateBots: false,
    translateHistory: true,
    useGlobalMode: true,
    globalMode: TranslateMode.Off,
    globalSince: 0,
    channelModes: {},
}

const OffState: ChannelState = { mode: TranslateMode.Off, since: 0 }

let current: Settings = { ...DefaultSettings, channelModes: {} }
let persist: ((settings: Settings) => unknown) | undefined

const listeners = new Set<() => void>()

export function subscribeSettings(cb: () => void) {
    listeners.add(cb)
    return () => void listeners.delete(cb)
}

function notify() {
    for (const cb of listeners) cb()
}

export function getSettings(): Readonly<Settings> {
    return current
}

/** Loads stored values over the defaults and sets the save callback. */
export function initSettings(
    stored: Partial<Settings> | undefined,
    save: (settings: Settings) => unknown,
) {
    current = {
        ...DefaultSettings,
        ...stored,
        channelModes: { ...stored?.channelModes },
    }
    persist = save
    notify()
}

export function resetSettings() {
    current = { ...DefaultSettings, channelModes: {} }
    persist = undefined
    notify()
}

export function updateSettings(patch: Partial<Settings>) {
    current = { ...current, ...patch }
    notify()
    persist?.(current)
}

export function getChannelState(channelId: string): ChannelState {
    if (current.useGlobalMode)
        return { mode: current.globalMode, since: current.globalSince }

    return current.channelModes[channelId] ?? OffState
}

export function getChannelMode(channelId: string): TranslateMode {
    return getChannelState(channelId).mode
}

export function setChannelMode(channelId: string, mode: TranslateMode) {
    if (current.useGlobalMode) {
        const turnedOn =
            current.globalMode === TranslateMode.Off &&
            mode !== TranslateMode.Off

        updateSettings({
            globalMode: mode,
            globalSince: turnedOn ? Date.now() : current.globalSince,
        })
        return
    }

    const channelModes = { ...current.channelModes }
    const previous = channelModes[channelId]
    const turnedOn =
        (previous?.mode ?? TranslateMode.Off) === TranslateMode.Off &&
        mode !== TranslateMode.Off

    channelModes[channelId] = {
        mode,
        since: turnedOn ? Date.now() : (previous?.since ?? 0),
    }

    updateSettings({ channelModes: pruneChannelModes(channelModes) })
}

export function cycleChannelMode(channelId: string): TranslateMode {
    const next = ((getChannelMode(channelId) + 1) % ModeCount) as TranslateMode
    setChannelMode(channelId, next)
    return next
}

/** Drops the oldest entries past the tracking limit. */
export function pruneChannelModes(
    channelModes: Record<string, ChannelState>,
): Record<string, ChannelState> {
    const ids = Object.keys(channelModes)
    if (ids.length <= MaxTrackedChannels) return channelModes

    ids.sort((a, b) => channelModes[a].since - channelModes[b].since)
    for (const id of ids.slice(0, ids.length - MaxTrackedChannels))
        delete channelModes[id]

    return channelModes
}
