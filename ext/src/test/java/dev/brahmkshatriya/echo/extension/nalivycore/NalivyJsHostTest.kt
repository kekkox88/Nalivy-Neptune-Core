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
        assertTrue(MainJs.text().contains("enable_stash"))
        assertTrue(MainJs.text().contains("stash-hq"))
    }

    @Test
    fun losslessOnlyRequestNeverReturnsLossy() {
        val js = NalivyJsHost(MainJs.text(), host(engine = "Nuvola Lossy"))
        // A Combine FLAC probe on a lossy-only engine may answer only with a FLAC stream
        // (or nothing when offline); before the miss-helper fix it only ever returned null
        // because the script threw ReferenceError.
        val out = js.audioSource("{\"title\":\"Fine with you\",\"artist\":\"TheNewGessiko\",\"_nalivyLosslessOnly\":true}")
        if (out != null) {
            org.junit.Assert.assertTrue(out, out.contains("\"codec\":\"flac\""))
            org.junit.Assert.assertTrue(out, !out.contains("\"codec\":\"aac\"") && !out.contains("\"codec\":\"mp3\""))
        }
    }

    @Test
    fun neteaseLaneInsideAudioHookSeesMissHelpersAndDoesNotThrow() {
        // Regression: missActive/missMark were declared inside NC_BRIDGES but neteaseResolve
        // calls them from the outer hooks scope. Rhino threw ReferenceError and audio-source
        // answered null for every track (Echo: "no audio found for this song").
        val cx = org.mozilla.javascript.Context.enter()
        try {
            cx.setOptimizationLevel(-1)
            cx.setLanguageVersion(org.mozilla.javascript.Context.VERSION_ES6)
            val scope = cx.initStandardObjects()
            val prelude = """
                var __hooks = {};
                function __offline() { return { status: 0, ok: false, headers: {}, body: '', error: 'offline' }; }
                var myspoti = {
                  settings: { get: function (k) {
                    if (k === 'engine') return 'Nuvola Adaptive';
                    if (k === 'enable_netease') return 'true';
                    return 'false';
                  } },
                  storage: { get: function () { return undefined; }, set: function () {}, remove: function () {} },
                  util: { sha1: function () { return 'sha1'; }, sha256: function () { return 'sha256'; }, sleep: function () {} },
                  network: { metered: false },
                  locale: 'it-IT', debug: false,
                  log: function () {}, on: function () {},
                  provide: function (name, fn) { __hooks[name] = fn; },
                  http: {
                    request: function () { return __offline(); },
                    get: function () { return __offline(); },
                    post: function () { return __offline(); },
                    all: function () { return []; }
                  }
                };
            """.trimIndent()
            cx.evaluateString(scope, prelude, "prelude.js", 1, null)
            cx.evaluateString(scope, MainJs.text(), "nalivy-core/main.js", 1, null)
            val deadline = System.currentTimeMillis() + 3000
            val payload = "{\"title\":\"Another\",\"artist\":\"Place Bastille\",\"ahead\":false,\"quality\":\"cd\"," +
                "\"_nalivyAudioBudgetMs\":3000,\"_nalivyAudioDeadline\":$deadline,\"_nalivyPlaybackFirst\":true}"
            val result = cx.evaluateString(scope,
                "(function () { try { return String(__hooks['audio-source'](JSON.parse('$payload'))); } catch (e) { return 'THREW ' + e; } })()",
                "call.js", 1, null).toString()
            org.junit.Assert.assertFalse(result, result.startsWith("THREW"))
        } finally {
            org.mozilla.javascript.Context.exit()
        }
    }

    @Test
    fun loadsWithMeteredNetwork() {
        val js = NalivyJsHost(MainJs.text(), host(metered = true))
        assertNull(js.audioSource("{\"title\":\"\"}"))
        assertNull(js.audioSource("{}"))
        assertNull(js.downloadSource("{}"))
    }
}
