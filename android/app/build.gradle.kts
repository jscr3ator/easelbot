plugins {
    id("com.android.application") version "8.10.1"
    id("org.jetbrains.kotlin.android") version "2.1.20"
    id("org.jetbrains.kotlin.plugin.compose") version "2.1.20"
    id("org.jetbrains.kotlin.plugin.serialization") version "2.1.20"
}
val sceneAssets = tasks.register<Sync>("sceneAssets") {
    into(layout.buildDirectory.dir("generated/assets/scenes"))
    from("src/main/scene")
    from(rootProject.file("../public")) {
        include("views/garden.js", "views/office.js", "views/scene.js", "views/props.js", "views/all.js",
            "views.js", "now.js", "plain.js", "kit.js", "face.js")
    }
}
android {
    sourceSets["main"].assets.srcDir(sceneAssets)
    tasks.named("preBuild") { dependsOn(sceneAssets) }
    namespace = "com.easelbot.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.easelbot.app"
        minSdk = 28
        targetSdk = 36
        versionCode = 2
        versionName = "1.0.1"
    }
    buildFeatures { compose = true; buildConfig = true }
    // -Pkey=<folder> signs with the real key. The folder stays outside this project and holds easelbot.keystore and password.txt.
    (project.findProperty("key") as String?)?.let { folder ->
        signingConfigs.create("real") {
            val word = file("$folder/password.txt").readText().trim()
            storeFile = file("$folder/easelbot.keystore"); storePassword = word
            keyAlias = "easelbot"; keyPassword = word
        }
    }
    buildTypes {
        debug { buildConfigField("String", "SITE", "\"${project.findProperty("site") ?: ""}\"") }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            // -Ptry signs with this computer's test key, to try a release build on a phone
            if (project.hasProperty("key")) signingConfig = signingConfigs.getByName("real")
            else if (project.hasProperty("try")) signingConfig = signingConfigs.getByName("debug")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    testOptions {
        unitTests.isIncludeAndroidResources = true
        unitTests.all {
            it.maxHeapSize = "1050m"
            it.systemProperty("user.home",rootProject.file(".gradle-home").absolutePath)
            it.systemProperty("robolectric.dependency.repo.url", "https://repo.maven.apache.org/maven2")
            it.systemProperty("maven.repo.local", rootProject.file(".gradle-home/robolectric").absolutePath)
            it.systemProperty("roborazzi.test.record", "true")
            it.systemProperty("gallery", project.findProperty("gallery") ?: "all")
        }
    }
}
dependencies {
    val bom = platform("androidx.compose:compose-bom:2025.06.01")
    implementation(bom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.activity:activity-compose:1.10.1")
    implementation("androidx.navigation:navigation-compose:2.9.1")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.9.1")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.9.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.8.1")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    listOf("camera-camera2","camera-lifecycle","camera-view").forEach {
        implementation("androidx.camera:$it:1.4.2")
    }
    implementation("com.google.zxing:core:3.5.3")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("io.github.takahirom.roborazzi:roborazzi:1.44.0")
    testImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
