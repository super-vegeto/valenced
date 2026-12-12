/*
 * Ported from LiveTranslator, a Vencord userplugin.
 * Copyright (c) 2026 Andrew-dll
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ToastActionCreators } from '@valenced/discord/actions'
import { withProps } from '@valenced/modules/finders/filters'
import { instead } from '@valenced/patcher'
import { lazyModule } from '@valenced/utils/modules/lazy'
import { getAutoTargetLanguage } from './channelLanguage'
import { getCurrentUserId, getMessage } from './discord'
import { t } from './i18n'
import { logger } from './logger'
import { getChannelMode, getSettings, TranslateMode } from './settings'
import { setHookState } from './status'
import { stripTranslationBypass } from './text'
import { detectLanguage, translateOutgoing } from './translator'
import type { PluginCleanupApi } from '@valenced/plugins/types'

interface DraftMessage {
    content: string
    [key: string]: unknown
}

interface SendExtra {
    messageReference?: { message_id?: string }
    [key: string]: unknown
}

/** Discord's message action creators. Looked up by prop names, unverified on device. */
interface MessageActions {
    sendMessage(
        channelId: string,
        message: DraftMessage,
        waitForChannelReady?: boolean,
        extra?: SendExtra,
    ): Promise<unknown>
    editMessage(
        channelId: string,
        messageId: string,
        message: DraftMessage,
    ): Promise<unknown>
}

interface TranslationOptions {
    replyToMessageId?: string
    fallbackSourceLanguage?: string
}

async function resolveTargetLanguage(
    channelId: string,
    replyToMessageId?: string,
): Promise<string> {
    const settings = getSettings()
    if (!settings.autoTarget) return settings.targetLanguage || 'en'

    if (replyToMessageId) {
        const referenced = getMessage(channelId, replyToMessageId)
        if (referenced?.content && referenced.authorId !== getCurrentUserId()) {
            const referencedLanguage = await detectLanguage(referenced.content)
            if (referencedLanguage) return referencedLanguage
        }
    }

    return getAutoTargetLanguage(channelId)
}

async function translateDraft(
    channelId: string,
    content: string,
    { replyToMessageId, fallbackSourceLanguage }: TranslationOptions = {},
): Promise<string | null> {
    if (getChannelMode(channelId) === TranslateMode.Off) return null
    if (!content.trim()) return null

    const bypassed = stripTranslationBypass(content)
    if (bypassed !== null) return bypassed

    const targetLanguage = await resolveTargetLanguage(
        channelId,
        replyToMessageId,
    )
    return translateOutgoing(
        content,
        targetLanguage,
        'auto',
        fallbackSourceLanguage,
    )
}

/**
 * Returns the draft to send, or null when sending must be cancelled.
 * Returns the draft unchanged when nothing needs translation.
 */
export async function applyTranslation(
    channelId: string,
    draft: DraftMessage,
    options: TranslationOptions = {},
): Promise<DraftMessage | null> {
    if (typeof draft?.content !== 'string') return draft

    try {
        const translated = await translateDraft(
            channelId,
            draft.content,
            options,
        )
        return translated == null ? draft : { ...draft, content: translated }
    } catch (error) {
        logger.error('Failed to translate outgoing message', error)
        ToastActionCreators.open('LIVE_TRANSLATOR_SEND_FAILED', {
            text: t('toast_send_failed'),
            variant: 'critical',
        })
        return null
    }
}

/** Patches message sending and editing to translate the text first. */
export function hookOutgoing(cleanup: PluginCleanupApi) {
    cleanup(
        lazyModule(withProps<MessageActions>('sendMessage', 'editMessage')).use(
            actions => {
                const unpatches = [
                    instead(actions, 'sendMessage', async (args, original) => {
                        const [channelId, message, waitForChannelReady, extra] =
                            args

                        const draft = await applyTranslation(
                            channelId,
                            message,
                            {
                                replyToMessageId:
                                    extra?.messageReference?.message_id,
                            },
                        )
                        if (!draft) return

                        return original(
                            channelId,
                            draft,
                            waitForChannelReady,
                            extra,
                        )
                    }),
                    instead(actions, 'editMessage', async (args, original) => {
                        const [channelId, messageId, message] = args

                        const draft = await applyTranslation(
                            channelId,
                            message,
                            {
                                fallbackSourceLanguage:
                                    getSettings().myLanguage || undefined,
                            },
                        )
                        if (!draft) return

                        return original(channelId, messageId, draft)
                    }),
                ]

                setHookState('send', 'active')
                setHookState('edit', 'active')

                return () => {
                    for (const unpatch of unpatches) unpatch()
                    setHookState('send', 'waiting')
                    setHookState('edit', 'waiting')
                }
            },
        ),
    )
}
