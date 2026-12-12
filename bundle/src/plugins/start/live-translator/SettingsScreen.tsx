import { Design } from '@valenced/discord/design'
import { useMemo, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { getSelectedChannelId } from './discord'
import { useHookStatus, useSettings } from './hooks'
import { t } from './i18n'
import { buildLanguageOptions, filterLanguageOptions } from './languageOptions'
import {
    getChannelMode,
    setChannelMode,
    TranslateMode,
    updateSettings,
} from './settings'
import type { Settings } from './settings'
import type { HookName, HookState } from './status'

const {
    Stack,
    TableRadioGroup,
    TableRadioRow,
    TableRow,
    TableRowGroup,
    TableSwitchRow,
    Text,
    TextField,
} = Design

const MaxVisibleMatches = 10

const styles = StyleSheet.create({
    scroll: { flex: 1 },
    content: { padding: 16 },
})

type LanguageKey = 'myLanguage' | 'targetLanguage'
type SwitchKey =
    | 'autoTarget'
    | 'translateBots'
    | 'translateHistory'
    | 'useGlobalMode'

function LanguagePicker({
    settingKey,
    title,
    disabled,
}: {
    settingKey: LanguageKey
    title: string
    disabled?: boolean
}) {
    const settings = useSettings()
    const [open, setOpen] = useState(false)
    const [query, setQuery] = useState('')

    // biome-ignore lint/correctness/useExhaustiveDependencies: names are localized to myLanguage
    const options = useMemo(buildLanguageOptions, [settings.myLanguage])
    const matches = useMemo(
        () => filterLanguageOptions(options, query).slice(0, MaxVisibleMatches),
        [options, query],
    )

    const value = settings[settingKey]
    const selected = options.find(option => option.value === value)

    const choose = (code: string) => {
        updateSettings({ [settingKey]: code })
        setOpen(false)
        setQuery('')
    }

    return (
        <Stack spacing={8}>
            <TableRowGroup
                title={disabled ? `${title} (${t('auto_active')})` : title}
            >
                <TableRow
                    label={selected?.label ?? t('not_set')}
                    arrow
                    disabled={disabled}
                    onPress={() => setOpen(previous => !previous)}
                />
            </TableRowGroup>
            {open && !disabled && (
                <>
                    <TextField
                        placeholder={t('pick_placeholder')}
                        value={query}
                        onChange={setQuery}
                    />
                    <TableRowGroup>
                        {matches.length ? (
                            matches.map(option => (
                                <TableRow
                                    key={option.value}
                                    label={option.label}
                                    onPress={() => choose(option.value)}
                                />
                            ))
                        ) : (
                            <TableRow label={t('no_results')} disabled />
                        )}
                    </TableRowGroup>
                </>
            )}
        </Stack>
    )
}

function Switch({
    settingKey,
    title,
    description,
}: {
    settingKey: SwitchKey
    title: string
    description: string
}) {
    const settings = useSettings()

    return (
        <TableSwitchRow
            label={title}
            subLabel={description}
            value={settings[settingKey]}
            onValueChange={value =>
                updateSettings({ [settingKey]: value } as Partial<Settings>)
            }
        />
    )
}

function ModePicker() {
    const settings = useSettings()

    // Per-channel mode needs a channel. Global mode ignores the id.
    const channelId = getSelectedChannelId() ?? ''
    const canChoose = settings.useGlobalMode || Boolean(channelId)

    return (
        <TableRadioGroup<TranslateMode>
            title={`${t('title_mode')} (${t(
                settings.useGlobalMode ? 'scope_global' : 'scope_channel',
            )})`}
            value={getChannelMode(channelId)}
            onChange={mode => canChoose && setChannelMode(channelId, mode)}
        >
            <TableRadioRow
                label={t('mode_off')}
                subLabel={t('mode_off_desc')}
                value={TranslateMode.Off}
            />
            <TableRadioRow
                label={t('mode_send')}
                subLabel={t('mode_send_desc')}
                value={TranslateMode.Send}
            />
            <TableRadioRow
                label={t('mode_both')}
                subLabel={t('mode_both_desc')}
                value={TranslateMode.Both}
            />
        </TableRadioGroup>
    )
}

function stateText(state: HookState) {
    return t(
        state === 'active'
            ? 'status_ok'
            : state === 'missing'
              ? 'status_missing'
              : 'status_waiting',
    )
}

const HookLabels: Array<[HookName, Parameters<typeof t>[0]]> = [
    ['send', 'status_send'],
    ['edit', 'status_edit'],
    ['incoming', 'status_incoming'],
]

function HookStatus() {
    const status = useHookStatus()

    return (
        <TableRowGroup title={t('status_title')}>
            {HookLabels.map(([name, label]) => (
                <TableRow
                    key={name}
                    label={t(label)}
                    subLabel={stateText(status[name])}
                />
            ))}
        </TableRowGroup>
    )
}

export default function SettingsScreen() {
    const { myLanguage, autoTarget } = useSettings()

    return (
        <ScrollView style={styles.scroll}>
            <View style={styles.content}>
                <Stack spacing={16}>
                    <ModePicker />
                    <LanguagePicker
                        settingKey="myLanguage"
                        title={t('title_my')}
                    />
                    {!myLanguage && (
                        <Text variant="text-sm/normal" color="text-muted">
                            {t('your_language_needed')}
                        </Text>
                    )}
                    <LanguagePicker
                        settingKey="targetLanguage"
                        title={t('title_target')}
                        disabled={autoTarget}
                    />
                    <TableRowGroup>
                        <Switch
                            settingKey="autoTarget"
                            title={t('title_auto')}
                            description={t('set_auto')}
                        />
                        <Switch
                            settingKey="translateBots"
                            title={t('title_bots')}
                            description={t('set_bots')}
                        />
                        <Switch
                            settingKey="translateHistory"
                            title={t('title_history')}
                            description={t('set_history')}
                        />
                        <Switch
                            settingKey="useGlobalMode"
                            title={t('title_global')}
                            description={t('set_global')}
                        />
                    </TableRowGroup>
                    <HookStatus />
                    <Text variant="text-sm/normal" color="text-muted">
                        {t('privacy')}
                    </Text>
                </Stack>
            </View>
        </ScrollView>
    )
}
