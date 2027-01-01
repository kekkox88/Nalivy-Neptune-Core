plugins {
    id("java-library")
    id("org.jetbrains.kotlin.jvm")
    id("maven-publish")
    id("com.gradleup.shadow") version "9.0.2"
    id("org.jetbrains.kotlin.plugin.serialization")
    id("com.google.protobuf")
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    jvmToolchain(17)
}

sourceSets {
    main {
        java.srcDir(layout.buildDirectory.dir("generated/sources/proto/main/java"))
    }
}

protobuf {
    protoc {
        artifact = "com.google.protobuf:protoc:4.32.0"
    }
}

dependencies {
    val libVersion: String by project
    compileOnly("dev.brahmkshatriya.echo:common:$libVersion")
    compileOnly("org.jetbrains.kotlin:kotlin-stdlib:2.2.10")
    implementation("org.mozilla:rhino:1.7.15")
    compileOnly("com.google.protobuf:protobuf-java:4.35.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("dev.brahmkshatriya.echo:common:$libVersion")
    testImplementation("com.google.protobuf:protobuf-java:4.35.1")
    testImplementation("com.ibm.icu:icu4j:76.1")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.10.2")
    testImplementation("xyz.gianlu.librespot:librespot-lib:1.6.5")
    testImplementation("org.slf4j:slf4j-simple:2.0.18")
}

val extType: String by project
val extId: String by project
val extClass: String by project
val extName: String by project
val extDescription: String? by project
val extAuthor: String by project
val extAuthorUrl: String? by project
val extRepoUrl: String? by project
val extUpdateUrl: String? by project
val extIconUrl: String? by project
val extVersionName: String by project
val verName: String = extVersionName
val extVersionCode: String by project
val verCode: String = extVersionCode

tasks {
    shadowJar {
        archiveBaseName.set(extId)
        archiveVersion.set(verName)
        manifest {
            attributes(
                mapOf(
                    "Extension-Id" to extId,
                    "Extension-Type" to extType,
                    "Extension-Class" to "dev.brahmkshatriya.echo.extension.$extClass",
                    "Extension-Version-Code" to verCode,
                    "Extension-Version-Name" to verName,
                    "Extension-Icon-Url" to (extIconUrl ?: ""),
                    "Extension-Name" to extName,
                    "Extension-Description" to (extDescription ?: ""),
                    "Extension-Author" to extAuthor,
                    "Extension-Author-Url" to (extAuthorUrl ?: ""),
                    "Extension-Repo-Url" to (extRepoUrl ?: ""),
                    "Extension-Update-Url" to (extUpdateUrl ?: "")
                )
            )
        }
    }
}
