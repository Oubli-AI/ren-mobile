# Oubli keeps nothing beyond what AndroidX/OkHttp consumer rules and the manifest already keep.
-dontwarn org.conscrypt.**
-dontwarn org.bouncycastle.**
-dontwarn org.openjsse.**
# Ktor, under the phone's MCP server, checks for an attached IntelliJ debugger through java.lang.management, which
# Android doesn't have; R8's own suggested rules.
-dontwarn java.lang.management.ManagementFactory
-dontwarn java.lang.management.RuntimeMXBean

# Every class R8 may rename goes into one package, for shorter names and a smaller app
# (https://developer.android.com/topic/performance/app-optimization/global-options).
-repackageclasses

# The SDK parses responses with Gson into private fields (TokenResponse.token); its own rules keep only public members,
# so without this the voice token arrives blank and release builds can't start a voice session.
-keepclassmembers class io.elevenlabs.** { <fields>; }

# The ElevenLabs SDK's debug logs carry what the agent is sent (contextual updates hold the conversation), so release
# builds drop debug and verbose logging.
-assumenosideeffects class android.util.Log {
    public static int d(...);
    public static int v(...);
}

# Mozilla's OnDiskSitePermissionsStorage instantiates its generated RoomDatabase implementation via reflection, and R8
# needs feature-sitepermissions kept intact with optional support-base logger warnings suppressed.
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class mozilla.components.feature.sitepermissions.** { *; }
-dontwarn mozilla.components.support.base.**
