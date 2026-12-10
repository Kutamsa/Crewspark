/** Namespaced live-stream debug logging (enable in devtools: localStorage.setItem('live:debug','1')) */
const NS = '[LiveStream]';

export function liveLog(tag: string, ...args: unknown[]) {
    if (typeof window === 'undefined') return;
    try {
        if (localStorage.getItem('live:debug') === '1' || process.env.NODE_ENV === 'development') {
            console.log(`${NS}:${tag}`, ...args);
        }
    } catch {
        console.log(`${NS}:${tag}`, ...args);
    }
}

export function liveWarn(tag: string, ...args: unknown[]) {
    console.warn(`${NS}:${tag}`, ...args);
}

export function liveError(tag: string, ...args: unknown[]) {
    console.error(`${NS}:${tag}`, ...args);
}
