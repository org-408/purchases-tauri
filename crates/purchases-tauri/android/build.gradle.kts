import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.org408.purchases.tauri"
    compileSdk = 36

    defaultConfig {
        minSdk = 24
        consumerProguardFiles("consumer-rules.pro")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_17
    }
}

dependencies {
    implementation(project(":tauri-android"))
    implementation("androidx.appcompat:appcompat:1.7.1")
    // RevenueCat's common layer, as purchases-capacitor uses it. It names the RevenueCat Android SDK itself.
    // Always the latest release (follow-upstream.yml); purchases-tauri-ui uses the same version.
    implementation("com.revenuecat.purchases:purchases-hybrid-common:22.4.0")
    // purchases-hybrid-common 22 no longer carries the Amazon store; purchases-capacitor names it explicitly
    implementation("com.revenuecat.purchases:purchases-hybrid-common-store-amazon:22.4.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("io.mockk:mockk:1.13.16")
    testImplementation("org.json:json:20240303")
}
