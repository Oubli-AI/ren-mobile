import com.android.build.api.artifact.ArtifactTransformationRequest
import com.android.build.api.artifact.SingleArtifact
import java.util.Base64
import java.util.Properties

plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.kotlin.serialization)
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
        versionCode = 117
        versionName = "0.5.104"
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

// Ktor's server, which only the hub's unit test runs, brings kotlin-reflect, 0.8 MB of code that the Kotlin standard
// library looks up whenever it is present. Nothing the app runs reflects on Kotlin classes, so the app leaves it out.
configurations.configureEach {
    if (name == "releaseRuntimeClasspath") exclude(group = "org.jetbrains.kotlin", module = "kotlin-reflect")
}
// What the libraries carry for that reflection, for debuggers and for build tools stays out of the release too.
androidComponents {
    onVariants(selector().withBuildType("release")) {
        it.packaging.resources.excludes.addAll("**/*.kotlin_builtins", "DebugProbesKt.bin", "META-INF/*.version", "**/*.proto", "junit/**")
    }
}

// The build finishes the release APK itself: Android's zipalign packs every file again with Zopfli, which takes off 0.8 MB
// in about five minutes (https://developer.android.com/tools/zipalign), then apksigner signs it as the Android Gradle plugin
// does (v2 alone), since packing drops the signature. Without the release key the APK stays as the plugin makes it.
abstract class PackApk : DefaultTask() {
    @get:InputFiles abstract val signed: DirectoryProperty
    @get:OutputDirectory abstract val packed: DirectoryProperty
    @get:Internal abstract val apks: Property<ArtifactTransformationRequest<PackApk>>
    @get:Input abstract val buildTools: Property<String>
    @get:Internal abstract val storeFile: RegularFileProperty
    @get:Internal abstract val storePassword: Property<String>
    @get:Internal abstract val keyAlias: Property<String>
    @get:Internal abstract val keyPassword: Property<String>
    @get:Inject abstract val processes: ExecOperations

    @TaskAction
    fun pack() {
        apks.get().submit(this) { apk ->
            val output = packed.get().file(File(apk.outputFile).name).asFile
            processes.exec { commandLine("${buildTools.get()}/zipalign", "-f", "-z", "4", apk.outputFile, output) }
            processes.exec {
                environment("STORE_PASSWORD", storePassword.get())
                environment("KEY_PASSWORD", keyPassword.get())
                commandLine(
                    "${buildTools.get()}/apksigner", "sign", "--ks", storeFile.get(), "--ks-key-alias", keyAlias.get(),
                    "--ks-pass", "env:STORE_PASSWORD", "--key-pass", "env:KEY_PASSWORD", "--v1-signing-enabled", "false",
                    "--v2-signing-enabled", "true", "--v3-signing-enabled", "false", "--v4-signing-enabled", "false",
                    "--alignment-preserved", "true", output,
                )
            }
            output
        }
    }
}
androidComponents {
    onVariants(selector().withBuildType("release")) { variant ->
        val key = android.signingConfigs.getByName("release")
        if (key.storeFile != null) {
            val toolsVersion = android.buildToolsVersion
            val packApk = tasks.register<PackApk>("packReleaseApk") {
                buildTools = sdkComponents.sdkDirectory.map { it.dir("build-tools/$toolsVersion").asFile.path }
                storeFile = key.storeFile
                storePassword = key.storePassword
                keyAlias = key.keyAlias
                keyPassword = key.keyPassword
            }
            // The plugin hands its APK to the task and puts the task's in outputs/apk (https://developer.android.com/build/extend-agp).
            val request = variant.artifacts.use(packApk).wiredWithDirectories(PackApk::signed, PackApk::packed).toTransformMany(SingleArtifact.APK)
            packApk.configure { apks = request }
        }
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.service)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.webkit)
    implementation(libs.androidx.window)
    implementation(libs.androidx.biometric)
    implementation(libs.androidx.fragment)
    implementation(libs.androidx.work.runtime.ktx)
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.material3)
    implementation(libs.compose.material.icons)
    implementation(libs.kotlinx.coroutines.android)
    implementation(libs.okhttp)
    implementation(libs.okhttp.sse)
    implementation(libs.coil.compose)
    implementation(libs.coil.network.okhttp)
    implementation(libs.commonmark)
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
