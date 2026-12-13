// purchases-capacitor: android/src/test/java/com/revenuecat/purchases/capacitor/CustomerInfoListenerTests.kt
// Capacitor keeps each listener's call alive; here each listener is the page's channel.

package com.org408.purchases.tauri

import android.app.Activity
import app.tauri.plugin.Channel
import app.tauri.plugin.Invoke
import com.revenuecat.purchases.CustomerInfo
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.hybridcommon.configure
import com.revenuecat.purchases.hybridcommon.mappers.mapAsync
import com.revenuecat.purchases.interfaces.UpdatedCustomerInfoListener
import io.mockk.Runs
import io.mockk.every
import io.mockk.just
import io.mockk.mockk
import io.mockk.mockkObject
import io.mockk.mockkStatic
import io.mockk.slot
import io.mockk.unmockkAll
import io.mockk.verify
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test

class CustomerInfoListenerTests {
    private val activity = mockk<Activity>(relaxed = true)
    private val plugin = PurchasesPlugin(activity)
    private val nativeListener = slot<UpdatedCustomerInfoListener>()

    @Before
    fun setUp() {
        val purchases = mockk<Purchases>()
        every { activity.applicationContext } returns activity
        every { purchases.updatedCustomerInfoListener = capture(nativeListener) } just Runs

        mockkObject(Purchases.Companion)
        every { Purchases.sharedInstance } returns purchases
        every { Purchases.isConfigured } returns true
        mockkStatic(::configure)
        every {
            configure(
                any(), any(), any(), any(), any(), any(), any(), any(),
                any(), any(), any(), any(), any(), any(), any(), any(),
            )
        } just Runs
        mockkStatic(CustomerInfo::mapAsync)

        plugin.configure(invoke("""{"apiKey":"test-api-key"}"""))
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    @Test
    fun `listener added after an update receives that customer info`() {
        nativeListener.captured.onReceived(customerInfo("first"))

        val channel = addListener(1)

        verify(exactly = 1) { channel.send(match { it.getString("originalAppUserId") == "first" }) }
    }

    @Test
    fun `listener added after multiple updates receives only the latest customer info`() {
        nativeListener.captured.onReceived(customerInfo("first"))
        nativeListener.captured.onReceived(customerInfo("latest"))

        val channel = addListener(1)

        verify(exactly = 1) { channel.send(any()) }
        verify { channel.send(match { it.getString("originalAppUserId") == "latest" }) }
    }

    @Test
    fun `each new listener receives the latest customer info`() {
        nativeListener.captured.onReceived(customerInfo("latest"))

        val first = addListener(1)
        val second = addListener(2)

        verify(exactly = 1) { first.send(match { it.getString("originalAppUserId") == "latest" }) }
        verify(exactly = 1) { second.send(match { it.getString("originalAppUserId") == "latest" }) }
    }

    @Test
    fun `listener added before any customer info waits for the next update`() {
        val channel = addListener(1)
        verify(exactly = 0) { channel.send(any()) }

        nativeListener.captured.onReceived(customerInfo("first"))

        verify(exactly = 1) { channel.send(match { it.getString("originalAppUserId") == "first" }) }
    }

    @Test
    fun `a removed listener hears nothing more, and the id it was given is the channel's`() {
        val resolved = slot<app.tauri.plugin.JSObject>()
        val add = invoke("{}")
        val channel = channel(5)
        every { add.parseArgs(ChannelArgs::class.java) } returns ChannelArgs().apply { handler = channel }
        every { add.resolve(capture(resolved)) } just Runs
        plugin.addCustomerInfoUpdateListener(add)
        assertEquals("5", resolved.captured.getString("callbackId"))

        val removed = slot<app.tauri.plugin.JSObject>()
        val remove = invoke("""{"listenerToRemove":"5"}""")
        every { remove.resolve(capture(removed)) } just Runs
        plugin.removeCustomerInfoUpdateListener(remove)
        assertEquals(true, removed.captured.getBoolean("wasRemoved"))

        nativeListener.captured.onReceived(customerInfo("after"))
        verify(exactly = 0) { channel.send(any()) }
    }

    @Test
    fun `a rejection travels as the marked result`() {
        every { Purchases.isConfigured } returns false
        val resolved = slot<app.tauri.plugin.JSObject>()
        val call = invoke("{}")
        every { call.resolve(capture(resolved)) } just Runs
        plugin.getOfferings(call)
        val rejection = JSONObject(resolved.captured.toString()).getJSONObject(REJECTION_KEY)
        assertEquals("Purchases must be configured before calling this function", rejection.getString("message"))
        assertEquals(false, rejection.has("code"))
    }

    private fun invoke(args: String): Invoke {
        val invoke = mockk<Invoke>(relaxed = true)
        every { invoke.getRawArgs() } returns args
        return invoke
    }

    private fun channel(id: Long): Channel {
        val channel = mockk<Channel>(relaxed = true)
        every { channel.id } returns id
        return channel
    }

    private fun addListener(id: Long): Channel {
        val channel = channel(id)
        val call = invoke("{}")
        every { call.parseArgs(ChannelArgs::class.java) } returns ChannelArgs().apply { handler = channel }
        plugin.addCustomerInfoUpdateListener(call)
        return channel
    }

    private fun customerInfo(appUserId: String): CustomerInfo {
        val info = mockk<CustomerInfo>()
        every { info.mapAsync(any()) } answers {
            secondArg<(Map<String, Any?>) -> Unit>().invoke(mapOf("originalAppUserId" to appUserId))
        }
        return info
    }
}
