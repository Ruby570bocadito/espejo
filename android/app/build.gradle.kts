// build.mjs reads the numbers below from here too, so they are written only once.

plugins {
    id("com.android.application")
}

// The web app travels inside the APK, and so does vercel.json, for its security headers.
// build.mjs copies the same two things.
val web by tasks.registering(Sync::class) {
    from("../../public") { into("public"); exclude("get/**") }
    from("../../vercel.json")
    into(layout.buildDirectory.dir("web"))
}
tasks.named("preBuild") { dependsOn(web) }

android {
    namespace = "app.espejo.phone"
    compileSdk = 35

    defaultConfig {
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    sourceSets["main"].assets.srcDir(layout.buildDirectory.dir("web"))
}
