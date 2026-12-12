import { Design } from '@valenced/discord/design'
import { getModules } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'
import { insteadJSX } from '@valenced/react/jsx-runtime'
import { createElement } from 'react'
import { StyleSheet, View } from 'react-native'
import {
    getCurrentUserId,
    MessageContentExport,
    toMessageLike,
} from './discord'
import { useIncomingTranslation } from './hooks'
import { langNameEnglish, t } from './i18n'
import { setHookState } from './status'
import { shouldTranslateMessage } from './visibility'
import type { PluginCleanupApi } from '@valenced/plugins/types'
import type { ComponentType } from 'react'
import type { TranslationValue } from './translator'

interface MessageContentProps {
    message?: unknown
    [key: string]: unknown
}

const { Text } = Design

const styles = StyleSheet.create({
    note: {
        marginTop: 4,
        gap: 2,
    },
})

function TranslationNote({ translation }: { translation: TranslationValue }) {
    return (
        <View style={styles.note}>
            <Text variant="text-xs/medium" color="text-muted">
                {t('translated_from', {
                    lang: langNameEnglish(translation.sourceCode),
                })}
            </Text>
            <Text variant="text-md/normal" color="text-default" selectable>
                {translation.text}
            </Text>
        </View>
    )
}

/**
 * Renders Discord's own message content, untouched, with the translation below.
 * Discord's stored message is never modified.
 */
function WithTranslation({
    Original,
    originalProps,
}: {
    Original: ComponentType<MessageContentProps>
    originalProps: MessageContentProps
}) {
    const message = toMessageLike(originalProps.message)
    const isOwn = message?.authorId === getCurrentUserId()
    const enabled = message ? shouldTranslateMessage(message, isOwn) : false
    const translation = useIncomingTranslation(message, enabled)

    // createElement skips the JSX patch below, so this cannot recurse.
    const original = createElement(Original, originalProps)
    if (!enabled || !translation) return original

    return (
        <View>
            {original}
            <TranslationNote translation={translation} />
        </View>
    )
}

/** Wraps the message content component to show incoming translations. */
export function hookIncoming(cleanup: PluginCleanupApi) {
    const unsub = getModules(
        withProps<Record<string, ComponentType<MessageContentProps>>>(
            MessageContentExport,
        ),
        exports => {
            const Content = exports[MessageContentExport]
            if (typeof Content !== 'function' && typeof Content !== 'object')
                return

            cleanup(
                insteadJSX(Content, ([type, props, key], jsx) =>
                    jsx(
                        WithTranslation,
                        { Original: type, originalProps: props },
                        key,
                    ),
                ),
            )
            setHookState('incoming', 'active')
        },
        { max: 1 },
    )

    cleanup(unsub, () => setHookState('incoming', 'waiting'))
}
