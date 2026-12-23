// purchases-capacitor-ui: android/src/main/java/com/revenuecat/purchases/capacitor/ui/RevenueCatUIPlugin.kt
//
// The same plugin on Tauri: Capacitor's call is Tauri's Invoke wrapped in PluginCall (PluginCall.kt), Capacitor's
// notifyListeners is Tauri's trigger, and the Customer Center starts through Tauri's startActivityForResult.
// Everything else is purchases-capacitor-ui's.
package com.org408.purchases.tauri.ui

import android.app.Activity
import androidx.activity.result.ActivityResult
import androidx.appcompat.app.AppCompatActivity
import androidx.fragment.app.FragmentActivity
import app.tauri.annotation.ActivityCallback
import app.tauri.annotation.Command
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.Plugin
import com.revenuecat.purchases.PresentedOfferingContext
import com.revenuecat.purchases.hybridcommon.ui.CheckpointListener
import com.revenuecat.purchases.hybridcommon.ui.cancelErrorDialogs
import com.revenuecat.purchases.hybridcommon.ui.completePaywallPresentation as completeNativePaywallPresentation
import com.revenuecat.purchases.hybridcommon.ui.detachCheckpoint
import com.revenuecat.purchases.hybridcommon.ui.invalidateCheckpointPresentations
import com.revenuecat.purchases.hybridcommon.ui.presentCheckpoint
import com.revenuecat.purchases.hybridcommon.ui.resolveErrorDialog as resolveNativeErrorDialog
import com.revenuecat.purchases.hybridcommon.ui.PaywallListenerWrapper
import com.revenuecat.purchases.hybridcommon.ui.PaywallResultListener
import com.revenuecat.purchases.hybridcommon.ui.PaywallSource
import com.revenuecat.purchases.hybridcommon.ui.PresentPaywallOptions
import com.revenuecat.purchases.hybridcommon.ui.HybridPurchaseLogicBridge
import com.revenuecat.purchases.hybridcommon.ui.presentPaywallFromFragment
import com.revenuecat.purchases.ui.revenuecatui.customercenter.ShowCustomerCenter
import org.json.JSONObject

private const val PAYWALL_PRESENTATION_EVENT = "checkpointPaywallPresentation"
private const val ERROR_DIALOG_REQUESTED_EVENT = "checkpointErrorDialogRequested"

@TauriPlugin
class RevenueCatUIPlugin(private val activity: Activity) : Plugin(activity), PaywallResultListener {

    @Volatile private var destroyed = false

    private var savedCall: PluginCall? = null

    /** The Customer Center flow's result (Capacitor: the ActivityResultLauncher registered in load) */
    @ActivityCallback
    private fun customerCenterResult(invoke: Invoke, result: ActivityResult) {
        // Regardless of the result we just resolve the call
        savedCall?.resolve()
        savedCall = null
    }

    @Command
    fun checkpoint(invoke: Invoke) {
        val call = PluginCall(invoke)
        val identifier = call.getString("identifier")
        val callId = call.getString("callId")
        if (identifier == null || callId == null) {
            call.reject("Missing checkpoint identifier or callId", "BAD_ARGS")
            return
        }
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject("No activity available for checkpoint presentation", "MISSING_ACTIVITY")
            return
        }
        currentActivity.runOnUiThread {
            if (destroyed) {
                call.reject("Plugin was destroyed", "CHECKPOINT_ERROR")
                return@runOnUiThread
            }
            val variables = call.getObject("customVariables")?.let { values ->
                values.keys().asSequence().associateWith { values.opt(it) }
            }
            var setupFailed = false
            presentCheckpoint(
                identifier = identifier,
                callId = callId,
                customVariables = variables,
                presentationMode = call.getString("presentationMode"),
                useCustomPaywallPresenter = call.getBoolean("useCustomPresenter") ?: false,
                hasErrorDialogFactory = call.getBoolean("hasErrorDialogFactory") ?: false,
                listener = object : CheckpointListener {
                    override fun onCheckpointPassed(result: Map<String, Any?>) {
                        if (!destroyed) {
                            notifyListeners("checkpointPassed", JSObject().apply {
                                put("callId", callId)
                                put("result", JSONObject(result))
                            })
                        }
                    }

                    override fun onCheckpointError(code: String, message: String) {
                        setupFailed = true
                        call.reject(message, code)
                    }

                    // Capacitor answers these itself when the page has no listener left (hasListeners). Tauri's
                    // hasListener is the same check on the plugin's listeners.
                    override fun onPaywallPresentationRequested(requestId: String, params: Map<String, Any?>) {
                        if (destroyed || !hasListener(PAYWALL_PRESENTATION_EVENT)) {
                            completeNativePaywallPresentation(requestId, "NAVIGATED_BACK")
                            return
                        }
                        notifyListeners(PAYWALL_PRESENTATION_EVENT, JSObject().apply {
                            put("callId", callId)
                            put("requestId", requestId)
                            put("params", JSONObject(params))
                        })
                    }

                    override fun onErrorDialogRequested(requestId: String, error: Map<String, Any?>) {
                        if (destroyed || !hasListener(ERROR_DIALOG_REQUESTED_EVENT)) {
                            resolveNativeErrorDialog(requestId, mapOf("type" to "useDefault"))
                            return
                        }
                        notifyListeners(ERROR_DIALOG_REQUESTED_EVENT, JSObject().apply {
                            put("callId", callId)
                            put("requestId", requestId)
                            put("error", JSONObject(error))
                        })
                    }
                }
            )
            // PHC reports startup failures synchronously. Passing the checkpoint is a separate event.
            if (!setupFailed) call.resolve()
        }
    }

    @Command
    fun completePaywallPresentation(invoke: Invoke) {
        val call = PluginCall(invoke)
        val requestId = call.getString("requestId") ?: return call.reject("Missing requestId", "BAD_ARGS")
        val result = call.getString("result") ?: "NAVIGATED_BACK"
        activity.runOnUiThread {
            completeNativePaywallPresentation(requestId, result)
            call.resolve()
        }
    }

    @Command
    fun resolveErrorDialog(invoke: Invoke) {
        val call = PluginCall(invoke)
        val requestId = call.getString("requestId") ?: return call.reject("Missing requestId", "BAD_ARGS")
        val message = call.getString("message")
        val buttonTitle = call.getString("buttonTitle")
        val outcome = mapOf(
            "type" to (call.getString("type") ?: "useDefault"),
            "dialog" to if (message != null && buttonTitle != null) {
                mapOf("message" to message, "buttonTitle" to buttonTitle)
            } else {
                null
            },
        )
        activity.runOnUiThread {
            resolveNativeErrorDialog(requestId, outcome)
            call.resolve()
        }
    }

    @Command
    fun detachPaywallPresenter(invoke: Invoke) {
        val call = PluginCall(invoke)
        val callId = call.getString("callId") ?: return call.reject("Missing callId", "BAD_ARGS")
        val activeRequestId = call.getString("activeRequestId")
        activity.runOnUiThread {
            detachCheckpoint(callId, activeRequestId)
            call.resolve()
        }
    }

    @Command
    fun detachErrorDialogFactory(invoke: Invoke) {
        val call = PluginCall(invoke)
        val callId = call.getString("callId") ?: return call.reject("Missing callId", "BAD_ARGS")
        activity.runOnUiThread {
            cancelErrorDialogs(callId)
            call.resolve()
        }
    }

    override fun onDestroy(activity: AppCompatActivity) {
        destroyed = true
        // Nothing will answer pending presentation requests once the plugin is gone.
        invalidateCheckpointPresentations()
        super.onDestroy(activity)
    }

    @Command
    fun presentPaywall(invoke: Invoke) {
        val call = PluginCall(invoke)
        val offering = call.getObject("offering")
        val offeringIdentifier = offering?.getString("identifier")
        val presentedOfferingContext = offering?.optJSONArray("availablePackages")
            ?.optJSONObject(0)
            ?.optJSONObject("presentedOfferingContext")
        val displayCloseButton = call.getBoolean("displayCloseButton") ?: false

        presentPaywallInternal(
            call = call,
            offeringIdentifier = offeringIdentifier,
            presentedOfferingContext = presentedOfferingContext,
            displayCloseButton = displayCloseButton,
            requiredEntitlementIdentifier = null
        )
    }

    @Command
    fun presentPaywallIfNeeded(invoke: Invoke) {
        val call = PluginCall(invoke)
        val requiredEntitlementIdentifier = call.getString("requiredEntitlementIdentifier")
        if (requiredEntitlementIdentifier.isNullOrEmpty()) {
            call.reject(
                "PAYWALL_ERROR",
                "Required entitlement identifier is required"
            )
            return
        }

        val offering = call.getObject("offering")
        val offeringIdentifier = offering?.getString("identifier")
        val presentedOfferingContext = offering?.optJSONArray("availablePackages")
            ?.optJSONObject(0)
            ?.optJSONObject("presentedOfferingContext")
        val displayCloseButton = call.getBoolean("displayCloseButton") ?: false

        presentPaywallInternal(
            call = call,
            offeringIdentifier = offeringIdentifier,
            presentedOfferingContext = presentedOfferingContext,
            displayCloseButton = displayCloseButton,
            requiredEntitlementIdentifier = requiredEntitlementIdentifier
        )
    }

    @Command
    fun resumePurchaseInitiated(invoke: Invoke) {
        val call = PluginCall(invoke)
        call.withRequiredRequestId { requestId ->
            val shouldProceed = call.getBoolean("shouldProceed") ?: true
            PaywallListenerWrapper.resumePurchasePackageInitiated(requestId, shouldProceed)
        }
    }

    @Command
    fun resumePurchaseLogicPurchase(invoke: Invoke) {
        val call = PluginCall(invoke)
        resolvePurchaseLogicResult(call)
    }

    @Command
    fun resumePurchaseLogicRestore(invoke: Invoke) {
        val call = PluginCall(invoke)
        resolvePurchaseLogicResult(call)
    }

    private fun resolvePurchaseLogicResult(call: PluginCall) {
        val requestId = call.getString("requestId")
        if (requestId == null) {
            call.reject("PAYWALL_ERROR", "Missing requestId")
            return
        }
        val resultString = call.getString("result")
        if (resultString == null) {
            call.reject("PAYWALL_ERROR", "Missing result")
            return
        }
        val errorMessage = call.getObject("error")?.optString("message")
        HybridPurchaseLogicBridge.resolveResult(requestId, resultString, errorMessage)
        call.resolve()
    }

    private fun PluginCall.withRequiredRequestId(block: (String) -> Unit) {
        val requestId = getString("requestId")
        if (requestId == null) {
            reject("PAYWALL_ERROR", "Missing requestId")
            return
        }
        block(requestId)
        resolve()
    }

    /**
     * Shared implementation for presenting a paywall
     */
    private fun presentPaywallInternal(
        call: PluginCall,
        offeringIdentifier: String?,
        presentedOfferingContext: JSONObject?,
        displayCloseButton: Boolean,
        requiredEntitlementIdentifier: String?
    ) {
        // Check if there's already a presentation in progress
        if (savedCall != null) {
            call.reject(
                "PAYWALL_ERROR",
                "A paywall presentation is already in progress"
            )
            return
        }

        savedCall = call

        val currentActivity = activity
        if (currentActivity !is FragmentActivity) {
            call.reject(
                "PAYWALL_ERROR",
                "Paywalls require your activity to subclass FragmentActivity"
            )
            return
        }

        val hasPaywallListener = call.getBoolean("hasPaywallListener") ?: false
        val hasPurchaseLogic = call.getBoolean("hasPurchaseLogic") ?: false

        val presentedOfferingContext = presentedOfferingContext?.let { jsContext ->
            val offeringId = jsContext.optString("offeringIdentifier").takeUnless { it.isNullOrEmpty() }
            if (offeringId == null) { return@let null }
            val placementIdentifier = jsContext.optString("placementIdentifier").takeUnless { it.isNullOrEmpty() }
            val targetingContext = jsContext.optJSONObject("targetingContext")?.let { targetingContext ->
                val revision = targetingContext.optInt("revision", -1).takeUnless { it == -1 }
                val ruleId = targetingContext.optString("ruleId").takeUnless { it.isNullOrEmpty() }
                if (revision == null || ruleId == null) { return@let null }
                PresentedOfferingContext.TargetingContext(
                    revision = revision,
                    ruleId = ruleId,
                )
            }
            PresentedOfferingContext(
                offeringIdentifier = offeringId,
                placementIdentifier = placementIdentifier,
                targetingContext = targetingContext,
            )
        }

        val paywallSource = if (offeringIdentifier != null && presentedOfferingContext != null) {
            PaywallSource.OfferingIdentifierWithPresentedOfferingContext(
                offeringIdentifier = offeringIdentifier,
                presentedOfferingContext = presentedOfferingContext,
            )
        } else {
            PaywallSource.DefaultOffering
        }

        val listener = if (hasPaywallListener) createPaywallListenerWrapper() else null
        val purchaseLogic = if (hasPurchaseLogic) createPurchaseLogicBridge() else null

        val customVariables = call.getObject("customVariables")?.let { jsObj ->
            jsObj.keys().asSequence().associateWith { key -> jsObj.get(key) }
        }

        val options = PresentPaywallOptions(
            paywallSource = paywallSource,
            requiredEntitlementIdentifier = requiredEntitlementIdentifier,
            shouldDisplayDismissButton = displayCloseButton,
            paywallResultListener = this,
            paywallListener = listener,
            purchaseLogic = purchaseLogic,
            customVariables = customVariables,
        )

        presentPaywallFromFragment(currentActivity, options)
        notifyListeners("paywallDisplayed", JSObject())
    }

    private fun createPaywallListenerWrapper(): PaywallListenerWrapper {
        return object : PaywallListenerWrapper() {
            override fun onPurchaseStarted(rcPackage: Map<String, Any?>) {
                notifyListeners("onPurchaseStarted", JSObject().apply {
                    put("packageBeingPurchased", JSONObject(rcPackage))
                })
            }

            override fun onPurchaseCompleted(
                customerInfo: Map<String, Any?>,
                storeTransaction: Map<String, Any?>,
            ) {
                notifyListeners("onPurchaseCompleted", JSObject().apply {
                    put("customerInfo", JSONObject(customerInfo))
                    put("storeTransaction", JSONObject(storeTransaction))
                })
            }

            override fun onPurchaseError(error: Map<String, Any?>) {
                notifyListeners("onPurchaseError", JSObject().apply {
                    put("error", JSONObject(error))
                })
            }

            override fun onPurchaseCancelled() {
                notifyListeners("onPurchaseCancelled", JSObject())
            }

            override fun onRestoreStarted() {
                notifyListeners("onRestoreStarted", JSObject())
            }

            override fun onRestoreCompleted(customerInfo: Map<String, Any?>) {
                notifyListeners("onRestoreCompleted", JSObject().apply {
                    put("customerInfo", JSONObject(customerInfo))
                })
            }

            override fun onRestoreError(error: Map<String, Any?>) {
                notifyListeners("onRestoreError", JSObject().apply {
                    put("error", JSONObject(error))
                })
            }

            override fun onWebCheckoutOpened() {
                notifyListeners("onWebCheckoutOpened", JSObject())
            }

            override fun onUrlOpened(url: String) {
                notifyListeners("onUrlOpened", JSObject().apply {
                    put("url", url)
                })
            }

            override fun onInteraction(event: Map<String, Any>) {
                notifyListeners("onInteraction", JSObject.fromJSONObject(JSONObject(event)))
            }

            override fun onPurchasePackageInitiated(rcPackage: Map<String, Any?>, requestId: String) {
                notifyListeners("onPurchaseInitiated", JSObject().apply {
                    put("package", JSONObject(rcPackage))
                    put("requestId", requestId)
                })
            }
        }
    }

    private fun createPurchaseLogicBridge(): HybridPurchaseLogicBridge {
        return HybridPurchaseLogicBridge(
            onPerformPurchase = { eventData ->
                notifyListeners("onPerformPurchaseRequest", JSObject(JSONObject(eventData).toString()))
            },
            onPerformRestore = { eventData ->
                notifyListeners("onPerformRestoreRequest", JSObject(JSONObject(eventData).toString()))
            },
        )
    }

    @Command
    fun presentCustomerCenter(invoke: Invoke) {
        val call = PluginCall(invoke)
        val currentActivity = activity
        if (currentActivity == null) {
            call.reject(
                "CUSTOMER_CENTER_ERROR",
                "Could not present Customer Center. There's no activity"
            )
            return
        }

        // Check if there's already a presentation in progress
        if (savedCall != null) {
            call.reject(
                "CUSTOMER_CENTER_ERROR",
                "A customer center presentation is already in progress"
            )
            return
        }

        savedCall = call

        val intent = ShowCustomerCenter().createIntent(currentActivity, Unit)
        startActivityForResult(invoke, intent, "customerCenterResult")
    }

    // region PaywallResultListener
    override fun onPaywallResult(paywallResult: String) {
        val jsObject = JSObject().apply {
            put("result", paywallResult)
        }

        savedCall?.resolve(jsObject)
        notifyListeners("paywallDismissed", JSObject())
        savedCall = null
    }
    // endregion
}

/** Capacitor's notifyListeners, on Tauri's trigger */
private fun RevenueCatUIPlugin.notifyListeners(eventName: String, data: JSONObject) {
    trigger(eventName, app.tauri.plugin.JSObject(data.toString()))
}
