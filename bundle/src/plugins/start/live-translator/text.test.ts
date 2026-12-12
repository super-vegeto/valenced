import { describe, expect, test } from 'vitest'
import {
    hasTranslatableText,
    isSameLanguage,
    protect,
    restore,
    stripTranslationBypass,
} from './text'

describe('text protection', () => {
    test('protect and restore keep mentions, links, emoji, timestamps and code', () => {
        const source =
            'Ciao <@123> guarda https://example.com e `<b>` ```code``` <:emoji:456> <t:1700000000:R> @everyone'
        const { masked, tokens } = protect(source)

        expect(masked.includes('https://example.com')).toBe(false)
        expect(masked.includes('<@123>')).toBe(false)

        expect(restore(masked.replace('Ciao', 'Hello'), tokens)).toBe(
            'Hello <@123> guarda https://example.com e `<b>` ```code``` <:emoji:456> <t:1700000000:R> @everyone',
        )
    })

    test('restore appends tokens dropped by the translation service', () => {
        expect(restore('Hello', ['<@1>', 'https://example.com'])).toBe(
            'Hello <@1> https://example.com',
        )
    })

    test('messages made only of protected tokens are not translated', () => {
        const { masked } = protect(
            '<@123> https://example.com <:emoji:456> ```code```',
        )
        expect(hasTranslatableText(masked)).toBe(false)
        expect(hasTranslatableText(protect('ok').masked)).toBe(true)
    })

    test('language comparison handles regional variants', () => {
        expect(isSameLanguage('en', 'en-US')).toBe(true)
        expect(isSameLanguage('pt-BR', 'pt')).toBe(true)
        expect(isSameLanguage('en', 'fr')).toBe(false)
        expect(isSameLanguage('zh-CN', 'zh-TW')).toBe(false)
    })
})

describe('translation bypass', () => {
    test('strips a single leading backslash', () => {
        expect(stripTranslationBypass('\\hola')).toBe('hola')
        expect(stripTranslationBypass('hola')).toBeNull()
        expect(stripTranslationBypass('\\')).toBeNull()
    })
})
