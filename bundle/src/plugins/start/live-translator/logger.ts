const Prefix = '[LiveTranslator]'

function write(level: 'log' | 'warn' | 'error', args: unknown[]) {
    console[level](Prefix, ...args)
}

export const logger = {
    debug: (...args: unknown[]) => {
        if (__DEV__) write('log', args)
    },
    warn: (...args: unknown[]) => write('warn', args),
    error: (...args: unknown[]) => write('error', args),
}
