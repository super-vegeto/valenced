export type HookName = 'send' | 'edit' | 'incoming'
export type HookState = 'waiting' | 'active' | 'missing'

const state: Record<HookName, HookState> = {
    send: 'waiting',
    edit: 'waiting',
    incoming: 'waiting',
}

const listeners = new Set<() => void>()

export function getHookStatus(): Readonly<Record<HookName, HookState>> {
    return state
}

export function setHookState(name: HookName, next: HookState) {
    if (state[name] === next) return

    state[name] = next
    for (const cb of listeners) cb()
}

export function subscribeHookStatus(cb: () => void) {
    listeners.add(cb)
    return () => void listeners.delete(cb)
}

/** Marks hooks still waiting as missing. */
export function markUnresolvedHooksMissing() {
    for (const name of Object.keys(state) as HookName[])
        if (state[name] === 'waiting') setHookState(name, 'missing')
}

export function resetHookStatus() {
    for (const name of Object.keys(state) as HookName[])
        setHookState(name, 'waiting')
}
