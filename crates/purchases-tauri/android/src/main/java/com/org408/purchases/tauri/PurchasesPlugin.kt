// purchases-capacitor: android/src/main/java/com/revenuecat/purchases/capacitor/PurchasesPlugin.kt
//
// The same plugin on Tauri: Capacitor's call is Tauri's Invoke wrapped in PluginCall (PluginCall.kt), and the
// callbacks Capacitor keeps alive are Tauri channels. Everything else is purchases-capacitor's.
package com.org408.purchases.tauri

import android.app.Activity
import android.util.Log
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import com.revenuecat.purchases.CustomerInfo
import com.revenuecat.purchases.DangerousSettings
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.PurchasesAreCompletedBy
import com.revenuecat.purchases.Store
import com.revenuecat.purchases.common.PlatformInfo
import com.revenuecat.purchases.hybridcommon.ErrorContainer
import com.revenuecat.purchases.hybridcommon.OnNullableResult
import com.revenuecat.purchases.hybridcommon.OnResult
import com.revenuecat.purchases.hybridcommon.OnResultAny
import com.revenuecat.purchases.hybridcommon.OnResultList
import com.revenuecat.purchases.hybridcommon.configure
import com.revenuecat.purchases.hybridcommon.getProductInfo
import com.revenuecat.purchases.hybridcommon.isWebPurchaseRedemptionURL
import com.revenuecat.purchases.hybridcommon.mappers.convertToMap
import com.revenuecat.purchases.hybridcommon.mappers.mapAsync
import com.revenuecat.purchases.hybridcommon.purchaseProduct
import com.revenuecat.purchases.hybridcommon.showInAppMessagesIfNeeded
import com.revenuecat.purchases.interfaces.UpdatedCustomerInfoListener
import com.revenuecat.purchases.models.InAppMessageType
import org.json.JSONArray
import org.json.JSONObject
import com.revenuecat.purchases.hybridcommon.canMakePayments as canMakePaymentsCommon
import com.revenuecat.purchases.hybridcommon.checkTrialOrIntroductoryPriceEligibility as checkTrialOrIntroductoryPriceEligibilityCommon
import com.revenuecat.purchases.hybridcommon.collectDeviceIdentifiers as collectDeviceIdentifiersCommon
import com.revenuecat.purchases.hybridcommon.getAppUserID as getAppUserIDCommon
import com.revenuecat.purchases.hybridcommon.getCachedVirtualCurrencies as getCachedVirtualCurrenciesCommon
import com.revenuecat.purchases.hybridcommon.getCurrentOfferingForPlacement as getCurrentOfferingForPlacementCommon
import com.revenuecat.purchases.hybridcommon.getCustomerInfo as getCustomerInfoCommon
import com.revenuecat.purchases.hybridcommon.getOfferings as getOfferingsCommon
import com.revenuecat.purchases.hybridcommon.getStorefront as getStorefrontCommon
import com.revenuecat.purchases.hybridcommon.getVirtualCurrencies as getVirtualCurrenciesCommon
import com.revenuecat.purchases.hybridcommon.invalidateCustomerInfoCache as invalidateCustomerInfoCacheCommon
import com.revenuecat.purchases.hybridcommon.invalidateVirtualCurrenciesCache as invalidateVirtualCurrenciesCacheCommon
import com.revenuecat.purchases.hybridcommon.isAnonymous as isAnonymousCommon
import com.revenuecat.purchases.hybridcommon.logIn as logInCommon
import com.revenuecat.purchases.hybridcommon.logOut as logOutCommon
import com.revenuecat.purchases.hybridcommon.purchasePackage as purchasePackageCommon
import com.revenuecat.purchases.hybridcommon.purchaseSubscriptionOption as purchaseSubscriptionOptionCommon
import com.revenuecat.purchases.hybridcommon.redeemWebPurchase as redeemWebPurchaseCommon
import com.revenuecat.purchases.hybridcommon.restorePurchases as restorePurchasesCommon
import com.revenuecat.purchases.hybridcommon.setAd as setAdCommon
import com.revenuecat.purchases.hybridcommon.setAdGroup as setAdGroupCommon
import com.revenuecat.purchases.hybridcommon.setAdjustID as setAdjustIDCommon
import com.revenuecat.purchases.hybridcommon.setAirshipChannelID as setAirshipChannelIDCommon
import com.revenuecat.purchases.hybridcommon.setAppsflyerID as setAppsflyerIDCommon
import com.revenuecat.purchases.hybridcommon.setAttributes as setAttributesCommon
import com.revenuecat.purchases.hybridcommon.setCampaign as setCampaignCommon
import com.revenuecat.purchases.hybridcommon.setCleverTapID as setCleverTapIDCommon
import com.revenuecat.purchases.hybridcommon.setCreative as setCreativeCommon
import com.revenuecat.purchases.hybridcommon.setDisplayName as setDisplayNameCommon
import com.revenuecat.purchases.hybridcommon.setEmail as setEmailCommon
import com.revenuecat.purchases.hybridcommon.setFBAnonymousID as setFBAnonymousIDCommon
import com.revenuecat.purchases.hybridcommon.setFirebaseAppInstanceID as setFirebaseAppInstanceIDCommon
import com.revenuecat.purchases.hybridcommon.setKeyword as setKeywordCommon
import com.revenuecat.purchases.hybridcommon.setLogHandler as setLogHandlerCommon
import com.revenuecat.purchases.hybridcommon.setLogLevel as setLogLevelCommon
import com.revenuecat.purchases.hybridcommon.setMediaSource as setMediaSourceCommon
import com.revenuecat.purchases.hybridcommon.setMixpanelDistinctID as setMixpanelDistinctIDCommon
import com.revenuecat.purchases.hybridcommon.setMparticleID as setMparticleIDCommon
import com.revenuecat.purchases.hybridcommon.setOnesignalID as setOnesignalIDCommon
import com.revenuecat.purchases.hybridcommon.setOnesignalUserID as setOnesignalUserIDCommon
import com.revenuecat.purchases.hybridcommon.setPhoneNumber as setPhoneNumberCommon
import com.revenuecat.purchases.hybridcommon.setProxyURLString as setProxyURLStringCommon
import com.revenuecat.purchases.hybridcommon.setPushToken as setPushTokenCommon
import com.revenuecat.purchases.hybridcommon.setSingularDeviceID as setSingularDeviceIDCommon
import com.revenuecat.purchases.hybridcommon.syncAttributesAndOfferingsIfNeeded as syncAttributesAndOfferingsIfNeededCommon
import com.revenuecat.purchases.hybridcommon.syncPurchases as syncPurchasesCommon
import com.revenuecat.purchases.hybridcommon.overridePreferredLocale as overridePreferredLocaleCommon
import com.revenuecat.purchases.hybridcommon.trackCustomPaywallImpression as trackCustomPaywallImpressionCommon

@Suppress("unused")
@TauriPlugin
class PurchasesPlugin(private val activity: Activity) : Plugin(activity) {
    /** The page's listeners, by the id addCustomerInfoUpdateListener returned (Capacitor: the kept-alive calls' ids) */
    private val customerInfoListeners = mutableListOf<Pair<String, Channel>>()
    @Volatile
    private var lastSeenCustomerInfo: CustomerInfo? = null
    private var logHandler: Channel? = null

    companion object {
        private const val PLATFORM_NAME = "tauri"
        /** purchases-tauri's version (Cargo.toml and package.json) */
        private const val PLUGIN_VERSION = "0.2.4"

        private const val CUSTOMER_INFO_KEY = "customerInfo"
    }

    @Command
    fun configure(invoke: Invoke) {
        val call = PluginCall(invoke)
        val apiKey = call.getStringOrReject("apiKey") ?: return
        val appUserID = call.getString("appUserID")
        val purchasesAreCompletedByString = call.getString("purchasesAreCompletedBy")
        val purchasesAreCompletedBy = if (purchasesAreCompletedByString == PurchasesAreCompletedBy.REVENUECAT.name) {
            PurchasesAreCompletedBy.REVENUECAT.name
        } else {
            call.getObject("purchasesAreCompletedBy")?.getString("type")
        }
        val useAmazon = call.getBoolean("useAmazon")
        val store = if (useAmazon == true) Store.AMAZON else Store.PLAY_STORE
        val platformInfo = PlatformInfo(PLATFORM_NAME, PLUGIN_VERSION)
        val shouldShowInAppMessages = call.getBoolean("shouldShowInAppMessagesAutomatically")
        val entitlementVerificationMode = call.getString("entitlementVerificationMode")
        val pendingTransactionsForPrepaidPlansEnabled = call.getBoolean("pendingTransactionsForPrepaidPlansEnabled")
        val diagnosticsEnabled = call.getBoolean("diagnosticsEnabled")
        val automaticDeviceIdentifierCollectionEnabled = call.getBoolean("automaticDeviceIdentifierCollectionEnabled")
        val deviceIdentifierCollectionMode = call.getString("deviceIdentifierCollectionMode")
        val preferredLocale = call.getString("preferredUILocaleOverride")
        val dangerousSettings = DangerousSettings()
        val forceAllowTestStoreInReleaseBuilds = call.getObject("dangerousSettings")
            ?.optBoolean("forceAllowTestStoreInReleaseBuilds", false) ?: false
        if (forceAllowTestStoreInReleaseBuilds) {
            dangerousSettings.forceAllowTestStoreInReleaseBuilds()
        }

        configure(
            activity.applicationContext,
            apiKey,
            appUserID,
            purchasesAreCompletedBy,
            platformInfo,
            store,
            dangerousSettings = dangerousSettings,
            shouldShowInAppMessagesAutomatically = shouldShowInAppMessages,
            verificationMode = entitlementVerificationMode,
            pendingTransactionsForPrepaidPlansEnabled = pendingTransactionsForPrepaidPlansEnabled,
            diagnosticsEnabled = diagnosticsEnabled,
            automaticDeviceIdentifierCollectionEnabled = automaticDeviceIdentifierCollectionEnabled,
            preferredLocale = preferredLocale,
            deviceIdentifierCollectionMode = deviceIdentifierCollectionMode,
        )
        Purchases.sharedInstance.updatedCustomerInfoListener = UpdatedCustomerInfoListener { customerInfo ->
            lastSeenCustomerInfo = customerInfo
            customerInfo.mapAsync { map ->
                for ((_, channel) in customerInfoListeners.toList()) {
                    channel.sendMap(map)
                }
            }
        }
        call.resolve()
    }

    @Command
    fun getVirtualCurrencies(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        getVirtualCurrenciesCommon(getOnResult(call, "virtualCurrencies"))
    }  

    @Command
    fun invalidateVirtualCurrenciesCache(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        invalidateVirtualCurrenciesCacheCommon()
        call.resolve()
    }

    @Command
    fun getCachedVirtualCurrencies(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        call.resolveWithMap(mapOf("cachedVirtualCurrencies" to getCachedVirtualCurrenciesCommon()))
    }

    @Command
    fun parseAsWebPurchaseRedemption(invoke: Invoke) {
        val call = PluginCall(invoke)
        val urlString = call.getStringOrReject("urlString") ?: return
        if (isWebPurchaseRedemptionURL(urlString)) {
            call.resolveWithMap(mapOf("webPurchaseRedemption" to mapOf("redemptionLink" to urlString)))
        } else {
            call.resolveWithMap(mapOf("webPurchaseRedemption" to null))
        }
    }

    @Command
    fun redeemWebPurchase(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val webPurchaseRedemption = call.getObjectOrReject("webPurchaseRedemption") ?: return
        val redemptionLink = webPurchaseRedemption.getStringOrReject(call, "redemptionLink") ?: return
        redeemWebPurchaseCommon(redemptionLink, getOnResult(call))
    }

    @Command
    fun setMockWebResults(invoke: Invoke) {
        val call = PluginCall(invoke)
        Log.e(
            "PurchasesTauri",
            "Cannot enable mock web results in Android."
        )
        call.resolve()
    }

    @Command
    fun setSimulatesAskToBuyInSandbox(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("setSimulatesAskToBuyInSandbox")
        call.resolve()
    }

    @Command
    fun addCustomerInfoUpdateListener(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val channel = getChannelOrReject(invoke, call) ?: return
        val callbackId = channel.id.toString()
        customerInfoListeners.add(callbackId to channel)
        lastSeenCustomerInfo?.let { it.mapAsync { map -> channel.sendMap(map) } }
        call.resolveWithMap(mapOf("callbackId" to callbackId))
    }

    @Command
    fun removeCustomerInfoUpdateListener(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val callbackIDToRemove = call.getStringOrReject("listenerToRemove") ?: return
        val wasRemoved = customerInfoListeners.removeAll { it.first == callbackIDToRemove }
        call.resolveWithMap(mapOf("wasRemoved" to wasRemoved))
    }

    @Command
    fun getOfferings(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        getOfferingsCommon(getOnResult(call))
    }

    @Command
    fun getCurrentOfferingForPlacement(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val placementIdentifier = call.getStringOrReject("placementIdentifier") ?: return
        getCurrentOfferingForPlacementCommon(placementIdentifier, getOnNullableResult(call))
    }

    @Command
    fun syncAttributesAndOfferingsIfNeeded(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        syncAttributesAndOfferingsIfNeededCommon(getOnResult(call))
    }

    @Command
    fun getProducts(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val productIdentifiers = call.getArrayOrReject("productIdentifiers") ?: return
        val type = call.getString("type") ?: "SUBSCRIPTION"
        getProductInfo(productIdentifiers.toList(), type, object : OnResultList {
            override fun onReceived(map: List<Map<String, Any?>>) {
                val ret = JSObject()
                ret.put("products", convertListToJSArray(map))
                call.resolve(ret)
            }

            override fun onError(errorContainer: ErrorContainer) {
                rejectWithErrorContainer(call, errorContainer)
            }
        })
    }

    @Command
    fun purchaseStoreProduct(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val storeProduct = call.getObjectOrReject("product") ?: return
        val productIdentifier = storeProduct.getStringOrReject(call, "identifier") ?: return
        val type = storeProduct.getStringOrReject(call, "productCategory") ?: return
        val presentedOfferingContext = storeProduct.optJSONObject("presentedOfferingContext")
        val optionalPurchaseParams = PurchaseOptionalInfoParams.fromCall(call)
        purchaseProduct(
            activity,
            productIdentifier,
            type,
            googleBasePlanId = null,
            optionalPurchaseParams.oldProductIdentifier,
            googleReplacementModeInt = null,
            optionalPurchaseParams.isPersonalizedPrice,
            presentedOfferingContext?.convertToAnyMap(),
            getOnResult(call),
            storeReplacementModeString = optionalPurchaseParams.replacementMode,
        )
    }

    @Command
    fun purchaseDiscountedProduct(invoke: Invoke) {
        val call = PluginCall(invoke)
        rejectNotSupportedInAndroid(call, "purchaseDiscountedProduct")
    }

    @Command
    fun purchaseDiscountedPackage(invoke: Invoke) {
        val call = PluginCall(invoke)
        rejectNotSupportedInAndroid(call, "purchaseDiscountedPackage")
    }

    @Command
    fun purchasePackage(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val packageToPurchase = call.getObjectOrReject("aPackage") ?: return
        val packageIdentifier = packageToPurchase.getStringOrReject(call, "identifier") ?: return
        val presentedOfferingContext = packageToPurchase.getObjectOrReject(call, "presentedOfferingContext") ?: return
        val optionalPurchaseParams = PurchaseOptionalInfoParams.fromCall(call)

        purchasePackageCommon(
            activity,
            packageIdentifier,
            presentedOfferingContext.convertToAnyMap(),
            optionalPurchaseParams.oldProductIdentifier,
            googleReplacementModeInt = null,
            optionalPurchaseParams.isPersonalizedPrice,
            getOnResult(call),
            storeReplacementModeString = optionalPurchaseParams.replacementMode,
        )
    }

    @Command
    fun purchaseSubscriptionOption(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val subscriptionOption = call.getObjectOrReject("subscriptionOption") ?: return
        val productId = subscriptionOption.getStringOrReject(call, "productId") ?: return
        val subscriptionOptionId = subscriptionOption.getStringOrReject(call, "id") ?: return
        val presentedOfferingContext = subscriptionOption.optJSONObject("presentedOfferingContext")
        val optionalPurchaseParams = PurchaseOptionalInfoParams.fromCall(call)

        purchaseSubscriptionOptionCommon(
            activity,
            productId,
            subscriptionOptionId,
            optionalPurchaseParams.oldProductIdentifier,
            googleReplacementModeInt = null,
            optionalPurchaseParams.isPersonalizedPrice,
            presentedOfferingContext?.convertToAnyMap(),
            getOnResult(call),
            storeReplacementModeString = optionalPurchaseParams.replacementMode,
        )
    }

    @Command
    fun restorePurchases(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        restorePurchasesCommon(getOnResult(call, CUSTOMER_INFO_KEY))
    }

    @Command
    fun recordPurchase(invoke: Invoke) {
        val call = PluginCall(invoke)
        rejectNotSupportedInAndroid(call, "recordPurchase")
    }

    @Command
    fun getAppUserID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        call.resolveWithMap(mapOf("appUserID" to getAppUserIDCommon()))
    }

    @Command
    fun getStorefront(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        getStorefrontCommon { storefront ->
            if (storefront == null) {
                call.reject("Storefront info could not be obtained for account.")
                return@getStorefrontCommon
            }
            call.resolveWithMap(storefront)
        }
    }

    @Command
    fun logIn(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val appUserID = call.getStringOrReject("appUserID") ?: return
        logInCommon(appUserID, getOnResult(call))
    }

    @Command
    fun logOut(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        logOutCommon(getOnResult(call, CUSTOMER_INFO_KEY))
    }

    @Command
    fun setLogLevel(invoke: Invoke) {
        val call = PluginCall(invoke)
        val logLevel = call.getStringOrReject("level") ?: return
        setLogLevelCommon(logLevel)
        call.resolve()
    }

    @Command
    fun setLogHandler(invoke: Invoke) {
        val call = PluginCall(invoke)
        val channel = getChannelOrReject(invoke, call) ?: return
        logHandler = channel
        setLogHandlerCommon {
            logHandler?.sendMap(it)
        }
        call.resolve()
    }

    @Command
    fun getCustomerInfo(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        getCustomerInfoCommon(getOnResult(call, CUSTOMER_INFO_KEY))
    }

    @Command
    fun syncPurchases(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        syncPurchasesCommon(getOnResult(call))
    }

    @Command
    fun syncObserverModeAmazonPurchase(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val productID = call.getStringOrReject("productID") ?: return
        val receiptID = call.getStringOrReject("receiptID") ?: return
        val amazonUserID = call.getStringOrReject("amazonUserID") ?: return
        val isoCurrencyCode = call.getString("isoCurrencyCode")
        val price = call.getDouble("price")
        @Suppress("DEPRECATION")
        Purchases.sharedInstance.syncAmazonPurchase(
            productID,
            receiptID,
            amazonUserID,
            isoCurrencyCode,
            price,
        )
        call.resolve()
    }

    @Command
    fun syncAmazonPurchase(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val productID = call.getStringOrReject("productID") ?: return
        val receiptID = call.getStringOrReject("receiptID") ?: return
        val amazonUserID = call.getStringOrReject("amazonUserID") ?: return
        val isoCurrencyCode = call.getString("isoCurrencyCode")
        val price = call.getDouble("price")
        val purchaseTime = call.getLongOrReject("purchaseTime") ?: return
        Purchases.sharedInstance.syncAmazonPurchase(
            productID,
            receiptID,
            amazonUserID,
            isoCurrencyCode,
            price,
            purchaseTime,
        )
        call.resolve()
    }

    @Command
    fun enableAdServicesAttributionTokenCollection(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("enableAdServicesAttributionTokenCollection")
        call.resolve()
    }

    @Command
    fun isAnonymous(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        call.resolveWithMap(mapOf("isAnonymous" to isAnonymousCommon()))
    }

    @Command
    fun checkTrialOrIntroductoryPriceEligibility(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val productIdentifiers = call.getArrayOrReject("productIdentifiers") ?: return
        val eligibilityMap = checkTrialOrIntroductoryPriceEligibilityCommon(productIdentifiers.toList())
        call.resolveWithMap(eligibilityMap)
    }

    @Command
    fun getPromotionalOffer(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("getPromotionalOffer")
        call.resolve()
    }

    @Command
    fun getEligibleWinBackOffersForProduct(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("getEligibleWinBackOffersForProduct")
        call.unavailable()
    }

    @Command
    fun getEligibleWinBackOffersForPackage(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("getEligibleWinBackOffersForPackage")
        call.unavailable()
    }

    @Command
    fun purchaseProductWithWinBackOffer(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("purchaseProductWithWinBackOffer")
        call.unavailable()
    }

    @Command
    fun purchasePackageWithWinBackOffer(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("purchasePackageWithWinBackOffer")
        call.unavailable()
    }

    @Command
    fun invalidateCustomerInfoCache(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        invalidateCustomerInfoCacheCommon()
        call.resolve()
    }

    @Command
    fun presentCodeRedemptionSheet(invoke: Invoke) {
        val call = PluginCall(invoke)
        logNotSupportedFunctionalityInAndroid("presentCodeRedemptionSheet")
        call.resolve()
    }

    @Command
    fun setAttributes(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val attributes = call.data.convertToMap()
        setAttributesCommon(attributes)
        call.resolve()
    }

    @Command
    fun setEmail(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val email = call.getString("email")
        setEmailCommon(email)
        call.resolve()
    }

    @Command
    fun setPhoneNumber(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val phoneNumber = call.getString("phoneNumber")
        setPhoneNumberCommon(phoneNumber)
        call.resolve()
    }

    @Command
    fun setDisplayName(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val displayName = call.getString("displayName")
        setDisplayNameCommon(displayName)
        call.resolve()
    }

    @Command
    fun setPushToken(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val pushToken = call.getString("pushToken")
        setPushTokenCommon(pushToken)
        call.resolve()
    }

    @Command
    fun setProxyURL(invoke: Invoke) {
        val call = PluginCall(invoke)
        val urlString = call.getString("url")
        setProxyURLStringCommon(urlString)
        call.resolve()
    }

    @Command
    fun collectDeviceIdentifiers(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        collectDeviceIdentifiersCommon()
        call.resolve()
    }

    @Command
    fun setAdjustID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val adjustID = call.getString("adjustID")
        setAdjustIDCommon(adjustID)
        call.resolve()
    }

    @Command
    fun setAppsflyerID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val appsflyerID = call.getString("appsflyerID")
        setAppsflyerIDCommon(appsflyerID)
        call.resolve()
    }

    @Command
    fun setFBAnonymousID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val fbAnonymousID = call.getString("fbAnonymousID")
        setFBAnonymousIDCommon(fbAnonymousID)
        call.resolve()
    }

    @Command
    fun setMparticleID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val mparticleID = call.getString("mparticleID")
        setMparticleIDCommon(mparticleID)
        call.resolve()
    }

    @Command
    fun setCleverTapID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val cleverTapID = call.getString("cleverTapID")
        setCleverTapIDCommon(cleverTapID)
        call.resolve()
    }

    @Command
    fun setMixpanelDistinctID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val mixpanelDistinctID = call.getString("mixpanelDistinctID")
        setMixpanelDistinctIDCommon(mixpanelDistinctID)
        call.resolve()
    }

    @Command
    fun setFirebaseAppInstanceID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val firebaseAppInstanceID = call.getString("firebaseAppInstanceID")
        setFirebaseAppInstanceIDCommon(firebaseAppInstanceID)
        call.resolve()
    }

    @Command
    fun setOnesignalID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val onesignalID = call.getString("onesignalID")
        setOnesignalIDCommon(onesignalID)
        call.resolve()
    }

    @Command
    fun setOnesignalUserID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val onesignalUserID = call.getString("onesignalUserID")
        setOnesignalUserIDCommon(onesignalUserID)
        call.resolve()
    }

    @Command
    fun setSingularDeviceID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val singularDeviceID = call.getString("singularDeviceID")
        setSingularDeviceIDCommon(singularDeviceID)
        call.resolve()
    }

    @Command
    fun setAirshipChannelID(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val airshipChannelID = call.getString("airshipChannelID")
        setAirshipChannelIDCommon(airshipChannelID)
        call.resolve()
    }

    @Command
    fun setMediaSource(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val mediaSource = call.getString("mediaSource")
        setMediaSourceCommon(mediaSource)
        call.resolve()
    }

    @Command
    fun setCampaign(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val campaign = call.getString("campaign")
        setCampaignCommon(campaign)
        call.resolve()
    }

    @Command
    fun setAdGroup(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val adGroup = call.getString("adGroup")
        setAdGroupCommon(adGroup)
        call.resolve()
    }

    @Command
    fun setAd(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val ad = call.getString("ad")
        setAdCommon(ad)
        call.resolve()
    }

    @Command
    fun setKeyword(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val keyword = call.getString("keyword")
        setKeywordCommon(keyword)
        call.resolve()
    }

    @Command
    fun setCreative(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val creative = call.getString("creative")
        setCreativeCommon(creative)
        call.resolve()
    }

    @Command
    fun canMakePayments(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val features = call.getArray("features")?.toList<Int>() ?: emptyList()
        canMakePaymentsCommon(
            activity,
            features,
            object : OnResultAny<Boolean> {
                override fun onError(errorContainer: ErrorContainer?) {
                    if (errorContainer == null) call.reject("Unknown error calculating if payments can be performed")
                    else rejectWithErrorContainer(call, errorContainer)
                }

                override fun onReceived(result: Boolean) {
                    call.resolveWithMap(mapOf("canMakePayments" to result))
                }
            }
        )
    }

    @Command
    fun beginRefundRequestForActiveEntitlement(invoke: Invoke) {
        val call = PluginCall(invoke)
        rejectNotSupportedInAndroid(call, "beginRefundRequestForActiveEntitlement")
    }

    @Command
    fun beginRefundRequestForEntitlement(invoke: Invoke) {
        val call = PluginCall(invoke)
        rejectNotSupportedInAndroid(call, "beginRefundRequestForEntitlement")
    }

    @Command
    fun beginRefundRequestForProduct(invoke: Invoke) {
        val call = PluginCall(invoke)
        rejectNotSupportedInAndroid(call, "beginRefundRequestForProduct")
    }

    @Command
    fun showInAppMessages(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val messageTypes = call.getArray("messageTypes")?.toList<Int>()?.mapNotNull {
            InAppMessageType.values().getOrNull(it)
        }
        showInAppMessagesIfNeeded(activity, messageTypes)
        call.resolve()
    }

    @Command
    fun isConfigured(invoke: Invoke) {
        val call = PluginCall(invoke)
        call.resolveWithMap(mapOf("isConfigured" to Purchases.isConfigured))
    }

    @Command
    fun overridePreferredUILocale(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        val locale = call.getString("locale")
        overridePreferredLocaleCommon(locale)
        call.resolve()
    }

    @Command
    fun trackCustomPaywallImpression(invoke: Invoke) {
        val call = PluginCall(invoke)
        if (rejectIfNotConfigured(call)) return
        trackCustomPaywallImpressionCommon(mapWithoutNullValues(call.data))
        call.resolve()
    }

    //================================================================================
    // Private methods
    //================================================================================

    private fun mapWithoutNullValues(jsonObject: JSONObject): Map<String, Any> {
        return jsonObject.keys().asSequence<String>().mapNotNull { key ->
            valueWithoutNullValues(jsonObject.opt(key))?.let { key to it }
        }.toMap()
    }

    private fun mapWithoutNullValues(map: Map<String, Any?>): Map<String, Any> {
        return map.mapNotNull { (key, value) ->
            valueWithoutNullValues(value)?.let { key to it }
        }.toMap()
    }

    private fun valueWithoutNullValues(value: Any?): Any? {
        return when (value) {
            null, JSONObject.NULL -> null
            is JSONObject -> mapWithoutNullValues(value)
            is JSONArray -> (0 until value.length()).mapNotNull { index ->
                valueWithoutNullValues(value.opt(index))
            }
            is Map<*, *> -> value.mapNotNull { (key, entryValue) ->
                val filteredValue = valueWithoutNullValues(entryValue)
                if (key is String && filteredValue != null) key to filteredValue else null
            }.toMap()
            is List<*> -> value.mapNotNull { item ->
                valueWithoutNullValues(item)
            }
            else -> value
        }
    }

    private fun getOnResult(call: PluginCall, wrapperKey: String? = null): OnResult {
        return object : OnResult {
            override fun onReceived(map: Map<String, *>) {
                val mapToConvert = wrapperKey?.let { mapOf(wrapperKey to map) } ?: map
                call.resolve(convertMapToJSObject(mapToConvert))
            }

            override fun onError(errorContainer: ErrorContainer) {
                rejectWithErrorContainer(call, errorContainer)
            }
        }
    }

    private fun getOnNullableResult(call: PluginCall, wrapperKey: String? = null): OnNullableResult {
        return object : OnNullableResult {
            override fun onReceived(map: Map<String, *>?) {
                val mapToConvert = wrapperKey?.let { mapOf(wrapperKey to map) } ?: map
                if (mapToConvert != null) {
                    call.resolve(convertMapToJSObject(mapToConvert))
                } else {
                    call.resolve(null)
                }
            }

            override fun onError(errorContainer: ErrorContainer) {
                rejectWithErrorContainer(call, errorContainer)
            }
        }
    }

    @Suppress("UNCHECKED_CAST")
    private fun convertMapToJSObject(readableMap: Map<String, Any?>): JSObject {
        val jsObject = JSObject()
        for ((key, value) in readableMap) {
            when (value) {
                null -> jsObject.put(key, JSONObject.NULL)
                is Map<*, *> -> jsObject.put(key, convertMapToJSObject(value as Map<String, Any?>))
                is List<*> -> jsObject.put(key, convertListToJSArray(value))
                else -> jsObject.put(key, value)
            }
        }
        return jsObject
    }

    @Suppress("UNCHECKED_CAST")
    private fun convertListToJSArray(array: List<*>): JSArray {
        val writableArray = JSArray()
        for (item in array) {
            when (item) {
                null -> writableArray.put(JSONObject.NULL)
                is Map<*, *> -> writableArray.put(convertMapToJSObject(item as Map<String, *>))
                is List<*> -> writableArray.put(convertListToJSArray(item))
                else -> writableArray.put(item)
            }
        }
        return writableArray
    }

    private fun logNotSupportedFunctionalityInAndroid(functionName: String) {
        Log.e(
            "PurchasesTauri",
            "Functionality not supported in Android. Function: $functionName"
        )
    }

    private fun rejectIfNotConfigured(call: PluginCall): Boolean {
        val isConfigured = Purchases.isConfigured
        if (!isConfigured) {
            call.reject("Purchases must be configured before calling this function")
        }
        return !isConfigured
    }

    private fun rejectWithErrorContainer(call: PluginCall, errorContainer: ErrorContainer) {
        call.reject(
            errorContainer.message,
            errorContainer.code.toString(),
            convertMapToJSObject(errorContainer.info)
        )
    }

    private fun rejectNotSupportedInAndroid(call: PluginCall, functionName: String) {
        logNotSupportedFunctionalityInAndroid(functionName)
        call.reject("This operation is not supported in Android",
            "NOT_SUPPORTED",
            UnsupportedOperationException(),
        )
    }

    /** The page's channel for a callback (Capacitor: the call it keeps alive) */
    private fun getChannelOrReject(invoke: Invoke, call: PluginCall): Channel? = try {
        invoke.parseArgs(ChannelArgs::class.java).handler
    } catch (ex: Exception) {
        call.reject("Missing handler parameter")
        null
    }

    private fun Channel.sendMap(map: Map<String, *>) {
        send(app.tauri.plugin.JSObject(convertMapToJSObject(map).toString()))
    }

    private fun PluginCall.resolveWithMap(map: Map<String, *>) {
        resolve(convertMapToJSObject(map))
    }

    private fun PluginCall.getStringOrReject(key: String): String? {
        val value = getString(key)
        if (value == null) {
            reject("Missing $key parameter")
            return null
        }
        return value
    }

    // PluginCall.getLong only accepts Long instances, so read through JSONObject to coerce any Number.
    private fun PluginCall.getLongOrReject(key: String): Long? {
        if (data.isNull(key)) {
            reject("Missing $key parameter")
            return null
        }
        return data.getLong(key)
    }

    private fun PluginCall.getObjectOrReject(key: String): JSObject? {
        val value = getObject(key)
        if (value == null) {
            reject("Missing $key parameter")
            return null
        }
        return value
    }

    private fun JSObject.getObjectOrReject(call: PluginCall, key: String): JSONObject? {
        val value = optJSONObject(key)
        if (value == null) {
            call.reject("Missing $key parameter in $this")
            return null
        }
        return value
    }

    private fun PluginCall.getArrayOrReject(key: String): JSArray? {
        val value = getArray(key)
        if (value == null) {
            reject("Missing $key parameter")
            return null
        }
        return value
    }

    private fun PluginCall.getBooleanOrReject(key: String): Boolean? {
        val value = getBoolean(key)
        if (value == null) {
            reject("Missing $key parameter")
            return null
        }
        return value
    }

    private fun JSObject.getStringOrReject(call: PluginCall, key: String): String? {
        val value = getString(key)
        if (value == null) {
            call.reject("Missing $key parameter in $this")
            return null
        }
        return value
    }

    private data class PurchaseOptionalInfoParams(
        val oldProductIdentifier: String?,
        val replacementMode: String?,
        val isPersonalizedPrice: Boolean?,
    ) {
        companion object {
            fun fromCall(call: PluginCall): PurchaseOptionalInfoParams {
                val googleProductChangeInfo = call.getObject("googleProductChangeInfo")
                val storeProductChangeInfo = call.getObject("storeProductChangeInfo")
                val productChangeInfo = storeProductChangeInfo ?: googleProductChangeInfo
                val googleIsPersonalizedPrice = call.getBoolean("googleIsPersonalizedPrice")
                return PurchaseOptionalInfoParams(
                    oldProductIdentifier = productChangeInfo?.getString("oldProductIdentifier"),
                    replacementMode = if (storeProductChangeInfo != null) {
                        storeProductChangeInfo.getString("replacementMode")
                    } else {
                        googleProductChangeInfo?.getInteger("prorationMode")?.toStoreReplacementMode()
                    },
                    isPersonalizedPrice = googleIsPersonalizedPrice,
                )
            }
        }
    }
}

private fun Int.toStoreReplacementMode(): String? =
    when (this) {
        1 -> "WITH_TIME_PRORATION"
        2 -> "CHARGE_PRORATED_PRICE"
        3 -> "WITHOUT_PRORATION"
        5 -> "CHARGE_FULL_PRICE"
        6 -> "DEFERRED"
        else -> null
    }

private fun JSONObject.convertToAnyMap(): Map<String, Any?> =
    this.keys().asSequence<String>().associate { key ->
        when (val value = this[key]) {
            is JSONObject -> {
                key to value.convertToAnyMap()
            }
            else -> {
                if (this.isNull(key)) {
                    key to null
                } else {
                    key to value
                }
            }
        }
    }

@InvokeArg
internal class ChannelArgs {
    lateinit var handler: Channel
}
