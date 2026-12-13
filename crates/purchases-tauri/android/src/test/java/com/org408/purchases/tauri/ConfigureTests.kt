// purchases-capacitor: android/src/test/java/com/revenuecat/purchases/capacitor/ConfigureTests.kt
// The options of configure reach purchases-hybrid-common.

package com.org408.purchases.tauri

import android.app.Activity
import app.tauri.plugin.Invoke
import com.revenuecat.purchases.DangerousSettings
import com.revenuecat.purchases.Purchases
import com.revenuecat.purchases.hybridcommon.configure
import io.mockk.Runs
import io.mockk.every
import io.mockk.just
import io.mockk.mockk
import io.mockk.mockkObject
import io.mockk.mockkStatic
import io.mockk.unmockkAll
import io.mockk.verify
import org.junit.After
import org.junit.Before
import org.junit.Test

class ConfigureTests {
    private val activity = mockk<Activity>(relaxed = true)
    private val plugin = PurchasesPlugin(activity)

    @Before
    fun setUp() {
        every { activity.applicationContext } returns activity
        mockkObject(Purchases.Companion)
        every { Purchases.sharedInstance } returns mockk(relaxed = true)
        mockkStatic(::configure)
        every {
            configure(
                any(), any(), any(), any(), any(), any(), any(), any(),
                any(), any(), any(), any(), any(), any(), any(), any(),
            )
        } just Runs
    }

    @After
    fun tearDown() {
        unmockkAll()
    }

    @Test
    fun `forwards deviceIdentifierCollectionMode`() {
        configureWith("""{"apiKey":"test-api-key","deviceIdentifierCollectionMode":"MANUAL_ONLY"}""")

        verify {
            configure(
                activity, "test-api-key", any(), any(), any(), any(), any(), any(),
                any(), any(), any(), any(), any(), any(), any(), "MANUAL_ONLY",
            )
        }
    }

    @Test
    fun `passes null device identifier options when unset`() {
        configureWith("""{"apiKey":"test-api-key"}""")

        verify {
            configure(
                activity, "test-api-key", any(), any(), any(), any(), any(), any(),
                any(), any(), any(), null, any(), any(), any(), null,
            )
        }
    }

    @Test
    fun `forwards dangerousSettings`() {
        configureWith("""{"apiKey":"test-api-key","dangerousSettings":{"forceAllowTestStoreInReleaseBuilds":true}}""")

        verify {
            configure(
                activity, "test-api-key", any(), any(), any(), any(),
                match<DangerousSettings> { it.toString().contains("allowTestStoreInReleaseBuild=true") },
                any(), any(), any(), any(), any(), any(), any(), any(), any(),
            )
        }
    }

    private fun configureWith(args: String) {
        val invoke = mockk<Invoke>(relaxed = true)
        every { invoke.getRawArgs() } returns args
        plugin.configure(invoke)
    }
}
