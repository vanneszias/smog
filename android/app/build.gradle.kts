plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.kotlin.serialization)
  alias(libs.plugins.spotless)
}

android {
  namespace = "be.zias.smog"
  compileSdk = 37

  defaultConfig {
    applicationId = "be.zias.smog"
    minSdk = 26
    targetSdk = 37
    versionCode = 100
    versionName = "3.0.0"
    testInstrumentationRunner = "android.test.InstrumentationTestRunner"

    val api = providers.gradleProperty("smogApi").get().trimEnd('/')
    buildConfigField("String", "API_URL", "\"$api/\"")
    val site = providers.gradleProperty("smogSite").get().trimEnd('/')
    buildConfigField("String", "SITE_URL", "\"$site\"")
  }

  buildFeatures {
    buildConfig = true
    compose = true
  }

  // Part of Android itself. Enough for the few tests that need a real phone.
  useLibrary("android.test.runner")
  useLibrary("android.test.base")

  // Unit tests run without Android. This makes Log do nothing there.
  testOptions.unitTests.isReturnDefaultValues = true
}

dependencies {
  implementation(platform(libs.compose.bom))
  implementation(libs.activity.compose)
  implementation(libs.compose.adaptive.navigation3)
  implementation(libs.compose.material3)
  implementation(libs.compose.navigation.suite)
  implementation(libs.lifecycle.runtime.compose)
  implementation(libs.lifecycle.viewmodel.compose)
  implementation(libs.media3.exoplayer)
  implementation(libs.media3.ui.compose)
  implementation(libs.navigation3.runtime)
  implementation(libs.navigation3.ui)
  implementation(libs.okhttp)
  implementation(libs.retrofit)
  implementation(libs.retrofit.serialization)
  implementation(libs.serialization.json)

  testImplementation(libs.coroutines.test)
  testImplementation(libs.junit)
}

// The tests read the real answers of the server, so they run again when those change.
tasks.withType<Test>().configureEach {
  inputs
    .dir(rootDir.resolve("../api/samples"))
    .withPropertyName("apiSamples")
    .withPathSensitivity(PathSensitivity.RELATIVE)
}

spotless {
  kotlin {
    target("src/*/java/**/*.kt")
    ktfmt(libs.versions.ktfmt.get()).googleStyle()
  }
  kotlinGradle {
    target("*.gradle.kts", "../*.gradle.kts")
    ktfmt(libs.versions.ktfmt.get()).googleStyle()
  }
}
