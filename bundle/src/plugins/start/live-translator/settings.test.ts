import { beforeEach, describe, expect, test, vi } from 'vitest'
import {
    cycleChannelMode,
    DefaultSettings,
    getChannelMode,
    getSettings,
    initSettings,
    pruneChannelModes,
    resetSettings,
    setChannelMode,
    subscribeSettings,
    TranslateMode,
    updateSettings,
} from './settings'

describe('settings', () => {
    const save = vi.fn()

    beforeEach(() => {
        resetSettings()
        save.mockClear()
        initSettings(undefined, save)
    })

    test('starts from the defaults', () => {
        expect(getSettings()).toEqual(DefaultSettings)
    })

    test('loads stored values over the defaults', () => {
        initSettings({ myLanguage: 'it', autoTarget: false }, save)
        expect(getSettings().myLanguage).toBe('it')
        expect(getSettings().autoTarget).toBe(false)
        expect(getSettings().translateHistory).toBe(true)
    })

    test('saves and notifies on update', () => {
        const listener = vi.fn()
        subscribeSettings(listener)

        updateSettings({ myLanguage: 'de' })

        expect(listener).toHaveBeenCalledTimes(1)
        expect(save).toHaveBeenCalledWith(
            expect.objectContaining({ myLanguage: 'de' }),
        )
    })

    test('global mode applies to every channel', () => {
        setChannelMode('a', TranslateMode.Both)
        expect(getChannelMode('a')).toBe(TranslateMode.Both)
        expect(getChannelMode('b')).toBe(TranslateMode.Both)
        expect(getSettings().globalSince).toBeGreaterThan(0)
    })

    test('per-channel mode applies to one channel', () => {
        updateSettings({ useGlobalMode: false })
        setChannelMode('a', TranslateMode.Send)

        expect(getChannelMode('a')).toBe(TranslateMode.Send)
        expect(getChannelMode('b')).toBe(TranslateMode.Off)
    })

    test('cycles Off, Send, Both, Off', () => {
        expect(cycleChannelMode('a')).toBe(TranslateMode.Send)
        expect(cycleChannelMode('a')).toBe(TranslateMode.Both)
        expect(cycleChannelMode('a')).toBe(TranslateMode.Off)
    })

    test('keeps the original start time while a channel stays on', () => {
        updateSettings({ useGlobalMode: false })
        setChannelMode('a', TranslateMode.Send)
        const since = getSettings().channelModes.a.since

        setChannelMode('a', TranslateMode.Both)
        expect(getSettings().channelModes.a.since).toBe(since)
    })

    test('prunes the oldest channels past the limit', () => {
        const modes: Record<string, { mode: TranslateMode; since: number }> = {}
        for (let i = 0; i < 105; i++)
            modes[`c${i}`] = { mode: TranslateMode.Send, since: i }

        const pruned = pruneChannelModes(modes)
        expect(Object.keys(pruned)).toHaveLength(100)
        expect(pruned.c0).toBeUndefined()
        expect(pruned.c104).toBeDefined()
    })
})
