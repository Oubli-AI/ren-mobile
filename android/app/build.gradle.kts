import java.net.URI
import java.security.MessageDigest
import java.util.Base64
import java.util.Properties
import java.util.zip.ZipInputStream

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

// The workspace VM's host, where Caddy serves Oubli's backend, the hub and the agents (deploy/vm's REN_HOST):
// `workspaceHost` in ren.local.properties, or REN_WORKSPACE_HOST, or else the server that runs it (the IONOS VPS).
val workspaceHost: String = Properties().apply {
    rootProject.file("ren.local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}.getProperty("workspaceHost") ?: System.getenv("REN_WORKSPACE_HOST")?.takeIf { it.isNotBlank() } ?: "216-225-199-26.sslip.io"

android {
    namespace = "com.hiron.ren"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.hiron.ren"
        minSdk = 29
        targetSdk = 36
        // Phones only: the ElevenLabs SDK's WebRTC library is ~12 MB per ABI, and the x86/armv7 copies were 34 MB.
        ndk { abiFilters += "arm64-v8a" }
        versionCode = 89
        versionName = "0.5.76"
        // Ready-to-use defaults from ren.local.properties (never committed), or else from the build machine's
        // environment (REN_ANSWERING_NUMBER and the rest, a cloud environment's secrets); they stay editable in Settings.
        val local = Properties().apply {
            rootProject.file("ren.local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
        }
        fun baked(key: String, variable: String): String {
            val value = local.getProperty(key) ?: System.getenv(variable).orEmpty()
            return "\"" + value.replace("\\", "\\\\").replace("\"", "\\\"") + "\""
        }
        buildConfigField("String", "DEFAULT_ANSWERING_NUMBER", baked("answeringNumber", "REN_ANSWERING_NUMBER"))
        buildConfigField("String", "DEFAULT_BRAVE_SEARCH_KEY", baked("braveSearchKey", "REN_BRAVE_SEARCH_KEY"))
        buildConfigField("String", "DEFAULT_BRAVE_ANSWERS_KEY", baked("braveAnswersKey", "REN_BRAVE_ANSWERS_KEY"))
        buildConfigField("String", "DEFAULT_GEMINI_TOKEN", baked("geminiToken", "REN_GEMINI_TOKEN"))
        buildConfigField("String", "WORKSPACE_HOST", "\"$workspaceHost\"")
        // The agents' seven Brave search tools (client tools and on the hub), on unless `braveSearchTools=false`.
        buildConfigField("boolean", "BRAVE_SEARCH_TOOLS", (local.getProperty("braveSearchTools") != "false").toString())
    }

    signingConfigs {
        getByName("debug") {
            // The owner's debug keystore, base64 in REN_DEBUG_KEYSTORE, so a build on another machine (a cloud
            // session) signs with the key the installed app has and installs over it. Its password and alias are
            // the debug defaults.
            System.getenv("REN_DEBUG_KEYSTORE")?.takeIf { it.isNotBlank() }?.let { encoded ->
                val keystore = layout.buildDirectory.file("debug.keystore").get().asFile
                keystore.parentFile.mkdirs()
                keystore.writeBytes(Base64.getMimeDecoder().decode(encoded))
                storeFile = keystore
            }
        }
        // Oubli's release key, which never goes in git: `releaseStoreFile` (relative to android/), `releaseStorePassword`,
        // `releaseKeyAlias` and `releaseKeyPassword` in ren.local.properties. Password managers know a browser by it.
        create("release") {
            val local = Properties().apply {
                rootProject.file("ren.local.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
            }
            local.getProperty("releaseStoreFile")?.let { path ->
                storeFile = rootProject.file(path)
                storePassword = local.getProperty("releaseStorePassword")
                keyAlias = local.getProperty("releaseKeyAlias")
                keyPassword = local.getProperty("releaseKeyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            // Signed with Oubli's release key when the build has it; without it the APK comes out unsigned.
            signingConfig = signingConfigs.getByName("release").takeIf { it.storeFile != null }
        }
    }
    // The APK is sideloaded, so nothing compresses it on the way: the WebRTC library and the dex files go in compressed.
    packaging {
        jniLibs { useLegacyPackaging = true }
        dex { useLegacyPackaging = true }
    }
    // The app's own text is English only, so the libraries' translations (some 150 locales) stay out of the APK.
    androidResources { localeFilters += "en" }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
    testOptions {
        unitTests.isReturnDefaultValues = true
        unitTests.isIncludeAndroidResources = true
        unitTests.all {
            // Real rendering for the screen tests' screenshots.
            it.systemProperty("robolectric.pixelCopyRenderMode", "hardware")
            it.systemProperty("ren.screenshots", rootProject.layout.buildDirectory.dir("screens").get().asFile.path)
        }
    }
    lint {
        abortOnError = true
        warningsAsErrors = false
    }
}

kotlin {
    explicitApi()
    compilerOptions {
        jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17)
        allWarningsAsErrors.set(true)
        extraWarnings.set(true)
        progressiveMode.set(true)
        freeCompilerArgs.addAll(
            "-Xjsr305=strict",
            "-Xjspecify-annotations=strict",
            "-Xreturn-value-checker=full",
            "-Xconsistent-data-class-copy-visibility",
        )
    }
}

// Oubli's bundled pages (android/web: Oubli desktop's search page, destinations and agent panel) are built by Vite into the app's assets,
// so an APK always carries the pages its sources describe. Needs Node and npm on the build machine.
val web = rootProject.layout.projectDirectory.dir("web")
val webInstall = tasks.register<Exec>("webInstall") {
    workingDir = web.asFile
    commandLine("npm", "ci")
    inputs.file(web.file("package-lock.json"))
    outputs.file(web.file("node_modules/.package-lock.json"))
}
val webBuild = tasks.register<Exec>("webBuild") {
    dependsOn(webInstall)
    workingDir = web.asFile
    commandLine("npm", "run", "build")
    // The pages call Oubli's backend on the workspace host; Vite lets the environment override web/.env.
    environment("VITE_API_BASE_URL", "https://$workspaceHost")
    inputs.property("workspaceHost", workspaceHost)
    inputs.dir(web.dir("src"))
    inputs.dir(web.dir("scripts"))
    inputs.files(
        web.file("package-lock.json"), web.file("vite.config.ts"), web.file("tailwind.config.ts"), web.file(".env"), web.file(".env.local"),
        web.file("tsconfig.json"), web.file("tsconfig.app.json"), web.file("tsconfig.ren.json"),
    )
    outputs.dir(layout.projectDirectory.dir("src/main/assets/ren/web"))
}
tasks.named("preBuild") { dependsOn(webBuild) }

// sherpa-onnx (k2-fsa, Apache-2.0) hears "Hey Oubli" and checks the voice on the phone. Its Kotlin classes come from the
// Android library on the project's GitHub releases (not on Maven Central): the build fetches it once, checks its SHA-256
// and takes only its classes. Its native libraries are built by tools/sherpa/build.sh with only what Hey Oubli's three
// models use and sit in src/main/jniLibs, which keeps the app under 20 MB.
val sherpaVersion = "2.0.4"
val sherpaSha256 = "0a8a733aeec4da28f0a22375606ee1c7d8b9c7125babd707a9a0d4e3a3975087"
val sherpaUrl = "https://github.com/k2-fsa/sherpa-onnx/releases/download/v$sherpaVersion/sherpa-onnx-static-link-onnxruntime-$sherpaVersion.aar"
val sherpaClasses: File = layout.buildDirectory.file("sherpa/sherpa-onnx-$sherpaVersion.jar").get().asFile
val sherpaDownload = tasks.register("sherpaDownload") {
    // Plain values, so the configuration cache can keep the action without the build script.
    val url = sherpaUrl
    val sha256 = sherpaSha256
    val classes = sherpaClasses
    inputs.property("sha256", sha256)
    outputs.file(classes)
    doLast {
        val aar = URI(url).toURL().openStream().use { it.readBytes() }
        val digest = MessageDigest.getInstance("SHA-256").digest(aar).joinToString("") { "%02x".format(it) }
        if (digest != sha256) throw GradleException("$url didn't match its SHA-256 ($digest)")
        classes.parentFile.mkdirs()
        ZipInputStream(aar.inputStream()).use { zip ->
            generateSequence { zip.nextEntry }.first { it.name == "classes.jar" }
            classes.outputStream().use { zip.copyTo(it) }
        }
    }
}

// Ktor's server, which only the hub's unit test runs, brings kotlin-reflect, 0.8 MB of code that the Kotlin standard
// library looks up whenever it is present. Nothing the app runs reflects on Kotlin classes, so the app leaves it out.
configurations.configureEach {
    if (name == "releaseRuntimeClasspath") exclude(group = "org.jetbrains.kotlin", module = "kotlin-reflect")
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.service)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.webkit)
    implementation(libs.androidx.biometric)
    implementation(libs.androidx.fragment)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.okhttp)
    implementation(libs.elevenlabs.android)
    implementation(libs.mcp.server)
    implementation(libs.mcp.client)
    implementation(libs.ktor.client.cio)
    implementation(libs.kotlinx.serialization.json)
    implementation(libs.androidx.browser)
    implementation(libs.okhttp.dnsoverhttps)
    implementation(libs.mozilla.publicsuffixlist)
    implementation(libs.mozilla.sitepermissions)
    implementation(libs.mozilla.concept.engine)
    implementation(files(sherpaClasses).builtBy(sherpaDownload))
    implementation(libs.commons.compress)
    debugImplementation(libs.compose.ui.tooling)
    debugImplementation(libs.compose.ui.test.manifest)

    testImplementation(libs.junit)
    testImplementation(libs.ktor.server.cio)
    testImplementation(libs.ktor.server.websockets)
    testImplementation(libs.org.json)
    testImplementation(libs.kotlinx.coroutines.test)
    testImplementation(libs.robolectric)
    testImplementation(platform(libs.compose.bom))
    testImplementation(libs.compose.ui.test.junit4)
}
