// purchases-capacitor: ios/Sources/RevenuecatPurchasesCapacitor/PropertySetterPluginExtensions.swift
import Foundation
import PurchasesHybridCommon
import Tauri

public extension PurchasesPlugin {

    @objc func setAttributes(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let attributes = call.jsObjectRepresentation
        if attributes.isEmpty {
            call.resolve()
            return
        }
        CommonFunctionality.setAttributes(attributes)
        call.resolve()
    }

    @objc func setEmail(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let email = call.getString("email")
        CommonFunctionality.setEmail(email)
        call.resolve()
    }

    @objc func setPhoneNumber(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let phoneNumber = call.getString("phoneNumber")
        CommonFunctionality.setPhoneNumber(phoneNumber)
        call.resolve()
    }

    @objc func setDisplayName(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let displayName = call.getString("displayName")
        CommonFunctionality.setDisplayName(displayName)
        call.resolve()
    }

    @objc func setPushToken(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let pushToken = call.getString("pushToken")
        CommonFunctionality.setPushToken(pushToken)
        call.resolve()
    }

    @objc func setAdjustID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let adjustID = call.getString("adjustID")
        CommonFunctionality.setAdjustID(adjustID)
        call.resolve()
    }

    @objc func setAppsflyerID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let appsflyerID = call.getString("appsflyerID")
        CommonFunctionality.setAppsflyerID(appsflyerID)
        call.resolve()
    }

    @objc func setFBAnonymousID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let fbAnonymousID = call.getString("fbAnonymousID")
        CommonFunctionality.setFBAnonymousID(fbAnonymousID)
        call.resolve()
    }

    @objc func setMparticleID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let mparticleID = call.getString("mparticleID")
        CommonFunctionality.setMparticleID(mparticleID)
        call.resolve()
    }

    @objc func setCleverTapID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let cleverTapID = call.getString("cleverTapID")
        CommonFunctionality.setCleverTapID(cleverTapID)
        call.resolve()
    }

    @objc func setMixpanelDistinctID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let mixpanelDistinctID = call.getString("mixpanelDistinctID")
        CommonFunctionality.setMixpanelDistinctID(mixpanelDistinctID)
        call.resolve()
    }

    @objc func setFirebaseAppInstanceID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let firebaseAppInstanceID = call.getString("firebaseAppInstanceID")
        CommonFunctionality.setFirebaseAppInstanceID(firebaseAppInstanceID)
        call.resolve()
    }

    @objc func setOnesignalID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let onesignalID = call.getString("onesignalID")
        CommonFunctionality.setOnesignalID(onesignalID)
        call.resolve()
    }

    @objc func setOnesignalUserID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let onesignalUserID = call.getString("onesignalUserID")
        CommonFunctionality.setOnesignalUserID(onesignalUserID)
        call.resolve()
    }

    @objc func setSingularDeviceID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let singularDeviceID = call.getString("singularDeviceID")
        CommonFunctionality.setSingularDeviceID(singularDeviceID)
        call.resolve()
    }

    @objc func setAirshipChannelID(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let airshipChannelID = call.getString("airshipChannelID")
        CommonFunctionality.setAirshipChannelID(airshipChannelID)
        call.resolve()
    }

    @objc func setMediaSource(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let mediaSource = call.getString("mediaSource")
        CommonFunctionality.setMediaSource(mediaSource)
        call.resolve()
    }

    @objc func setCampaign(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let campaign = call.getString("campaign")
        CommonFunctionality.setCampaign(campaign)
        call.resolve()
    }

    @objc func setAdGroup(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let adGroup = call.getString("adGroup")
        CommonFunctionality.setAdGroup(adGroup)
        call.resolve()
    }

    @objc func setAd(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let adProperty = call.getString("ad")
        CommonFunctionality.setAd(adProperty)
        call.resolve()
    }

    @objc func setKeyword(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let keyword = call.getString("keyword")
        CommonFunctionality.setKeyword(keyword)
        call.resolve()
    }

    @objc func setCreative(_ invoke: Invoke) {
        let call = PluginCall(invoke)
        guard self.rejectIfPurchasesNotConfigured(call) else { return }
        let creative = call.getString("creative")
        CommonFunctionality.setCreative(creative)
        call.resolve()
    }
}
