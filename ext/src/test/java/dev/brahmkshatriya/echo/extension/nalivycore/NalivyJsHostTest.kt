package dev.brahmkshatriya.echo.extension.nalivycore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NalivyJsHostTest {

    private fun host(metered: Boolean = false, engine: String = "Nuvola Adaptive") = object : NalivyJsHost.Host {
        override fun setting(key: String): String = when (key) {
            "debugLogs" -> "false"
            "engine" -> engine
            else -> "true"
        }
        override fun storageGet(key: String): String? = null
        override fun storageSet(key: String, value: String) {}
        override fun storageRemove(key: String) {}
        override fun log(line: String) {}
        override fun locale(): String = "it-IT"
        override fun debug(): Boolean = false
        override fun metered(): Boolean = metered
    }

    @Test
    fun loadsMainScriptInRhino() {
        assertEquals(true, MainJs.text().length > 200_000)
        val js = NalivyJsHost(MainJs.text(), host())
        // main.js loads without errors and answers a hook call without network.
        assertNull(js.audioSource("{}"))
        assertNull(js.audioSource("{\"title\":\"\"}"))
        assertNull(js.downloadSource("{}"))
        // The optional Echo hook answers without network for an empty candidate list.
        assertNull(js.ytDurations("Fine with you TheNewGessiko", "[]", 1000))
    }

    @Test
    fun mainJsMatchesResource() {
        val resource = javaClass.classLoader.getResourceAsStream("nalivy/main.js")
            ?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
        assertTrue(resource != null)
        assertEquals(resource, MainJs.text())
        assertTrue(MainJs.text().contains("Nuvola Adaptive"))
        assertTrue(MainJs.text().contains("myspoti.network"))
        assertTrue(MainJs.text().contains("enable_arcod"))
        assertTrue(MainJs.text().contains("arcod-hq"))
    }

    @Test
    fun losslessOnlyRequestMissesAtOnceWhenNoHqLaneIsEnabled() {
        val js = NalivyJsHost(MainJs.text(), host(engine = "Nuvola Lossy"))
        // A Combine FLAC probe on a lossy-only engine must not touch the network.
        assertNull(js.audioSource("{\"title\":\"Fine with you\",\"artist\":\"TheNewGessiko\",\"_nalivyLosslessOnly\":true}"))
    }

    @Test
    fun loadsWithMeteredNetwork() {
        val js = NalivyJsHost(MainJs.text(), host(metered = true))
        assertNull(js.audioSource("{\"title\":\"\"}"))
        assertNull(js.audioSource("{}"))
        assertNull(js.downloadSource("{}"))
    }
}
