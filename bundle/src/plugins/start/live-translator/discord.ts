/*
 * Discord-facing access for Live Translator.
 *
 * Everything here that depends on Discord internals lives in this file and in
 * `hooks/*`, so a Discord update touches one place.
 */

import { Stores } from '@valenced/discord/flux'

/** Fields Live Translator reads from a message record. */
export interface MessageLike {
    id: string
    channelId: string
    content: string
    authorId?: string
    authorBot: boolean
}

interface RawMessage {
    id?: string
    channel_id?: string
    channelId?: string
    content?: string
    author?: { id?: string; bot?: boolean }
}

interface MessageStoreLike {
    getMessage(channelId: string, messageId: string): RawMessage | undefined
    getMessages(channelId: string): { _array?: RawMessage[] } | undefined
}

interface UserStoreLike {
    getCurrentUser(): { id: string } | undefined
}

interface ReadStateStoreLike {
    getOldestUnreadTimestamp?(channelId: string): number
}

interface SelectedChannelStoreLike {
    getChannelId(): string | undefined
}

/** Normalizes a message record, which may use snake_case or camelCase keys. */
export function toMessageLike(raw: unknown): MessageLike | undefined {
    const message = raw as RawMessage | null | undefined
    const channelId = message?.channel_id ?? message?.channelId
    if (!message?.id || !channelId) return undefined

    return {
        id: message.id,
        channelId,
        content: typeof message.content === 'string' ? message.content : '',
        authorId: message.author?.id,
        authorBot: Boolean(message.author?.bot),
    }
}

export function getCurrentUserId(): string | undefined {
    return (
        Stores.UserStore as unknown as UserStoreLike | undefined
    )?.getCurrentUser()?.id
}

export function getMessage(
    channelId: string,
    messageId: string,
): MessageLike | undefined {
    const store = Stores.MessageStore as unknown as MessageStoreLike | undefined
    return toMessageLike(store?.getMessage(channelId, messageId))
}

export function getLoadedMessages(channelId: string): MessageLike[] {
    const store = Stores.MessageStore as unknown as MessageStoreLike | undefined
    const array = store?.getMessages(channelId)?._array
    if (!Array.isArray(array)) return []

    return array.flatMap(raw => toMessageLike(raw) ?? [])
}

export function getOldestUnreadTimestamp(channelId: string): number {
    const store = Stores.ReadStateStore as unknown as
        | ReadStateStoreLike
        | undefined
    return store?.getOldestUnreadTimestamp?.(channelId) ?? 0
}

export function getSelectedChannelId(): string | undefined {
    return (
        Stores.SelectedChannelStore as unknown as
            | SelectedChannelStoreLike
            | undefined
    )?.getChannelId()
}

/**
 * Export holding Discord's message content component, matched by prop name.
 *
 * Unverified on device. The Settings screen shows "Not found" for incoming
 * messages when no module exports this name. Find the real name with Valenced
 * developer mode, then change this one constant.
 */
export const MessageContentExport = 'MessageContent'
