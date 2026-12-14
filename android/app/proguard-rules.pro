# Preserve Capacitor plugins, bridge, and native WebView interfaces
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
    @com.getcapacitor.annotation.PermissionCallback <methods>;
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.surakshak.womensafety.** { *; }
-dontwarn com.google.errorprone.annotations.**
-dontwarn javax.annotation.**
