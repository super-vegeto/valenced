import { onFluxEventDispatched } from '@valenced/discord/flux'
import { registerInternalPlugin } from '@valenced/plugins/_'
import {
    clearChannelLanguageCache,
    prefetchChannelLanguage,
} from './channelLanguage'
import { hookIncoming } from './incoming'
import manifest from './manifest.json'
import { hookOutgoing } from './outgoing'
import SettingsScreen from './SettingsScreen'
import {
    DefaultSettings,
    getSettings,
    initSettings,
    resetSettings,
} from './settings'
import { markUnresolvedHooksMissing, resetHookStatus } from './status'
import { clearTranslationCache } from './translator'
import type { Settings } from './settings'

/** Time to wait for Discord modules before reporting a hook as not found. */
const HookLookupTimeoutMs = 20_000

interface ChannelPayload {
    type: string
    channelId?: string
}

function prefetchOnFlux(type: string) {
    return onFluxEventDispatched<ChannelPayload>(type, payload => {
        const { channelId } = payload
        if (channelId && getSettings().autoTarget)
            prefetchChannelLanguage(channelId)

        // Returning the payload keeps the event flowing.
        return payload
    })
}

registerInternalPlugin<{ jsonStorage: Settings }>(manifest, {
    jsonStorage: {
        load: true,
        default: DefaultSettings,
    },
    SettingsComponent: SettingsScreen,
    async start({ cleanup, jsonStorage }) {
        initSettings(await jsonStorage.get(), settings =>
            jsonStorage.set(settings, true),
        )

        hookOutgoing(cleanup)
        hookIncoming(cleanup)

        cleanup(
            prefetchOnFlux('CHANNEL_SELECT'),
            prefetchOnFlux('LOAD_MESSAGES_SUCCESS'),
        )

        const timer = setTimeout(
            markUnresolvedHooksMissing,
            HookLookupTimeoutMs,
        )
        cleanup(() => clearTimeout(timer))
    },
    stop() {
        clearTranslationCache()
        clearChannelLanguageCache()
        resetSettings()
        resetHookStatus()
    },
})
