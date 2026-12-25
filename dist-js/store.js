import { getPlatform, PurchasesTauriException, ExceptionCode } from './bridge.js';
/** Where this device buys: the App Store on iOS, Google Play on Android, Web Billing on desktop and in a browser */
export function getStore() {
    switch (getPlatform()) {
        case 'ios':
            return 'APP_STORE';
        case 'android':
            return 'PLAY_STORE';
        default:
            return 'RC_BILLING';
    }
}
/** The key for this device's store among `apiKeys`, or null when there is none (the app cannot buy here) */
export function apiKeyFor(apiKeys) {
    return apiKeys[getStore()] || null;
}
/** `configure`'s options with `apiKeys` resolved to purchases-capacitor's one `apiKey` */
export function resolveConfiguration(configuration) {
    const { apiKeys, ...rest } = configuration;
    if (!apiKeys) {
        return rest;
    }
    const apiKey = apiKeyFor(apiKeys);
    if (!apiKey) {
        throw new PurchasesTauriException(`No API key for ${getStore()} in apiKeys (this device buys there).`, ExceptionCode.Unavailable);
    }
    return { ...rest, apiKey };
}
