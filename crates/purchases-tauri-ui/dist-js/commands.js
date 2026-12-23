// The Tauri command for each method of purchases-capacitor-ui's native plugin (RevenueCatUIPlugin.swift's
// pluginMethods), in its order: the method's name in snake_case. The paywall's events use Tauri's listener commands
// (register_listener, remove_listener). Keep in step with build.rs, src/commands.rs and permissions/default.toml
// (__tests__/apiParity.test.ts checks).
export const COMMANDS = {
    checkpoint: 'checkpoint',
    completePaywallPresentation: 'complete_paywall_presentation',
    resolveErrorDialog: 'resolve_error_dialog',
    detachPaywallPresenter: 'detach_paywall_presenter',
    detachErrorDialogFactory: 'detach_error_dialog_factory',
    presentPaywall: 'present_paywall',
    presentPaywallIfNeeded: 'present_paywall_if_needed',
    presentCustomerCenter: 'present_customer_center',
    resumePurchaseInitiated: 'resume_purchase_initiated',
    resumePurchaseLogicPurchase: 'resume_purchase_logic_purchase',
    resumePurchaseLogicRestore: 'resume_purchase_logic_restore',
};
