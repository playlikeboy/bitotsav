plugins {
    id("com.android.application")
}

val site = "bitotsav.campusloop.space"
// The release key lives outside the repo. See docs/RUNBOOK.md.
val keystore: String? = System.getenv("ANDROID_KEYSTORE")

android {
    namespace = "space.campusloop.bitotsav"
    compileSdk = 36

    defaultConfig {
        applicationId = "space.campusloop.bitotsav"
        minSdk = 24
        targetSdk = 36
        versionCode = (System.getenv("VERSION_CODE") ?: "1").toInt()
        versionName = "1.0.$versionCode"
        manifestPlaceholders["hostName"] = site
        resValue("string", "host_name", site)
        resValue("string", "launch_url", "https://$site/")
        // Tells Android this app and the site belong together, so no browser bar is shown.
        resValue(
            "string",
            "asset_statements",
            """[{ \"relation\": [\"delegate_permission/common.handle_all_urls\"], \"target\": { \"namespace\": \"web\", \"site\": \"https://$site\" } }]""",
        )
    }

    buildFeatures {
        resValues = true
    }

    signingConfigs {
        if (keystore != null) {
            create("release") {
                storeFile = file(keystore)
                storePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("ANDROID_KEY_ALIAS")
                keyPassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    lint {
        abortOnError = true
        // The app is one web page in a Chrome tab, so it has no screens of its own to translate or lay out.
        disable += setOf("MissingTranslation", "GradleDependency")
    }
}

dependencies {
    implementation("com.google.androidbrowserhelper:androidbrowserhelper:2.8.0")
}
