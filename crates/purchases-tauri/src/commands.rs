//! The commands. Each passes its arguments, as the page sent them, to the method of the same name in the
//! Swift / Kotlin plugin, and hands back what the plugin returns. The work is purchases-hybrid-common's.

use serde_json::Value;
use tauri::{
  ipc::{InvokeBody, Request},
  AppHandle, Runtime, Webview,
};

use crate::{PurchasesExt, Result};

/// The arguments as the page sent them (the object purchases-capacitor's plugin receives)
fn args(request: &Request<'_>) -> Value {
  match request.body() {
    InvokeBody::Json(value) => value.clone(),
    InvokeBody::Raw(_) => Value::Object(Default::default()),
  }
}

macro_rules! commands {
  ($($name:ident => $method:literal),* $(,)?) => {
    $(
      #[tauri::command]
      pub(crate) async fn $name<R: Runtime>(
        app: AppHandle<R>,
        webview: Webview<R>,
        request: Request<'_>,
      ) -> Result<Value> {
        app.purchases().call(&webview, $method, args(&request)).await
      }
    )*

    pub(crate) fn handler<R: Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
      tauri::generate_handler![$($name),*]
    }

    /// (command, method) — the Tauri command and the Swift / Kotlin method it calls
    #[allow(dead_code)]
    pub const COMMANDS: &[(&str, &str)] = &[$((stringify!($name), $method)),*];
  };
}

// purchases-capacitor's PurchasesPlugin (src/definitions.ts), in its order
commands! {
  configure => "configure",
  get_virtual_currencies => "getVirtualCurrencies",
  invalidate_virtual_currencies_cache => "invalidateVirtualCurrenciesCache",
  get_cached_virtual_currencies => "getCachedVirtualCurrencies",
  parse_as_web_purchase_redemption => "parseAsWebPurchaseRedemption",
  redeem_web_purchase => "redeemWebPurchase",
  set_mock_web_results => "setMockWebResults",
  set_simulates_ask_to_buy_in_sandbox => "setSimulatesAskToBuyInSandbox",
  add_customer_info_update_listener => "addCustomerInfoUpdateListener",
  remove_customer_info_update_listener => "removeCustomerInfoUpdateListener",
  get_offerings => "getOfferings",
  get_current_offering_for_placement => "getCurrentOfferingForPlacement",
  sync_attributes_and_offerings_if_needed => "syncAttributesAndOfferingsIfNeeded",
  get_products => "getProducts",
  purchase_store_product => "purchaseStoreProduct",
  purchase_discounted_product => "purchaseDiscountedProduct",
  purchase_package => "purchasePackage",
  purchase_subscription_option => "purchaseSubscriptionOption",
  purchase_discounted_package => "purchaseDiscountedPackage",
  restore_purchases => "restorePurchases",
  record_purchase => "recordPurchase",
  get_app_user_id => "getAppUserID",
  get_storefront => "getStorefront",
  log_in => "logIn",
  log_out => "logOut",
  set_log_level => "setLogLevel",
  set_log_handler => "setLogHandler",
  get_customer_info => "getCustomerInfo",
  sync_purchases => "syncPurchases",
  sync_observer_mode_amazon_purchase => "syncObserverModeAmazonPurchase",
  sync_amazon_purchase => "syncAmazonPurchase",
  enable_ad_services_attribution_token_collection => "enableAdServicesAttributionTokenCollection",
  is_anonymous => "isAnonymous",
  check_trial_or_introductory_price_eligibility => "checkTrialOrIntroductoryPriceEligibility",
  get_promotional_offer => "getPromotionalOffer",
  get_eligible_win_back_offers_for_product => "getEligibleWinBackOffersForProduct",
  get_eligible_win_back_offers_for_package => "getEligibleWinBackOffersForPackage",
  purchase_product_with_win_back_offer => "purchaseProductWithWinBackOffer",
  purchase_package_with_win_back_offer => "purchasePackageWithWinBackOffer",
  invalidate_customer_info_cache => "invalidateCustomerInfoCache",
  present_code_redemption_sheet => "presentCodeRedemptionSheet",
  set_attributes => "setAttributes",
  set_email => "setEmail",
  set_phone_number => "setPhoneNumber",
  set_display_name => "setDisplayName",
  set_push_token => "setPushToken",
  set_proxy_url => "setProxyURL",
  collect_device_identifiers => "collectDeviceIdentifiers",
  set_adjust_id => "setAdjustID",
  set_appsflyer_id => "setAppsflyerID",
  set_fb_anonymous_id => "setFBAnonymousID",
  set_mparticle_id => "setMparticleID",
  set_clever_tap_id => "setCleverTapID",
  set_mixpanel_distinct_id => "setMixpanelDistinctID",
  set_firebase_app_instance_id => "setFirebaseAppInstanceID",
  set_onesignal_id => "setOnesignalID",
  set_onesignal_user_id => "setOnesignalUserID",
  set_singular_device_id => "setSingularDeviceID",
  set_airship_channel_id => "setAirshipChannelID",
  set_media_source => "setMediaSource",
  set_campaign => "setCampaign",
  set_ad_group => "setAdGroup",
  set_ad => "setAd",
  set_keyword => "setKeyword",
  set_creative => "setCreative",
  can_make_payments => "canMakePayments",
  begin_refund_request_for_active_entitlement => "beginRefundRequestForActiveEntitlement",
  begin_refund_request_for_entitlement => "beginRefundRequestForEntitlement",
  begin_refund_request_for_product => "beginRefundRequestForProduct",
  show_in_app_messages => "showInAppMessages",
  is_configured => "isConfigured",
  override_preferred_ui_locale => "overridePreferredUILocale",
  track_custom_paywall_impression => "trackCustomPaywallImpression",
}
