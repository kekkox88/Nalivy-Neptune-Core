package dev.brahmkshatriya.echo.extension

import dev.brahmkshatriya.echo.common.MusicExtension
import dev.brahmkshatriya.echo.common.helpers.ClientException
import dev.brahmkshatriya.echo.common.helpers.Injectable
import dev.brahmkshatriya.echo.common.clients.AlbumClient
import dev.brahmkshatriya.echo.common.clients.ArtistClient
import dev.brahmkshatriya.echo.common.clients.ExtensionClient
import dev.brahmkshatriya.echo.common.clients.FollowClient
import dev.brahmkshatriya.echo.common.clients.HideClient
import dev.brahmkshatriya.echo.common.clients.HomeFeedClient
import dev.brahmkshatriya.echo.common.clients.LibraryFeedClient
import dev.brahmkshatriya.echo.common.clients.LoginClient
import dev.brahmkshatriya.echo.common.clients.LyricsClient
import dev.brahmkshatriya.echo.common.clients.LikeClient
import dev.brahmkshatriya.echo.common.clients.PlaylistClient
import dev.brahmkshatriya.echo.common.clients.PlaylistEditClient
import dev.brahmkshatriya.echo.common.clients.RadioClient
import dev.brahmkshatriya.echo.common.clients.SaveClient
import dev.brahmkshatriya.echo.common.clients.SearchFeedClient
import dev.brahmkshatriya.echo.common.clients.ShareClient
import dev.brahmkshatriya.echo.common.clients.TrackClient
import dev.brahmkshatriya.echo.common.helpers.PagedData
import dev.brahmkshatriya.echo.common.helpers.WebViewRequest
import dev.brahmkshatriya.echo.common.models.Album
import dev.brahmkshatriya.echo.common.models.Artist
import dev.brahmkshatriya.echo.common.models.EchoMediaItem
import dev.brahmkshatriya.echo.common.models.ExtensionType
import dev.brahmkshatriya.echo.common.models.ImportType
import dev.brahmkshatriya.echo.common.models.Metadata
import dev.brahmkshatriya.echo.common.models.Feed
import dev.brahmkshatriya.echo.common.models.Lyrics
import dev.brahmkshatriya.echo.common.models.Message
import dev.brahmkshatriya.echo.common.models.Feed.Companion.toFeed
import dev.brahmkshatriya.echo.common.models.Feed.Companion.toFeedData
import dev.brahmkshatriya.echo.common.models.ImageHolder.Companion.toImageHolder
import dev.brahmkshatriya.echo.common.models.NetworkConnection
import dev.brahmkshatriya.echo.common.models.NetworkRequest
import dev.brahmkshatriya.echo.common.models.NetworkRequest.Companion.toGetRequest
import dev.brahmkshatriya.echo.common.models.Playlist
import dev.brahmkshatriya.echo.common.models.Radio
import dev.brahmkshatriya.echo.common.models.Shelf
import dev.brahmkshatriya.echo.common.models.Tab
import dev.brahmkshatriya.echo.common.models.Streamable
import dev.brahmkshatriya.echo.common.models.Track
import dev.brahmkshatriya.echo.common.models.User
import dev.brahmkshatriya.echo.common.providers.GlobalSettingsProvider
import dev.brahmkshatriya.echo.common.providers.MessageFlowProvider
import dev.brahmkshatriya.echo.common.providers.MusicExtensionsProvider
import dev.brahmkshatriya.echo.common.providers.NetworkConnectionProvider
import dev.brahmkshatriya.echo.common.settings.Setting
import dev.brahmkshatriya.echo.common.settings.SettingCategory
import dev.brahmkshatriya.echo.common.settings.SettingOnClick
import dev.brahmkshatriya.echo.common.settings.SettingList
import dev.brahmkshatriya.echo.common.settings.SettingSwitch
import dev.brahmkshatriya.echo.common.settings.SettingTextInput
import dev.brahmkshatriya.echo.common.settings.Settings
import kotlinx.coroutines.flow.MutableSharedFlow
import java.io.File
import dev.brahmkshatriya.echo.extension.nalivycore.CoreFilters
import dev.brahmkshatriya.echo.extension.nalivycore.Episode
import dev.brahmkshatriya.echo.extension.nalivycore.MainJs
import dev.brahmkshatriya.echo.extension.nalivycore.NalivyJsHost
import dev.brahmkshatriya.echo.extension.deezer.DeezerExtension
import dev.brahmkshatriya.echo.extension.nalivycore.RssFeed
import dev.brahmkshatriya.echo.extension.nalivycore.Show
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.isActive
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.serialization.encodeToString
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import java.security.MessageDigest
import java.text.Normalizer
import java.util.Locale
import java.util.logging.Logger

open class NalivyNeptuneCoreExtension : ExtensionClient, MusicExtensionsProvider,
    GlobalSettingsProvider, NetworkConnectionProvider, MessageFlowProvider,
    LoginClient.WebView, LoginClient.CustomInput, LyricsClient,
    HomeFeedClient, SearchFeedClient, TrackClient,
    AlbumClient, ArtistClient, PlaylistClient, PlaylistEditClient,
    SaveClient, LikeClient, ShareClient, FollowClient, HideClient, RadioClient,
    LibraryFeedClient {

    companion object {
        const val EXTENSION_ID = "nalivy_neptune_core"
        // Separate Nalivy Core .eapk: audio and podcasts only, it cannot be the default metadata source.
        const val LEGACY_CORE_ID = "nalivy_core"
        const val COMBINE_ID = EXTENSION_ID
        const val CORE_AUDIO_ID = "nalivy_neptune_core_audio"
        const val CORE_AUDIO_NAME = "Nalivy Neptune Core · audio"
        const val FAVORITES_ID = "local:podcast_favorites"
        const val STREAM_PREFIX = "nalivy-stream:"
        const val PODCAST_STREAM_PREFIX = "nalivy-rss:"
        const val STORE_PREFIX = "nc_store_"
        const val ENGINE_ADAPTIVE = "Nuvola Adaptive"
        const val ENGINE_HQ = "Nuvola HQ"
        const val ENGINE_LOSSY = "Nuvola Lossy"
        const val AUDIO_BUDGET_MS = 18000L
        const val DOWNLOAD_BUDGET_MS = 26000L
        const val DURATION_LOOKUP_MS = 1600L
        const val PODCAST_SEARCH_TIMEOUT_MS = 1600
        const val MIN_AUDIO_BUDGET_MS = 3000L
        private val MAIN_TAB_IDS = setOf("ALL", "TOP", "TRACK", "TRACKS", "SONG", "SONGS")

        fun laneOrderFor(engine: String?): String {
            val e = engine.orEmpty().lowercase(Locale.ROOT)
            return if (e.contains("lossy") || e.contains("colibr"))
                "jiosaavn,netease-lossy,stash-lossy,deezer-lossy,youtube,tido-lossy"
            else
                "neptune,netease-hq,deezer-hq,arcod-hq,stash-hq,tido-hq,jiosaavn,netease-lossy,stash-lossy,deezer-lossy,youtube,tido-lossy"
        }

        fun isSpotifyExtension(id: String?, name: String?): Boolean =
            id.equals("spotify", true) || name.orEmpty().contains("spotify", true)

        /** Spotify is the default metadata source; otherwise the first extension that is not the legacy Core. */
        fun defaultMetadataExtension(exts: List<MusicExtension>): MusicExtension? =
            exts.firstOrNull { isSpotifyExtension(it.id, it.name) }
                ?: exts.firstOrNull { it.id != LEGACY_CORE_ID } ?: exts.firstOrNull()

        fun engineForEchoQuality(quality: String?): String = when (quality?.lowercase(Locale.ROOT)) {
            "highest" -> ENGINE_HQ
            "lowest" -> ENGINE_LOSSY
            else -> ENGINE_ADAPTIVE
        }
        const val KEY_METADATA_EXT = "metadata_extension"
        const val BUILTIN_SPOTIFY_ID = "builtin_spotify"
        const val BUILTIN_SPOTIFY_NAME = "Spotify (integrato)"
        const val BUILTIN_DEEZER_ID = "builtin_deezer"
        const val BUILTIN_DEEZER_NAME = "Deezer (integrato)"
        const val KEY_STREAM_EXT = "stream_extension"
        const val KEY_FIRST_AVAILABLE = "first_available"
        const val KEY_PREFER_LOSSLESS = "prefer_lossless"
        const val KEY_DIAGNOSTICS = "combine_diagnostics"
        // Persistent independent login sessions: Spotify cookie and Deezer credentials.
        private const val SESSION_SPOTIFY_COOKIE = "nc_session_spotify_cookie"
        private const val SESSION_SPOTIFY_USER_ID = "nc_session_spotify_user_id"
        private const val SESSION_DEEZER_ARL = "nc_session_deezer_arl"
        private const val SESSION_DEEZER_SID = "nc_session_deezer_sid"
        private const val SESSION_DEEZER_TOKEN = "nc_session_deezer_token"
        private const val SESSION_DEEZER_USER_ID = "nc_session_deezer_user_id"
        private const val SESSION_DEEZER_LICENSE_TOKEN = "nc_session_deezer_license_token"
        private const val SESSION_DEEZER_EMAIL = "nc_session_deezer_email"
        private const val SESSION_DEEZER_PASS = "nc_session_deezer_pass"
        // Timing rules, one place to tune them.
        // Normal search: 6 s. Deferred provider (manual switch): 12 s.
        private const val SEARCH_TIMEOUT_MS = 6000L
        private const val DEFERRED_SEARCH_TIMEOUT_MS = 12000L
        // Deferred search starts new queries or album pages for 4 s; an active match can finish.
        private const val DEFERRED_DISCOVERY_MS = 4000L
        // Priority Mode: all providers together get 10 s, each one still gets up to 6 s.
        private const val PRIORITY_TOTAL_MS = 10000L
        private const val PRIORITY_MIN_PROVIDER_MS = 800L
        // Quality first probe: every alternative runs in parallel. 7 s in total, 6 s each,
        // direct queries only for 2.5 s (album pages are not worth the wait for a FLAC upgrade).
        private const val PROBE_TOTAL_MS = 7000L
        private const val PROBE_PROVIDER_MS = 6000L
        private const val PROBE_DISCOVERY_MS = 2500L
        private const val STREAM_EXT_ID = "stream_ext_id"
        private const val ORIGINAL_STREAM = "combine_original_stream"
        private const val PROVIDER_STREAMS = "combine_provider_streams"
        private const val DEFERRED_PROVIDER = "combine_deferred_provider"
        private const val MATCH_TRACK = "combine_match_track"

        private val AUDIO_EXTENSION = Regex("\\.(?:m4a|mp3|flac|ogg|opus|wav|aac)$", RegexOption.IGNORE_CASE)
        private val FEATURE_BRACKETS = Regex("[\\[(]\\s*(?:feat\\.?|ft\\.?|featuring|with)\\s+[^\\])]*[\\])]", RegexOption.IGNORE_CASE)
        private val FEATURE_SUFFIX = Regex("\\s+(?:feat\\.?|ft\\.?|featuring)\\s+.*?(?=\\s[-–—]\\s|[\\[(]|$)", RegexOption.IGNORE_CASE)
    }

    private lateinit var settings: Settings
    private var globalSettings: Settings? = null
    @Volatile private var networkConnection: NetworkConnection = NetworkConnection.Unmetered
    private val logger: Logger = Logger.getLogger("NalivyNeptuneCore")
    internal var disableCoreNetworkForTests = false
    private val shows = object : LinkedHashMap<String, Show>(32, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Show>?): Boolean = size > 200
    }
    private val durationCache = object : LinkedHashMap<String, Long>(32, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Long>?): Boolean = size > 64
    }
    private val durationMiss = object : LinkedHashMap<String, Long>(32, 0.75f, true) {
        override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, Long>?): Boolean = size > 128
    }
    private val diagnosticEvents = ArrayDeque<String>()
    private val significantErrors = ArrayDeque<String>()
    private val diagnosticCounts = linkedMapOf<String, Long>()
    private val diagnosticTracks = mutableSetOf<String>()
    private val activeRequests = linkedMapOf<Long, Pair<String, Long>>()
    private var requestSequence = 0L
    private var peakRequests = 0
    private var sessionStarted = System.currentTimeMillis()
    private data class SearchKey(val provider: MusicExtension, val metadataProvider: String?, val id: String,
        val title: String, val artists: List<String>, val duration: String, val isrc: String, val download: Boolean)
    private data class SearchEntry(val candidate: Track, val created: Long)
    private val searchCache = LinkedHashMap<SearchKey, SearchEntry>(128, 0.75f, true)
    private data class AliasKey(val metadataProvider: String?, val id: String)
    private data class AliasEntry(val candidate: Track, val created: Long)
    private val aliasCache = LinkedHashMap<AliasKey, AliasEntry>(32, 0.75f, true)
    private class SearchGate {
        val mutex = Mutex()
        var users = 0
    }
    private val searchGates = mutableMapOf<SearchKey, SearchGate>()
    private val metadataGate = Mutex()
    private var metadataCooldownUntil = 0L

    private fun count(key: String) {
        if (settings.getBoolean(KEY_DIAGNOSTICS) != true) return
        synchronized(diagnosticEvents) { diagnosticCounts[key] = (diagnosticCounts[key] ?: 0L) + 1L }
    }

    private fun errorCategory(e: Throwable): String {
        val causes = generateSequence(e) { it.cause }.take(8).toList()
        val message = causes.mapNotNull { it.message }.joinToString(" ")
        return when {
            causes.any { it is kotlinx.coroutines.TimeoutCancellationException } -> "coroutine timeout"
            causes.any { it is CancellationException } -> "cancellation"
            causes.any { it.javaClass.simpleName == "SpotifyAuthenticationUnavailable" || it.message?.contains("Spotify authentication temporarily unavailable", true) == true || it.message?.contains("Failed to fetch valid Spotify secrets from site", true) == true } -> "authentication"
            causes.any { it is java.net.SocketTimeoutException || it is java.util.concurrent.TimeoutException } -> "network timeout"
            causes.any { it is java.io.IOException } -> "network or I/O"
            message.contains("could not find", true) || message.contains("No playable match found", true) -> "discovery not found"
            message.contains("no audio providers selected", true) || message.contains("no configured audio provider", true) -> "configuration"
            else -> "unclassified"
        }
    }

    private fun significantError(kind: String, id: Long, started: Long, e: Throwable) {
        val category = errorCategory(e)
        val types = generateSequence(e) { it.cause }.take(8).joinToString(" <- ") { it.javaClass.simpleName }
        synchronized(diagnosticEvents) {
            if (significantErrors.size >= 30) significantErrors.removeFirst()
            significantErrors.addLast("${System.currentTimeMillis()} REQ-$id $kind category=$category types=$types elapsedMs=${(System.nanoTime() - started) / 1000000}")
        }
        count("errors classified $category")
    }

    private suspend fun <T> observe(kind: String, block: suspend () -> T): T {
        if (settings.getBoolean(KEY_DIAGNOSTICS) != true) return block()
        val started = System.nanoTime()
        val id = synchronized(diagnosticEvents) {
            (++requestSequence).also {
                activeRequests[it] = kind to started
                peakRequests = maxOf(peakRequests, activeRequests.size)
            }
        }
        count("$kind requests")
        trace("REQ-$id $kind START")
        try {
            return block().also { count("$kind success"); trace("REQ-$id $kind SUCCESS") }
        } catch (e: CancellationException) {
            count("$kind cancelled")
            if (e is kotlinx.coroutines.TimeoutCancellationException) {
                count("$kind timeout")
                significantError(kind, id, started, e)
            }
            trace("REQ-$id $kind CANCELLED type=${e.javaClass.simpleName}")
            throw e
        } catch (e: Exception) {
            count("$kind errors")
            significantError(kind, id, started, e)
            trace("REQ-$id $kind ERROR types=" + generateSequence(e as Throwable?) { it.cause }.take(5).joinToString(" <- ") { it.javaClass.simpleName })
            throw e
        } finally {
            synchronized(diagnosticEvents) { activeRequests.remove(id) }
            trace("REQ-$id $kind END elapsedMs=${(System.nanoTime() - started) / 1000000}")
        }
    }

    private suspend fun loadMetadataGuarded(provider: String, client: TrackClient, track: Track, isDownload: Boolean): Track {
        // Only Spotify's known temporary authentication failures are eligible.
        if (!provider.equals("spotify", ignoreCase = true)) return client.loadTrack(track, isDownload)
        return metadataGate.withLock {
            kotlinx.coroutines.currentCoroutineContext().ensureActive()
            val remaining = metadataCooldownUntil - System.nanoTime()
            if (metadataCooldownUntil != 0L && remaining > 0) {
                count("metadata spotify cooldown blocked")
                return@withLock metadataFallback(track, java.io.IOException("Spotify authentication temporarily unavailable (cooldown)"))
            }
            try {
                val loaded = observe("metadata spotify remote") { client.loadTrack(track, isDownload) }
                if (metadataCooldownUntil != 0L) {
                    count("metadata spotify recovered")
                    trace("metadata RECOVERED provider=spotify")
                }
                metadataCooldownUntil = 0L
                loaded
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val causes = generateSequence(e as Throwable?) { it.cause }.take(8).toList()
                causes.filterIsInstance<CancellationException>().firstOrNull()?.let { throw it }
                if (causes.none {
                    it.javaClass.simpleName == "SpotifyAuthenticationUnavailable" ||
                        it.message?.contains("Spotify authentication temporarily unavailable", ignoreCase = true) == true ||
                        it.message?.contains("Failed to fetch valid Spotify secrets from site", ignoreCase = true) == true
                }) {
                    trace("metadata FAILURE provider=spotify track=${track.id} category=${errorCategory(e)} fallback=false")
                    throw e
                }
                metadataCooldownUntil = System.nanoTime() + 15_000_000_000L
                count("metadata spotify authentication failures")
                trace("metadata AUTH_FAILURE provider=spotify cooldownMs=15000")
                metadataFallback(track, e)
            }
        }
    }

    private fun metadataFallback(track: Track, error: Exception): Track {
        if (track.id.isBlank() || track.title.isBlank() || track.artists.none { it.name.isNotBlank() }) {
            count("metadata spotify fallback rejected")
            trace("metadata FALLBACK_REJECTED provider=spotify insufficient metadata")
            throw error
        }
        count("metadata spotify fallback used")
        trace("metadata FALLBACK provider=spotify track=${track.id}")
        return track.copy(streamables = emptyList())
    }

    private fun freshDiagnosticReport(): String = synchronized(diagnosticEvents) {
        buildString {
            appendLine("Nalivy Neptune Core Diagnostic Report v1.0.0")
            appendLine("Recent significant errors (${significantErrors.size}/30)")
            significantErrors.forEach { appendLine(it) }
            appendLine("Session seconds: ${(System.currentTimeMillis() - sessionStarted) / 1000}")
            appendLine("Unique tracks loaded: ${diagnosticTracks.size}")
            appendLine("Active requests: ${activeRequests.size}; peak: $peakRequests")
            diagnosticCounts.forEach { (key, value) -> appendLine("$key: $value") }
            activeRequests.forEach { (id, value) -> appendLine("REQ-$id ${value.first} activeMs=${(System.nanoTime() - value.second) / 1000000}") }
            appendLine("Recent events (${diagnosticEvents.size}/200)")
            append(diagnosticEvents.joinToString("\n"))
        }
    }
    @Volatile private var diagnosticActionStatus: String? = null
    protected open suspend fun copyDiagnosticReport(report: String): Boolean = false
    protected open suspend fun exportDiagnosticReport(report: String): String? = null

    private suspend fun runDiagnosticAction(export: Boolean) {
        if (settings.getBoolean(KEY_DIAGNOSTICS) != true) return
        val report = freshDiagnosticReport()
        diagnosticActionStatus = if (export) {
            exportDiagnosticReport(report)?.let { DiagnosticLabels.text("Diagnostic report saved:") + " " + it }
                ?: DiagnosticLabels.text("Export unavailable. Use copy or the report text field.")
        } else {
            if (copyDiagnosticReport(report)) DiagnosticLabels.text("Diagnostic report copied.")
            else DiagnosticLabels.text("Copy unavailable. Use the report text field.")
        }
    }

    override fun setSettings(settings: Settings) {
        this.settings = settings
        runCatching { spotifyProvider.setSettings(settings) }
        runCatching { deezerProvider.setSettings(settings) }
        runCatching { restoreIndependentSessions() }
    }

    protected open val spotifyFilesDir: File? = null

    private val spotifyProvider: SpotifyExtension by lazy {
        object : SpotifyExtension() {
            override val filesDir: File
                get() = spotifyFilesDir ?: super.filesDir
            override suspend fun copyDiagnosticReport(report: String): Boolean =
                copyNeptuneDiagnosticReport(report)
            override suspend fun exportDiagnosticReport(report: String): String? =
                exportNeptuneDiagnosticReport(report)
        }
    }

    private suspend fun copyNeptuneDiagnosticReport(report: String): Boolean =
        copyDiagnosticReport(report)

    private suspend fun exportNeptuneDiagnosticReport(report: String): String? =
        exportDiagnosticReport(report)

    private val spotifyBridge: SpotifyBridge by lazy { SpotifyBridge(spotifyProvider) }

    private val builtInSpotifyExtension: MusicExtension by lazy {
        MusicExtension(
            Metadata("", "", ImportType.File, ExtensionType.MUSIC, BUILTIN_SPOTIFY_ID,
                BUILTIN_SPOTIFY_NAME, "1.1.0", "", ""),
            Injectable<ExtensionClient>({ spotifyBridge }, emptyList())
        )
    }

    private val deezerProvider: DeezerExtension by lazy {
        object : DeezerExtension() {
            override suspend fun copyDiagnosticReport(report: String): Boolean =
                copyNeptuneDiagnosticReport(report)
            override suspend fun exportDiagnosticReport(report: String): String? =
                exportNeptuneDiagnosticReport(report)
        }
    }

    private val deezerBridge: DeezerBridge by lazy { DeezerBridge(deezerProvider) }

    private val builtInDeezerExtension: MusicExtension by lazy {
        MusicExtension(
            Metadata("", "", ImportType.File, ExtensionType.MUSIC, BUILTIN_DEEZER_ID,
                BUILTIN_DEEZER_NAME, "1.0.1", "", ""),
            Injectable<ExtensionClient>({ deezerBridge }, emptyList())
        )
    }

    override fun setMessageFlow(messageFlow: MutableSharedFlow<Message>) {
        spotifyProvider.setMessageFlow(messageFlow)
    }

    private fun isDeezerMetadataSelected(): Boolean {
        val selected = runCatching { settings.getString(KEY_METADATA_EXT) }.getOrNull()
        return selected == BUILTIN_DEEZER_ID
    }

    // Deezer account management is needed whenever Deezer is used as a metadata source
    // or as an audio source, not only in the first case.
    private fun isDeezerStreamSelected(): Boolean {
        return runCatching {
            if (settings.getString(KEY_STREAM_EXT) == BUILTIN_DEEZER_ID) return true
            for (i in 1..9) {
                if (settings.getString("${KEY_STREAM_EXT}_$i") == BUILTIN_DEEZER_ID) return true
            }
            false
        }.getOrDefault(false)
    }

    private fun isDeezerLoginSelected(): Boolean =
        isDeezerMetadataSelected() || isDeezerStreamSelected()

    // Single WebView that can authenticate BOTH providers in the same session.
    // The initial page offers a link to Spotify login and a link to Deezer login; the
    // matching provider logic is delegated to the corresponding provider request.
    // This keeps both sessions (Spotify cookie + Deezer ARL/token) alive together.
    override val webViewRequest: WebViewRequest<List<User>> = object :
        WebViewRequest.Cookie<List<User>>, WebViewRequest.Headers<List<User>> {
        override val dontCache = true
        override val initialUrl = run {
            val html = "<!DOCTYPE html><html><head><meta charset=\"utf-8\">" +
                "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">" +
                "<title>Nalivy Neptune Core - Login</title></head><body style=\"font-family:sans-serif;padding:24px;max-width:640px;margin:auto\">" +
                "<h2>Nalivy Neptune Core - Accesso</h2>" +
                "<p>Ogni provider ha una sessione indipendente. Puoi fare il login su uno, poi sull'altro: le credenziali restano salvate separatamente.</p>" +
                "<hr/>" +
                "<h3>1. Spotify</h3>" +
                "<p>Apri il login Spotify in WebView. Al termine la sessione Spotify (cookie) viene salvata.</p>" +
                "<p><a href=\"https://accounts.spotify.com/en/login?allow_password=1\">Login Spotify</a></p>" +
                "<hr/>" +
                "<h3>2. Deezer</h3>" +
                "<p>Apri il login Deezer in WebView. Al termine la sessione Deezer (ARL/token) viene salvata.</p>" +
                "<p><a href=\"https://www.deezer.com/login?redirect_type=page&amp;redirect_link=%2Faccount%2F\">Login Deezer</a></p>" +
                "<p>In alternativa usa il modulo Deezer (email/password) nelle impostazioni di accesso.</p>" +
                "<hr/>" +
                "<p><small>Per uscire da un provider usa il logout nella stessa sezione. L'altro provider resta connesso.</small></p>" +
                "</body></html>"
            ("data:text/html;charset=utf-8," + java.net.URLEncoder.encode(html, "UTF-8")).toGetRequest(
                mapOf("User-Agent" to "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36")
            )
        }
        override val stopUrlRegex = Regex(
            "(https://accounts\\.spotify\\.com/.{2}/status.*)|(https://open\\.spotify\\.com)|(https://www\\.deezer\\.com/account/.*)"
        )
        override val interceptUrlRegex = Regex("https://www\\.deezer\\.com/ajax/gw-light\\.php\\?method=deezer_userAuth.*")

        override suspend fun onStop(requests: List<NetworkRequest>): List<User>? {
            val deezerRequest = requests.firstOrNull { it.url.contains("deezer.com/ajax/gw-light") }
            if (deezerRequest != null) {
                val headersReq = deezerProvider.webViewRequest
                if (headersReq is WebViewRequest.Headers<*>) {
                    @Suppress("UNCHECKED_CAST")
                    return (headersReq as WebViewRequest.Headers<List<User>>).onStop(listOf(deezerRequest))
                }
            }
            return null
        }

        override suspend fun onStop(url: NetworkRequest, cookie: String): List<User>? {
            if (cookie.contains("sp_dc")) {
                val cookieReq = spotifyProvider.webViewRequest
                if (cookieReq is WebViewRequest.Cookie<*>) {
                    @Suppress("UNCHECKED_CAST")
                    return (cookieReq as WebViewRequest.Cookie<List<User>>).onStop(url, cookie)
                }
            }
            return null
        }
    }

    @Volatile private var lastLoginProvider: String? = null

    override fun setLoginUser(user: User?) {
        if (user == null) {
            when (lastLoginProvider) {
                "deezer" -> {
                    deezerProvider.setLoginUser(null)
                    clearDeezerSession()
                }
                "spotify" -> {
                    spotifyProvider.setLoginUser(null)
                    clearSpotifySession()
                }
                else -> {
                    // If no provider is tracked, clear both persisted sessions.
                    spotifyProvider.setLoginUser(null)
                    deezerProvider.setLoginUser(null)
                    clearSpotifySession()
                    clearDeezerSession()
                }
            }
            return
        }
        val isSpotifyUser = user.extras.containsKey("cookie")
        if (isSpotifyUser) {
            lastLoginProvider = "spotify"
            spotifyProvider.setLoginUser(user)
            persistSpotifySession(user.extras["cookie"], user.id)
        } else {
            lastLoginProvider = "deezer"
            deezerProvider.setLoginUser(user)
            persistDeezerSession(user.extras)
        }
    }

    private fun persistSpotifySession(cookie: String?, userId: String?) {
        runCatching { settings.putString(SESSION_SPOTIFY_COOKIE, cookie?.takeIf { it.isNotBlank() }) }
        runCatching { settings.putString(SESSION_SPOTIFY_USER_ID, userId?.takeIf { it.isNotBlank() }) }
    }

    private fun clearSpotifySession() {
        runCatching { settings.putString(SESSION_SPOTIFY_COOKIE, null) }
        runCatching { settings.putString(SESSION_SPOTIFY_USER_ID, null) }
    }

    private fun persistDeezerSession(extras: Map<String, String>) {
        runCatching { settings.putString(SESSION_DEEZER_ARL, extras["arl"]?.takeIf { it.isNotBlank() }) }
        runCatching { settings.putString(SESSION_DEEZER_SID, extras["sid"]?.takeIf { it.isNotBlank() }) }
        runCatching { settings.putString(SESSION_DEEZER_TOKEN, extras["token"]?.takeIf { it.isNotBlank() }) }
        runCatching { settings.putString(SESSION_DEEZER_USER_ID, extras["user_id"]?.takeIf { it.isNotBlank() }) }
        runCatching { settings.putString(SESSION_DEEZER_LICENSE_TOKEN, extras["license_token"]?.takeIf { it.isNotBlank() }) }
        runCatching { settings.putString(SESSION_DEEZER_EMAIL, extras["email"]?.takeIf { it.isNotBlank() }) }
        runCatching { settings.putString(SESSION_DEEZER_PASS, extras["pass"]?.takeIf { it.isNotBlank() }) }
    }

    private fun clearDeezerSession() {
        runCatching { settings.putString(SESSION_DEEZER_ARL, null) }
        runCatching { settings.putString(SESSION_DEEZER_SID, null) }
        runCatching { settings.putString(SESSION_DEEZER_TOKEN, null) }
        runCatching { settings.putString(SESSION_DEEZER_USER_ID, null) }
        runCatching { settings.putString(SESSION_DEEZER_LICENSE_TOKEN, null) }
        runCatching { settings.putString(SESSION_DEEZER_EMAIL, null) }
        runCatching { settings.putString(SESSION_DEEZER_PASS, null) }
    }

    private fun restoreIndependentSessions() {
        // Restore Spotify session even when Deezer is the last logged-in host user.
        val spotifyCookie = runCatching { settings.getString(SESSION_SPOTIFY_COOKIE) }.getOrNull().orEmpty()
        if (spotifyCookie.isNotBlank()) {
            val spotifyUserId = runCatching { settings.getString(SESSION_SPOTIFY_USER_ID) }.getOrNull().orEmpty()
            if (spotifyProvider.api.cookie.isNullOrBlank()) {
                spotifyProvider.setLoginUser(
                    User(
                        id = spotifyUserId.ifBlank { "spotify:user" },
                        name = "",
                        extras = mapOf("cookie" to spotifyCookie)
                    )
                )
            }
        }
        // Restore Deezer session even when Spotify is the last logged-in host user.
        val deezerArl = runCatching { settings.getString(SESSION_DEEZER_ARL) }.getOrNull().orEmpty()
        val deezerSid = runCatching { settings.getString(SESSION_DEEZER_SID) }.getOrNull().orEmpty()
        val deezerToken = runCatching { settings.getString(SESSION_DEEZER_TOKEN) }.getOrNull().orEmpty()
        val deezerUserId = runCatching { settings.getString(SESSION_DEEZER_USER_ID) }.getOrNull().orEmpty()
        val deezerLicenseToken = runCatching { settings.getString(SESSION_DEEZER_LICENSE_TOKEN) }.getOrNull().orEmpty()
        val deezerEmail = runCatching { settings.getString(SESSION_DEEZER_EMAIL) }.getOrNull().orEmpty()
        val deezerPass = runCatching { settings.getString(SESSION_DEEZER_PASS) }.getOrNull().orEmpty()
        if (deezerArl.isNotBlank() || deezerEmail.isNotBlank() || deezerPass.isNotBlank()) {
            deezerProvider.setLoginUser(
                User(
                    id = deezerUserId.ifBlank { "deezer:user" },
                    name = "",
                    extras = mapOf(
                        "arl" to deezerArl,
                        "sid" to deezerSid,
                        "token" to deezerToken,
                        "user_id" to deezerUserId,
                        "license_token" to deezerLicenseToken,
                        "email" to deezerEmail,
                        "pass" to deezerPass
                    )
                )
            )
        }
    }

    override suspend fun getCurrentUser(): User? = runCatching {
        if (isDeezerMetadataSelected()) deezerProvider.getCurrentUser() else spotifyProvider.getCurrentUser()
    }.getOrNull()

    override val forms: List<LoginClient.Form>
        get() = if (isDeezerLoginSelected()) deezerProvider.forms else emptyList()

    override suspend fun onLogin(key: String, data: Map<String, String?>): List<User> =
        if (isDeezerLoginSelected()) deezerProvider.onLogin(key, data) else emptyList()

    override suspend fun searchTrackLyrics(clientId: String, track: Track): Feed<Lyrics> =
        spotifyProvider.searchTrackLyrics(clientId, track)

    override suspend fun loadLyrics(lyrics: Lyrics): Lyrics = spotifyProvider.loadLyrics(lyrics)

    override fun setGlobalSettings(globalSettings: Settings) {
        this.globalSettings = globalSettings
    }

    override fun setNetworkConnection(networkConnection: NetworkConnection) {
        this.networkConnection = networkConnection
    }

    private fun developerLabel(): String = when (Locale.getDefault().language.lowercase(Locale.ROOT)) {
        "it" -> "Sviluppatore"
        "fr" -> "Développeur"
        "es" -> "Desarrollador"
        "de" -> "Entwickler"
        "pt" -> "Desenvolvedor"
        "ru" -> "Разработчик"
        "pl" -> "Deweloper"
        "tr" -> "Geliştirici"
        "ja" -> "開発者"
        "zh" -> "开发者"
        "ko" -> "개발자"
        "ar" -> "المطور"
        else -> "Developer"
    }

    override suspend fun getSettingItems(): List<Setting> {
        val extensions = awaitExtensions()
        val extIds = extensions.map { it.id }
        val extNames = extensions.map { it.name }

        // The metadata provider can also be used as an audio provider.
        // The built-in Nalivy Core audio provider is always available.
        val altIds = listOf("none", CORE_AUDIO_ID, BUILTIN_DEEZER_ID) + extIds
        val altNames = listOf(Localization.text("None"), CORE_AUDIO_NAME, BUILTIN_DEEZER_NAME) + extNames
        val metaIds = listOf(BUILTIN_SPOTIFY_ID, BUILTIN_DEEZER_ID, "none") + extIds
        val metaNames = listOf(BUILTIN_SPOTIFY_NAME, BUILTIN_DEEZER_NAME, Localization.text("None")) + extNames
        // Metadata defaults to the built-in Spotify provider (merged echo-spotify-extension).
        val metaDefault = 0

        val mainSettings = mutableListOf<Setting>(
            SettingList(
                Localization.text("Metadata Extension"),
                KEY_METADATA_EXT,
                Localization.text("Metadata source: built-in Spotify, an installed extension, or None (podcasts and Core audio only)"),
                metaNames,
                metaIds,
                metaDefault
            ),
            SettingSwitch(
                Localization.text("Priority Mode"),
                KEY_FIRST_AVAILABLE,
                Localization.text("Search providers in priority order and stop at the first valid match. Disable to search all configured providers."),
                true
            ),
            SettingSwitch(
                Localization.text("Quality first: play FLAC from another provider"),
                KEY_PREFER_LOSSLESS,
                Localization.text("Quando il provider scelto risponde con audio lossy (AAC, MP3, Opus), chiede ai provider alternativi un FLAC e lo riproduce se disponibile. Disattivo: riproduce sempre la risposta del provider scelto."),
                true
            ),
            SettingList(
                Localization.text("Preferred Stream Extension"),
                KEY_STREAM_EXT,
                Localization.text("The primary extension to use for audio streaming"),
                altNames,
                altIds,
                1
            )
        )

        var lastKey = KEY_STREAM_EXT
        val suffixes = listOf("2nd", "3rd", "4th", "5th", "6th", "7th", "8th", "9th", "10th")
        for (i in suffixes.indices) {
            val value = runCatching { settings.getString(lastKey) }.getOrNull()
            if (value != null && value != "none") {
                val currentKey = "${KEY_STREAM_EXT}_${i + 1}"
                mainSettings.add(
                    SettingList(
                        Localization.alternative(i + 2),
                        currentKey,
                        Localization.text("Backup extension if the previous ones fail to find the track"),
                        altNames,
                        altIds,
                        0
                    )
                )
                lastKey = currentKey
            } else {
                break
            }
        }

        val settingsList = mutableListOf<Setting>(
            SettingCategory(Localization.text("Metadata and search"), "nc_search_group", mainSettings)
        )

        // Spotify settings: one labelled group per upstream section.
        val spotifyCategories = runCatching { spotifyProvider.getSettingItems() }.getOrNull().orEmpty()
        for (item in spotifyCategories) {
            if (item is SettingCategory) {
                val title = if (item.key == "spotify_group_developer")
                    "Spotify · " + Localization.text("Diagnostics")
                else "Spotify · " + item.title
                settingsList.add(SettingCategory(title, item.key, item.items))
            } else {
                settingsList.add(item)
            }
        }

        // Deezer settings: merged echo-deezer-extension.
        val deezerCategories = runCatching { deezerProvider.getSettingItems() }.getOrNull().orEmpty()
        for (item in deezerCategories) {
            if (item is SettingCategory) {
                settingsList.add(SettingCategory("Deezer · " + item.title, item.key, item.items))
            } else {
                settingsList.add(item)
            }
        }

        settingsList.add(SettingCategory("Podcast", "nc_podcast_group", listOf(
            SettingSwitch(
                "Podcast in Home e Ricerca", "podcasts",
                "Aggiunge show podcast RSS (directory iTunes, top list Apple Podcasts) a Home, Ricerca e Libreria. Gli show seguiti restano in questa estensione.",
                true
            ),
            SettingSwitch("Podcast in cima a Home", "podcastTop", "Mostra gli scaffali podcast prima degli scaffali musicali in Home. Disattivo: dopo la musica.", true)
        )))

        settingsList.add(SettingCategory("Nalivy Core · audio", "nc_core_audio_group", listOf(
            SettingList(
                "Motore e qualità (solo Nalivy Core audio)", "engine",
                "Si applica solo all'audio di Nalivy Core, non a Deezer. Adaptive: FLAC su Wi-Fi, lossy su dati mobili. HQ: prima FLAC. Lossy: solo lossy.",
                listOf(ENGINE_ADAPTIVE, ENGINE_HQ, ENGINE_LOSSY),
                listOf(ENGINE_ADAPTIVE, ENGINE_HQ, ENGINE_LOSSY),
                0
            ),
            SettingSwitch(
                "Segui qualità di Echo", "followEchoQuality",
                "Usa la qualità stream di Echo per scegliere il motore: highest = HQ, medium = Adaptive, lowest = Lossy. L'impostazione motore viene ignorata.",
                false
            ),
            SettingSwitch("Cache canzoni", "cacheSongs", "Riutilizza l'indirizzo audio già trovato per una canzone per alcuni minuti.", true),
            SettingSwitch("First Available", "firstAvailable", "Chiede una fonte di riserva solo se serve. Nessuna ricerca parallela: i fallback partono solo se la prima richiesta non trova nulla.", true),
            // Sources are always all active: their toggles are hidden.
            SettingSwitch("Log debug", "debugLogs", "Scrive righe diagnostiche extra nel log.", false)
        )))

        val developer = mutableListOf<Setting>(
            SettingSwitch(Localization.text("Diagnostic Mode (DEV)"), KEY_DIAGNOSTICS, Localization.text("Log provider searches, timing and source loads; include search details in errors"), false)
        )
        if (settings.getBoolean(KEY_DIAGNOSTICS) == true) {
            val report = freshDiagnosticReport()
            settings.putString("combine_diagnostic_report", report)
            developer.add(SettingTextInput(
                Localization.text("Diagnostic Report"),
                "combine_diagnostic_report",
                diagnosticActionStatus ?: Localization.text("Open, select all and copy diagnostic logs."),
                report
            ))
            developer.add(SettingOnClick(DiagnosticLabels.text("Copy diagnostic report"), "combine_copy_diagnostic_report",
                DiagnosticLabels.text("Copy the latest complete report to the clipboard")) { runDiagnosticAction(false) })
            developer.add(SettingOnClick(DiagnosticLabels.text("Export diagnostic report (.txt)"), "combine_export_diagnostic_report",
                DiagnosticLabels.text("Save the latest report in Downloads (Android 10+)")) { runDiagnosticAction(true) })
        }
        settingsList.add(SettingCategory(developerLabel(), "combine_group_developer", developer))
        return settingsList
    }

    // --- MusicExtensionsProvider ---

    override val requiredMusicExtensions: List<String> = emptyList()

    private val extensionsFlow = MutableStateFlow<List<MusicExtension>?>(null)

    override fun setMusicExtensions(extensions: List<MusicExtension>) {
        extensionsFlow.value = extensions.filter { it.id != COMBINE_ID && it.isEnabled }
    }

    private suspend fun awaitExtensions(): List<MusicExtension> =
        extensionsFlow.first { it != null }!!

    private inner class CoreAudioClient : ExtensionClient, SearchFeedClient, TrackClient {
        override fun setSettings(settings: Settings) {}
        override suspend fun getSettingItems(): List<Setting> = emptyList()
        override suspend fun loadSearchFeed(query: String): Feed<Shelf> = withContext(Dispatchers.IO) {
            Feed(emptyList()) { coreCandidateShelves(query).toFeedData() }
        }
        override suspend fun loadTrack(track: Track, isDownload: Boolean): Track = coreLoadTrack(track, isDownload)
        override suspend fun loadStreamableMedia(streamable: Streamable, isDownload: Boolean): Streamable.Media =
            resolveCoreMedia(streamable, isDownload)
        override suspend fun loadFeed(track: Track): Feed<Shelf>? = null
    }

    private val coreAudioClient: CoreAudioClient by lazy { CoreAudioClient() }
    private val coreAudioExtension: MusicExtension by lazy {
        MusicExtension(
            Metadata("", "", ImportType.File, ExtensionType.MUSIC, CORE_AUDIO_ID, CORE_AUDIO_NAME, "1.0.0", "", ""),
            Injectable<ExtensionClient>({ coreAudioClient }, emptyList())
        )
    }

    private suspend fun getMetadataExtensionOrNull(): MusicExtension? {
        val selectedValue = runCatching { settings.getString(KEY_METADATA_EXT) }.getOrNull()
        val setValues = if (selectedValue == null) {
            runCatching { settings.getStringSet(KEY_METADATA_EXT) }.getOrNull()
        } else null
        val choice = selectedValue ?: setValues?.firstOrNull()
        if (choice == BUILTIN_SPOTIFY_ID) return builtInSpotifyExtension
        if (choice == BUILTIN_DEEZER_ID) return builtInDeezerExtension
        val exts = awaitExtensions()
        if (choice == "none") return null
        if (selectedValue == null && setValues.isNullOrEmpty()) {
            // No explicit choice: use an installed metadata extension when there is one,
            // otherwise the built-in Spotify provider.
            return defaultMetadataExtension(exts) ?: builtInSpotifyExtension
        }
        if (exts.isEmpty()) return null
        exts.find { it.id == choice || it.name == choice }?.let { return it }
        val index = choice?.toIntOrNull()
        if (index != null && index in exts.indices) return exts[index]
        return defaultMetadataExtension(exts)
    }

    private suspend fun getMetadataExtension(): MusicExtension =
        getMetadataExtensionOrNull() ?: throw Exception(Localization.text("No music extensions installed"))

    private suspend fun getStreamExtensions(): List<MusicExtension> {
        // The metadata provider is allowed here when the user selected it for audio.
        // Nalivy Core audio is built in: with no explicit choice it is the default provider.
        val exts = awaitExtensions()
        val all = listOf(coreAudioExtension, builtInDeezerExtension) + exts
        val result = mutableListOf<MusicExtension>()

        fun findExt(id: String?): MusicExtension? {
            if (id == null || id == "none") return null
            if (id == CORE_AUDIO_ID || id == CORE_AUDIO_NAME) return coreAudioExtension
            if (id == BUILTIN_DEEZER_ID || id == BUILTIN_DEEZER_NAME) return builtInDeezerExtension
            return exts.find { it.id == id || it.name == id }
        }

        // Migration
        val selectedSet = runCatching { settings.getStringSet(KEY_STREAM_EXT) }.getOrNull()
        if (!selectedSet.isNullOrEmpty()) {
            return all.filter { it.id in selectedSet }
        }

        // Priority Chain: Preferred -> 2nd -> ...
        for (i in 0..9) {
            val key = if (i == 0) KEY_STREAM_EXT else "${KEY_STREAM_EXT}_$i"
            val id = runCatching { settings.getString(key) }.getOrNull()
            if (id == "none") break
            if (id == null) {
                if (i == 0) result.add(coreAudioExtension)
                break
            }
            findExt(id)?.let { result.add(it) }
        }

        return result.distinctBy { it.id }
    }

    @Suppress("UNCHECKED_CAST")
    private suspend inline fun <reified T> MusicExtension.client(): T {
        return instance.value().getOrThrow() as T
    }

    private suspend inline fun <reified T> MusicExtension.clientOrNull(): T? {
        return instance.value().getOrNull() as? T
    }

    // Runs the metadata feed and the Core shelves in parallel. Core shelves are appended
    // (or prepended) as a second PagedData source, so metadata paging stays intact.
    private fun mergeFeed(
        base: Feed<Shelf>?, prepend: Boolean = false, mainTabOnly: Boolean = false,
        extra: suspend () -> List<Shelf>
    ): Feed<Shelf> {
        if (base == null) return Feed(emptyList()) {
            val shelves = try {
                extra()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                emptyList()
            }
            shelves.toFeedData()
        }
        val baseTabs = base.tabs
        val mainTab = baseTabs.firstOrNull { it.id.uppercase(Locale.ROOT) in MAIN_TAB_IDS } ?: baseTabs.firstOrNull()
        return Feed(baseTabs) { tab ->
            val isMain = !mainTabOnly || baseTabs.isEmpty() || tab == null || tab == mainTab
            if (!isMain) return@Feed base.getPagedData(tab)
            coroutineScope {
                val baseDeferred = async { base.getPagedData(tab) }
                val extraDeferred = async {
                    try {
                        extra()
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        emptyList()
                    }
                }
                val data = baseDeferred.await()
                val shelves = extraDeferred.await()
                if (shelves.isEmpty()) return@coroutineScope data
                val extraPaged = PagedData.Single<Shelf> { shelves }
                val merged = if (prepend) PagedData.Concat(extraPaged, data.pagedData)
                else PagedData.Concat(data.pagedData, extraPaged)
                data.copy(pagedData = merged)
            }
        }
    }

    override suspend fun loadHomeFeed(): Feed<Shelf> {
        val base = getMetadataExtensionOrNull()?.clientOrNull<HomeFeedClient>()?.let { client ->
            try {
                observe("home feed") { withoutUnreachablePodcasts(client.loadHomeFeed()) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                null
            }
        }
        return mergeFeed(base, prepend = podcastsAtTop()) {
            if (podcastsEnabled()) runCatching { podcastHomeShelves() }.getOrElse { emptyList() } else emptyList()
        }
    }

    override suspend fun loadLibraryFeed(): Feed<Shelf> {
        val base = getMetadataExtensionOrNull()?.clientOrNull<LibraryFeedClient>()?.let { client ->
            try {
                observe("library feed") { client.loadLibraryFeed() }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                null
            }
        }
        return mergeFeed(base) {
            if (podcastsEnabled()) {
                try {
                    podcastLibraryShelves()
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    emptyList()
                }
            } else emptyList()
        }
    }

    override suspend fun loadSearchFeed(query: String): Feed<Shelf> {
        val text = query.trim()
        if (text.isEmpty()) return emptyList<Shelf>().toFeed()
        if (text.startsWith("http://") || text.startsWith("https://")) {
            val show = runCatching { RssFeed.load(text).first }.getOrNull()
            return if (show == null) emptyList<Shelf>().toFeed()
            else listOf<Shelf>(showShelf("podcast_url", "Podcast", listOf(show))).toFeed()
        }
        val metaFeed = getMetadataExtensionOrNull()?.clientOrNull<SearchFeedClient>()?.let { client ->
            try {
                withoutUnreachablePodcasts(client.loadSearchFeed(text))
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                null
            }
        }
        return mergeFeed(metaFeed, mainTabOnly = true) {
            coroutineScope {
                val podcasts = async {
                    if (!podcastsEnabled()) emptyList()
                    else try {
                        podcastSearchShelves(text)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        emptyList()
                    }
                }
                val candidates = async {
                    try {
                        coreCandidateShelves(text)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        emptyList()
                    }
                }
                podcasts.await() + candidates.await()
            }
        }
    }

    private fun isUnreachablePodcast(item: EchoMediaItem): Boolean = when (item) {
        is Album -> item.type == Album.Type.Show || item.id.startsWith("spotify:show:")
        is Playlist -> item.id.startsWith("spotify:show:") || item.id.startsWith("show:") ||
            item.extras["feed"]?.startsWith("http") == true ||
            item.extras["type"].equals("show", true) || item.extras["type"].equals("podcast", true)
        is Track -> isPodcastTrack(item)
        else -> false
    }

    // Podcast episodes are not songs: Nalivy Core exposes RSS shows as Playlist (show:...)
    // and episodes as Track (ep:...). They must never be used as audio matches.
    private fun isPodcastTrack(track: Track): Boolean =
        track.type == Track.Type.Podcast || track.id.startsWith("spotify:episode:") ||
            track.id.startsWith("ep:") || track.extras["enc"]?.startsWith("http") == true

    private fun withoutUnreachablePodcastShelf(shelf: Shelf): Shelf? = when (shelf) {
        is Shelf.Lists.Items -> {
            val kept = shelf.list.filterNot { isUnreachablePodcast(it) }
            if (kept.isEmpty() && shelf.list.isNotEmpty()) null else shelf.copy(list = kept)
        }
        is Shelf.Lists.Tracks -> {
            val kept = shelf.list.filterNot { isUnreachablePodcast(it) }
            if (kept.isEmpty() && shelf.list.isNotEmpty()) null else shelf.copy(list = kept)
        }
        is Shelf.Item -> if (isUnreachablePodcast(shelf.media)) null else shelf
        else -> shelf
    }

    private fun withoutUnreachablePodcasts(feed: Feed<Shelf>): Feed<Shelf> =
        Feed(feed.tabs) { tab ->
            val data = feed.getPagedData(tab)
            data.copy(pagedData = data.pagedData.map { result ->
                result.getOrThrow().mapNotNull { withoutUnreachablePodcastShelf(it) }
            })
        }

    private fun trace(message: String) {
        if (settings.getBoolean(KEY_DIAGNOSTICS) == true) {
            val event = "${System.currentTimeMillis()} $message"
            synchronized(diagnosticEvents) {
                diagnosticEvents.addLast(event)
                while (diagnosticEvents.size > 200) diagnosticEvents.removeFirst()
            }
            println("CombineDEV $event")
        }
    }

    private suspend fun <T> preserveCancellation(block: suspend () -> T): T = try {
        block()
    } catch (e: CancellationException) {
        throw (e.cause as? CancellationException) ?: e
    }

    override suspend fun loadTrack(track: Track, isDownload: Boolean): Track = preserveCancellation {
        observe("track") {
            val loaded = when {
                isPodcastTrack(track) -> episodeStreamTrack(track)
                track.id.startsWith("nalivy:") -> coreLoadTrack(track, isDownload)
                else -> loadTrackInternal(track, isDownload)
            }
            loaded.also {
                if (settings.getBoolean(KEY_DIAGNOSTICS) == true) synchronized(diagnosticEvents) { diagnosticTracks.add(track.id) }
            }
        }
    }

    private suspend fun loadTrackInternal(track: Track, isDownload: Boolean): Track {
        val metaExt = getMetadataExtensionOrNull()
        val metaStarted = System.nanoTime()
        val metaTrack = if (metaExt == null) {
            track.copy(streamables = emptyList())
        } else {
            val metaClient = metaExt.client<TrackClient>()
            trace("metadata START track=${track.id}")
            observe("metadata ${metaExt.id}") { loadMetadataGuarded(metaExt.id, metaClient, track, isDownload) }.also {
                trace("metadata END elapsedMs=${(System.nanoTime() - metaStarted) / 1000000}")
            }
        }

        val streamExts = getStreamExtensions()
        // Priority Mode is on by default: only an explicit "off" disables it.
        val isFirstAvailable = settings.getBoolean(KEY_FIRST_AVAILABLE) != false

        trace("track=${metaTrack.id} priority=$isFirstAvailable configured=${streamExts.joinToString { it.id }}")
        val diagnostics = if (settings.getBoolean(KEY_DIAGNOSTICS) == true) mutableListOf<String>() else null
        diagnostics?.add("Selected: " + streamExts.joinToString(" -> ") { it.name })
        val allStreamables = if (isFirstAvailable) {
            selectFirstFound(metaTrack, streamExts, isDownload, diagnostics)
        } else {
            searchClassic(metaTrack, streamExts, isDownload, diagnostics)
        }.let { streams ->
            // Echo sorts by quality: compact ranks preserve provider priority without overflow.
            streams.mapIndexed { index, stream -> stream.copy(quality = streams.size - index) }
        }

        if (streamExts.isEmpty()) {
            throw IllegalStateException(
                "Nalivy Neptune Core: no audio providers selected. Configure Preferred Stream Extension " +
                    "and, optionally, alternative providers in Nalivy Neptune Core settings."
            )
        }
        if (allStreamables.isEmpty() && diagnostics != null) throw IllegalStateException("Combine diagnostics:\n" + diagnostics.joinToString("\n").take(4000))
        return metaTrack.copy(streamables = allStreamables)
    }

    // Shared across Classic track loads, not used by Priority Mode.
    private val classicSearchSlots = Semaphore(4)

    private suspend fun searchClassic(
        metaTrack: Track, exts: List<MusicExtension>, isDownload: Boolean,
        diagnostics: MutableList<String>?
    ): List<Streamable> = coroutineScope {
        trace("classic START providers=${exts.size} concurrency=4")
        val results = exts.map { ext ->
            async {
                findTrackInStreamExtension(metaTrack, ext, isDownload, diagnostics, classic = true)
                    ?.streamables.orEmpty().sortedByDescending { it.quality }
            }
        }.awaitAll().flatten()
        trace("classic END providers=${exts.size} streams=${results.size}")
        results
    }

    private suspend fun selectFirstFound(
        metaTrack: Track,
        exts: List<MusicExtension>,
        isDownload: Boolean,
        diagnostics: MutableList<String>? = null
    ): List<Streamable> {
        val totalDeadline = System.nanoTime() + PRIORITY_TOTAL_MS * 1_000_000L
        for (ext in exts) {
            val remainingMs = (totalDeadline - System.nanoTime()) / 1_000_000L
            if (remainingMs < PRIORITY_MIN_PROVIDER_MS) {
                trace("priority BUDGET_END remainingMs=$remainingMs")
                break
            }
            val started = System.nanoTime()
            trace("search START track=${metaTrack.id} provider=${ext.id} budgetMs=${minOf(SEARCH_TIMEOUT_MS, remainingMs)}")
            val streams = findTrackInStreamExtension(metaTrack, ext, isDownload, diagnostics,
                budgetMs = minOf(SEARCH_TIMEOUT_MS, remainingMs))?.streamables
            trace("search END provider=${ext.id} found=${!streams.isNullOrEmpty()} elapsedMs=${(System.nanoTime() - started) / 1000000}")
            if (!streams.isNullOrEmpty()) {
                val matchData = Json.encodeToString(metaTrack.copy(streamables = emptyList()))
                val alternatives = exts.filter { it.id != ext.id }.map { alternative ->
                    Streamable.server(
                        "combine-deferred:${alternative.id}:${metaTrack.id}", 0, alternative.name,
                        mapOf(STREAM_EXT_ID to alternative.id, DEFERRED_PROVIDER to "true", MATCH_TRACK to matchData)
                    )
                }
                val servers = metaTrack.copy(streamables = streams).servers
                trace("priority STOP provider=${ext.id} menu=${listOf(ext.id) + exts.filter { it.id != ext.id }.map { it.id }}")
                return listOf(providerServer(ext, servers, matchData)) + alternatives
            }
        }
        return emptyList()
    }

    override suspend fun loadStreamableMedia(streamable: Streamable, isDownload: Boolean): Streamable.Media = preserveCancellation {
        observe("media ${streamable.extras[STREAM_EXT_ID]}") {
            val direct = streamable.extras["url"]?.trim().orEmpty()
            if (streamable.extras["nc_podcast"] == "true" || direct.startsWith("http://") || direct.startsWith("https://")) {
                resolveCoreMedia(streamable, isDownload)
            } else {
                loadMediaInternal(streamable, isDownload)
            }
        }
    }

    private suspend fun loadMediaInternal(streamable: Streamable, isDownload: Boolean): Streamable.Media {
        val extensions = getStreamExtensions()
        val index = extensions.indexOfFirst { it.id == streamable.extras[STREAM_EXT_ID] }
        require(index >= 0) { "Stream has no configured audio provider. Reload the track and check Combine settings." }
        val provider = extensions[index]
        trace("media REQUEST provider=${provider.id} deferred=${streamable.extras[DEFERRED_PROVIDER]} server=${streamable.id}")
        if (streamable.extras[DEFERRED_PROVIDER] == "true") {
            val metadata = Json.decodeFromString<Track>(requireNotNull(streamable.extras[MATCH_TRACK]))
            val started = System.nanoTime()
            trace("deferred search START track=${metadata.id} provider=${provider.id}")
            val found = findTrackInStreamExtension(metadata, provider, isDownload, deferred = true)?.servers.orEmpty()
            trace("deferred search END provider=${provider.id} count=${found.size} elapsedMs=${(System.nanoTime() - started) / 1000000}")
            if (found.isEmpty()) {
                count("deferred search misses")
                trace("deferred search MISS provider=${provider.id} title=${metadata.title}")
            }
            require(found.isNotEmpty()) { "Combine: '${provider.name}' could not find '${metadata.title}'." }
            return loadProviderSources(provider, found, isDownload, metadata)
        }
        val matchTrack = streamable.extras[MATCH_TRACK]?.let { encoded ->
            tryProvider { Json.decodeFromString<Track>(encoded) }
        }
        streamable.extras[PROVIDER_STREAMS]?.let { encoded ->
            val streams = tryProvider { Json.decodeFromString<List<Streamable>>(encoded) }.orEmpty()
            val primaryFailure = try {
                val loaded = loadProviderSources(provider, streams, isDownload, matchTrack)
                return preferLosslessMedia(matchTrack, provider, extensions, isDownload, loaded)
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: Exception) {
                count("priority provider failures")
                trace("priority FALLBACK provider=${provider.id} category=${errorCategory(error)}")
                error
            }
            // Priority Mode: the chosen provider matched but its audio failed. Use the next
            // configured provider instead of failing playback (Classic Mode already offers every
            // provider as a server). Each alternative is searched with the matched metadata.
            if (matchTrack != null) {
                for (extension in extensions.filterIndexed { i, _ -> i != index }) {
                    val matched = tryProvider {
                        findTrackInStreamExtension(metaTrack = matchTrack, streamExt = extension, isDownload = isDownload,
                            deferred = true, budgetMs = DEFERRED_SEARCH_TIMEOUT_MS, discoveryMsOverride = DEFERRED_DISCOVERY_MS)
                    } ?: continue
                    val media = tryProvider {
                        loadProviderSources(extension, matched.servers, isDownload, matchTrack)
                    } ?: continue
                    count("priority fallbacks")
                    trace("priority FALLBACK_HIT provider=${extension.id}")
                    return preferLosslessMedia(matchTrack, extension, extensions, isDownload, media)
                }
            }
            // No alternative provider resolved a match: surface the original provider failure.
            count("priority fallbacks exhausted")
            throw primaryFailure
        }
        val nativeStream = enrichForProvider(unwrapStream(streamable), matchTrack)
        val primaryFailure = try {
            val loaded = extensions[index].client<TrackClient>().loadStreamableMedia(nativeStream, isDownload)
            return preferLosslessMedia(matchTrack, provider, extensions, isDownload, loaded)
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (error: Exception) {
            error
        }
        if (matchTrack != null) {
            for (extension in extensions.filterIndexed { i, _ -> i != index }) {
                val matched = findTrackInStreamExtension(matchTrack, extension, isDownload) ?: continue
                for (candidate in matched.servers.sortedByDescending { it.quality }) {
                    val media = tryProvider {
                        extension.client<TrackClient>().loadStreamableMedia(enrichForProvider(unwrapStream(candidate), matchTrack), isDownload)
                    }
                    if (media != null) return media
                }
            }
        }
        throw IllegalStateException(
            "Combine: selected provider '${extensions[index].name}' failed and no matching alternative resolved. " +
                "Cause: ${primaryFailure.javaClass.simpleName}",
            primaryFailure
        )
    }

    private enum class AudioTier { LOSSLESS, LOSSY, UNKNOWN }

    private val LOSSLESS_TITLE = Regex("(flac|lossless|hi-?res|alac)", RegexOption.IGNORE_CASE)
    private val LOSSY_TITLE = Regex("(opus|aac|mp3|m4a|ogg|vorbis|kbps)", RegexOption.IGNORE_CASE)

    // Quality first: audio tier from the source title only ("Nalivy Core · flac", "FLAC",
    // "320kbps", "Nalivy Core · opus"). Generic titles ("Quality 320", "Audio source 1")
    // stay UNKNOWN: they are never probed and never replaced.
    private fun sourceTier(title: String?): AudioTier {
        val text = title.orEmpty()
        if (LOSSLESS_TITLE.containsMatchIn(text)) return AudioTier.LOSSLESS
        if (LOSSY_TITLE.containsMatchIn(text)) return AudioTier.LOSSY
        return AudioTier.UNKNOWN
    }

    private fun mediaTier(media: Streamable.Media): AudioTier {
        val sources = (media as? Streamable.Media.Server)?.sources.orEmpty()
        val tiers = sources.map { sourceTier(it.title) }
        return when {
            tiers.any { it == AudioTier.LOSSLESS } -> AudioTier.LOSSLESS
            tiers.any { it == AudioTier.LOSSY } -> AudioTier.LOSSY
            else -> AudioTier.UNKNOWN
        }
    }

    private fun preferLossless(): Boolean = settings.getBoolean(KEY_PREFER_LOSSLESS) != false

    // Only FLAC counts as an upgrade. Every alternative provider is asked at the same time:
    // the first lossless answer wins. Bounded: a slow alternative never holds playback
    // for more than 7 s, and a failing one stops after its own 6 s search / 2.5 s discovery.
    private suspend fun findLosslessAlternative(
        metadata: Track, provider: MusicExtension, extensions: List<MusicExtension>, isDownload: Boolean
    ): Streamable.Media? = kotlinx.coroutines.withTimeoutOrNull(PROBE_TOTAL_MS) {
        val alternatives = extensions.filter { it.id != provider.id }
        if (alternatives.isEmpty()) return@withTimeoutOrNull null
        coroutineScope {
            val answers = kotlinx.coroutines.channels.Channel<Streamable.Media?>(alternatives.size)
            val jobs = alternatives.map { ext ->
                launch {
                    answers.trySend(tryProvider { probeProvider(metadata, ext, isDownload) })
                }
            }
            try {
                repeat(alternatives.size) {
                    val media = answers.receive()
                    if (media != null) {
                        trace("quality PROBE_HIT from=${provider.id}")
                        return@coroutineScope media
                    }
                }
                null
            } finally {
                jobs.forEach { it.cancel() }
                answers.close()
            }
        }
    }

    private suspend fun probeProvider(metadata: Track, ext: MusicExtension, isDownload: Boolean): Streamable.Media? {
        val matched = findTrackInStreamExtension(metadata, ext, isDownload, deferred = false,
            budgetMs = PROBE_PROVIDER_MS, discoveryMsOverride = PROBE_DISCOVERY_MS) ?: return null
        for (candidate in matched.servers.sortedByDescending { it.quality }) {
            kotlinx.coroutines.currentCoroutineContext().ensureActive()
            val media = tryProvider {
                ext.client<TrackClient>().loadStreamableMedia(
                    enrichForProvider(unwrapStream(candidate), metadata, PROBE_PROVIDER_MS, losslessOnly = true),
                    isDownload
                )
            } ?: continue
            if (mediaTier(media) == AudioTier.LOSSLESS) return media
        }
        return null
    }

    private suspend fun preferLosslessMedia(
        matchTrack: Track?, provider: MusicExtension, extensions: List<MusicExtension>,
        isDownload: Boolean, current: Streamable.Media
    ): Streamable.Media {
        if (matchTrack == null || !preferLossless()) return current
        val tier = mediaTier(current)
        if (tier != AudioTier.LOSSY) return current
        val started = System.nanoTime()
        trace("quality PROBE provider=${provider.id} tier=$tier")
        val upgraded = findLosslessAlternative(matchTrack, provider, extensions, isDownload)
        if (upgraded != null) {
            count("quality first upgrades")
            trace("quality UPGRADE provider=${provider.id} elapsedMs=${(System.nanoTime() - started) / 1000000}")
            return upgraded
        }
        trace("quality KEEP provider=${provider.id} elapsedMs=${(System.nanoTime() - started) / 1000000}")
        return current
    }

    private fun providerServer(provider: MusicExtension, streams: List<Streamable>, matchData: String? = null): Streamable {
        val sorted = streams.sortedByDescending { it.quality }
        val extras = mutableMapOf(
            STREAM_EXT_ID to provider.id,
            PROVIDER_STREAMS to Json.encodeToString(sorted)
        )
        if (matchData != null) extras[MATCH_TRACK] = matchData
        return Streamable.server(sorted.first().id, 0, provider.name, extras)
    }

    private suspend fun loadProviderSources(
        provider: MusicExtension, streams: List<Streamable>, isDownload: Boolean, metadata: Track? = null
    ): Streamable.Media {
        val client = provider.client<TrackClient>()
        val started = System.nanoTime()
        trace("sources START provider=${provider.id} nativeServers=${streams.size}")
        try {
            var firstFailure: Exception? = null
            val media = streams.sortedByDescending { it.quality }.mapNotNull { stream ->
                val native = enrichForProvider(unwrapStream(stream), metadata)
                val sourceStarted = System.nanoTime()
                trace("native START provider=${provider.id} quality=${native.quality} title=${native.title}")
                val loaded = try {
                    observe("native ${provider.id}") { client.loadStreamableMedia(native, isDownload) }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: Exception) {
                    generateSequence(e as Throwable?) { it.cause }.take(8)
                        .filterIsInstance<CancellationException>().firstOrNull()?.let { throw it }
                    kotlinx.coroutines.currentCoroutineContext().ensureActive()
                    if (firstFailure == null) firstFailure = e
                    count("native ${provider.id} isolated failures")
                    trace("native ISOLATED provider=${provider.id} quality=${native.quality} category=${errorCategory(e)}")
                    return@mapNotNull null
                }
                trace("native END provider=${provider.id} elapsedMs=${(System.nanoTime() - sourceStarted) / 1000000}")
                if (loaded is Streamable.Media.Server && !loaded.merged) {
                    loaded.copy(sources = loaded.sources.mapIndexed { index, source ->
                        val single = loaded.sources.size == 1
                        val quality = if (source.quality == 0 && single) native.quality else source.quality
                        val title = source.title?.takeIf { it.isNotBlank() && it != "Quality 0" && it != "Qualità 0" }
                            ?: native.title?.takeIf { single && it.isNotBlank() && it != "Quality 0" && it != "Qualità 0" }
                            ?: if (quality == 0) Localization.numbered("Audio source {number}", index + 1) else Localization.numbered("Quality {number}", quality)
                        trace("source provider=${provider.id} type=${source.javaClass.simpleName} quality=$quality title=$title")
                        when (source) {
                            is Streamable.Source.Http -> source.copy(quality = quality, title = title)
                            is Streamable.Source.Raw -> source.copy(quality = quality, title = title)
                        }
                    })
                } else loaded
            }
            if (media.isEmpty() && firstFailure != null) throw firstFailure!!
            if (firstFailure != null && media.isNotEmpty()) {
                count("media ${provider.id} partial recovery")
                trace("sources PARTIAL_RECOVERY provider=${provider.id} successfulServers=${media.size}")
            }
            if (media.size == 1) return media.single()
            val servers = media.map { it as? Streamable.Media.Server
                ?: error("Combine: '${provider.name}' returned a non-audio server") }
            require(servers.none { it.merged }) { "Combine: cannot combine merged sources from '${provider.name}'" }
            return Streamable.Media.Server(servers.flatMap { it.sources }, merged = false)
        } finally {
            trace("sources END provider=${provider.id} elapsedMs=${(System.nanoTime() - started) / 1000000}")
        }
    }

    private val isCoreStream: (Streamable) -> Boolean = { stream ->
        stream.id.startsWith("nalivy-stream:") || stream.extras.containsKey("nc_title")
    }

    // Nalivy Core reads ISRC, album and duration from the stream extras. Handing them over
    // lets Core match the exact recording, and lets a probe ask for a short FLAC-only race.
    private fun enrichForProvider(
        stream: Streamable, metadata: Track?, budgetMs: Long? = null, losslessOnly: Boolean = false
    ): Streamable {
        if (!isCoreStream(stream)) return stream
        val extras = stream.extras.toMutableMap()
        metadata?.isrc?.takeIf { it.isNotBlank() && extras["nc_isrc"].isNullOrBlank() }?.let { extras["nc_isrc"] = it }
        metadata?.album?.title?.takeIf { it.isNotBlank() && extras["nc_album"].isNullOrBlank() }?.let { extras["nc_album"] = it }
        metadata?.duration?.takeIf { it > 0 && extras["nc_durationMs"].isNullOrBlank() }?.let { extras["nc_durationMs"] = it.toString() }
        if (budgetMs != null) extras["nc_budget_ms"] = budgetMs.toString()
        if (losslessOnly) extras["nc_lossless_only"] = "true"
        // This extension runs its own quality-first pass: tell Core to skip its second HQ probe.
        extras["nc_quality_first"] = "false"
        return stream.copy(extras = extras)
    }

    private fun unwrapStream(stream: Streamable): Streamable = stream.extras[ORIGINAL_STREAM]?.let {
        Json.decodeFromString<Streamable>(it)
    } ?: stream.copy(extras = stream.extras - STREAM_EXT_ID)

    private fun wrapStreams(loaded: Track, metadata: Track, extensionId: String, providerName: String): Track {
        val matchData = Json.encodeToString(Track(metadata.id, metadata.title, artists = metadata.artists, duration = metadata.duration, isrc = metadata.isrc, album = metadata.album))
        return loaded.copy(streamables = loaded.streamables.map { stream ->
            stream.copy(
                title = providerName + (stream.title?.takeIf { it.isNotBlank() }?.let { " ☆ $it" } ?: ""),
                extras = stream.extras + mapOf(
                STREAM_EXT_ID to extensionId,
                ORIGINAL_STREAM to Json.encodeToString(stream),
                MATCH_TRACK to matchData
            ))
        })
    }

    override suspend fun loadFeed(track: Track): Feed<Shelf>? {
        if (isPodcastTrack(track)) return loadEpisodeQueueFeed(track)
        return getMetadataExtensionOrNull()?.clientOrNull<TrackClient>()?.loadFeed(track)
    }

    // Register waiters before suspending so cancellation cannot orphan a lock.
    private suspend fun <T> coordinated(key: SearchKey, classic: Boolean, block: suspend () -> T): T {
        val gate = synchronized(searchGates) {
            searchGates.getOrPut(key) { SearchGate() }.also { it.users++ }
        }
        try {
            val start = System.nanoTime()
            val busy = !gate.mutex.tryLock()
            if (busy) {
                count("search cache gate waits")
                gate.mutex.lock()
            }
            try {
                if (busy) trace("search CACHE_WAIT provider=${key.provider.id} elapsedMs=${(System.nanoTime() - start) / 1_000_000}")
                if (!classic) return block()
                // A duplicate waiting on its key must never occupy a Classic slot.
                val queued = System.nanoTime()
                classicSearchSlots.acquire()
                return try {
                    trace("classic SLOT_WAIT provider=${key.provider.id} elapsedMs=${(System.nanoTime() - queued) / 1_000_000}")
                    block()
                } finally {
                    classicSearchSlots.release()
                }
            } finally {
                gate.mutex.unlock()
            }
        } finally {
            synchronized(searchGates) {
                gate.users--
                if (gate.users == 0) searchGates.remove(key)
            }
        }
    }

    private suspend fun searchWithCache(metaTrack: Track, streamExt: MusicExtension, isDownload: Boolean,
        diagnostics: MutableList<String>?, deadline: Long, key: SearchKey, deferred: Boolean = false): Track? {
        kotlinx.coroutines.currentCoroutineContext().ensureActive()
        val entry = synchronized(searchCache) {
            val found = searchCache[key]
            if (found != null && System.nanoTime() - found.created >= 300_000_000_000L) {
                searchCache.remove(key)
                null
            } else found
        }
        if (entry != null) {
            val loaded = tryProvider { streamExt.client<TrackClient>().loadTrack(entry.candidate, isDownload) }
            kotlinx.coroutines.currentCoroutineContext().ensureActive()
            if (loaded != null && loaded.servers.isNotEmpty() && loaded.id == entry.candidate.id && matches(entry.candidate, metaTrack, streamExt.id)) {
                count("search cache hits")
                trace("search CACHE_HIT provider=${streamExt.id}")
                return wrapStreams(loaded, metaTrack, streamExt.id, streamExt.name)
            }
            synchronized(searchCache) { searchCache.remove(key) }
            count("search cache invalidations")
        }
        count("search cache misses")
        val result = findTrackInternal(metaTrack, streamExt, isDownload, diagnostics, deadline, deferred) { matched ->
            rememberAlias(metaTrack, matched)
            // Cache the validated search identity, not rewritten provider metadata.
            val candidate = Track(matched.id, matched.title,
                artists = matched.artists.map { Artist(it.id, it.name) }, duration = matched.duration, isrc = matched.isrc)
            synchronized(searchCache) {
                searchCache[key] = SearchEntry(candidate, System.nanoTime())
                if (searchCache.size > 128) {
                    val iterator = searchCache.entries.iterator()
                    iterator.next()
                    iterator.remove()
                    count("search cache evictions")
                }
            }
            count("search cache stores")
            trace("search CACHE_STORE_VALIDATED provider=${streamExt.id}")
        }
        kotlinx.coroutines.currentCoroutineContext().ensureActive()
        return result
    }

    internal open fun discoveryTimeNanos(): Long = System.nanoTime()

    private suspend fun findTrackInStreamExtension(metaTrack: Track, streamExt: MusicExtension, isDownload: Boolean, diagnostics: MutableList<String>? = null, deferred: Boolean = false, classic: Boolean = false, budgetMs: Long? = null, discoveryMsOverride: Long? = null): Track? {
        // The metadata provider is also the audio provider: reuse its native streams.
        // The track from the link already has playable streams; a new search can pick another stream.
        if (!deferred && streamExt.id == getMetadataExtensionOrNull()?.id && metaTrack.servers.isNotEmpty()) {
            count("native stream reuse provider=${streamExt.id}")
            trace("search NATIVE_REUSE provider=${streamExt.id} servers=${metaTrack.servers.size}")
            diagnostics?.let { list -> synchronized(list) { list.add("[${streamExt.name}] Reused native metadata streams") } }
            return wrapStreams(metaTrack.copy(streamables = metaTrack.servers), metaTrack, streamExt.id, streamExt.name)
        }
        val key = SearchKey(streamExt, settings.getString(KEY_METADATA_EXT), metaTrack.id, normalize(cleanTitle(metaTrack.title)),
            metaTrack.artists.map { normalize(it.name) }.sorted(), metaTrack.duration.toString(),
            metaTrack.isrc.orEmpty().replace("-", "").trim().uppercase(Locale.ROOT), isDownload)
        if (!classic) return timedSearch(metaTrack, streamExt, isDownload, diagnostics, deferred, key, coordinatedAlready = false, budgetMs = budgetMs, discoveryMsOverride = discoveryMsOverride)
        return coordinated(key, classic) {
            timedSearch(metaTrack, streamExt, isDownload, diagnostics, deferred, key, budgetMs = budgetMs, discoveryMsOverride = discoveryMsOverride)
        }
    }

    private suspend fun timedSearch(metaTrack: Track, streamExt: MusicExtension, isDownload: Boolean,
        diagnostics: MutableList<String>?, deferred: Boolean, key: SearchKey, coordinatedAlready: Boolean = true,
        budgetMs: Long? = null, discoveryMsOverride: Long? = null): Track? = observe("search ${streamExt.id}") {
        val started = System.nanoTime()
        try {
            val budget = budgetMs ?: if (deferred) DEFERRED_SEARCH_TIMEOUT_MS else SEARCH_TIMEOUT_MS
            // Echo Fluid may cancel the entire manual switch at six seconds.
            // Stop starting speculative work early, but allow an active match to finish.
            val discoveryMs = discoveryMsOverride ?: if (deferred && !isDownload) DEFERRED_DISCOVERY_MS else budget
            val deadline = discoveryTimeNanos() + discoveryMs * 1_000_000L
            trace("search BUDGET provider=${streamExt.id} deferred=$deferred timeoutMs=$budget discoveryMs=$discoveryMs")
            kotlinx.coroutines.withTimeout(budget) {
                if (coordinatedAlready) searchWithCache(metaTrack, streamExt, isDownload, diagnostics, deadline, key, deferred)
                else coordinated(key, false) {
                    searchWithCache(metaTrack, streamExt, isDownload, diagnostics, deadline, key, deferred)
                }
            }.also {
                kotlinx.coroutines.currentCoroutineContext().ensureActive()
                count("search ${streamExt.id} ${if (it == null) "unresolved" else "found"}")
                trace("search RESULT provider=${streamExt.id} found=${it != null}")
            }
        } catch (error: kotlinx.coroutines.TimeoutCancellationException) {
            // An inner timeout leaves this coroutine active; a parent timeout does not.
            if (!kotlinx.coroutines.currentCoroutineContext().isActive) {
                count("search ${streamExt.id} external timeout")
                trace("search EXTERNAL_TIMEOUT provider=${streamExt.id} elapsedMs=${(System.nanoTime() - started) / 1000000}")
                throw error
            }
            count("search ${streamExt.id} provider timeout")
            trace("search PROVIDER_TIMEOUT provider=${streamExt.id} elapsedMs=${(System.nanoTime() - started) / 1000000}")
            diagnostics?.add("[${streamExt.name}] Provider search timed out")
            null
        }
    }

    private suspend fun findTrackInternal(metaTrack: Track, streamExt: MusicExtension, isDownload: Boolean, diagnostics: MutableList<String>?, deadline: Long, deferred: Boolean, onMatch: (Track) -> Unit): Track? = tryProvider {
        fun note(message: String) { diagnostics?.let { synchronized(it) { it.add("[${streamExt.name}] $message") } } }
        note("Starting provider search")
        suspend fun <T> diagnose(operation: String, block: suspend () -> T): T? {
            return try {
                val started = System.nanoTime()
                trace("search PHASE_START provider=${streamExt.id} phase=$operation")
                try { block() } finally {
                    trace("search PHASE_END provider=${streamExt.id} phase=$operation elapsedMs=${(System.nanoTime() - started) / 1000000}")
                }
            } catch (error: CancellationException) {
                throw error
            } catch (error: Exception) {
                generateSequence(error as Throwable?) { it.cause }.take(8)
                    .filterIsInstance<CancellationException>().firstOrNull()?.let { throw it }
                val chain = generateSequence(error as Throwable?) { it.cause }
                    .take(4)
                    .joinToString(" <- ") { cause ->
                        val type = cause.javaClass.simpleName.ifBlank { cause.javaClass.name }
                        val detail = cause.message?.replace(Regex("\\s+"), " ")?.take(160) ?: "(no message)"
                        "$type: $detail"
                    }
                note("$operation FAILED: $chain")
                null
            }
        }
        val searchClient = streamExt.client<SearchFeedClient>()
        val trackClient = streamExt.client<TrackClient>()
        val artistName = metaTrack.artists.firstOrNull()?.name.orEmpty()
        val title = cleanTitle(metaTrack.title)
        val albumTitle = metaTrack.album?.title.orEmpty()
        val allowAlias = !streamExt.id.equals("soundcloud", true)
        val aliasEligible = allowAlias && validIsrc(metaTrack.isrc)
        val localized = allowAlias && eastAsian.containsMatchIn(title) && validIsrc(metaTrack.isrc)
        val localizedDiscovery = allowAlias && (eastAsian.containsMatchIn(title) || eastAsian.containsMatchIn(artistName))
        var alias = if (aliasEligible) verifiedAlias(metaTrack, streamExt.id) else null
        val baseTitle = if (allowAlias && eastAsian.containsMatchIn(title)) themeBase(title) else title
        val shortQuery = baseTitle.takeIf { it != title }.orEmpty()
        val latinArtist = if (allowAlias) bilingualName(artistName) else null
        // A Latin fragment is for discovery only. Always verify the complete name.
        val simplified = if (allowAlias && han.containsMatchIn(title))
            converted(simplifier, title)?.takeIf { it != title }.orEmpty() else ""
        val tail = if (localizedDiscovery)
            Regex("""[a-z]([A-Z]{4,})$""").find(artistName)?.groupValues?.get(1) else null
        val simpleAlbum = if (localizedDiscovery && han.containsMatchIn(albumTitle))
            converted(simplifier, albumTitle)?.takeIf { it != albumTitle }.orEmpty() else ""
        val splitArtist = tail?.let { artistName.dropLast(it.length).trim() + " " + it }
        if (localizedDiscovery) trace("search LOCALIZED_DISCOVERY provider=${streamExt.id} romanizer=${romanizer != null} simplifier=${simplifier != null}")
        val queries = listOf(
            alias?.let { "$it $artistName" }.orEmpty(),
            if (shortQuery.isNotEmpty()) "$shortQuery $artistName" else "",
            if (shortQuery.isNotEmpty()) simplified else "",
            tail?.let { "$baseTitle $it" }.orEmpty(),
            latinArtist?.let { "$baseTitle $it" }.orEmpty(),
            simpleAlbum,
            splitArtist?.let { "$baseTitle $it" }.orEmpty(),
            "$title $artistName",
            shortQuery,
            if (localized) artistName else "",
            if (shortQuery.isEmpty() && simplified.isNotEmpty()) "$simplified $artistName" else "",
            title,
            "$albumTitle $artistName",
            albumTitle,
            title.substringBeforeLast(" - ", title),
            tail.orEmpty(),
            artistName
        ).map { it.trim() }.filter { it.isNotEmpty() }.distinct().distinctBy { normalize(it) }
        val seenTracks = mutableSetOf<String>()
        val tried = mutableSetOf<String>()
        val checkedCandidates = mutableSetOf<String>()
        val rejectedFingerprints = mutableSetOf<String>()
        fun fingerprintOf(candidate: Track) =
            listOf(candidate.id, candidate.title, candidate.artists.map { it.name }, candidate.duration, candidate.isrc).toString()
        val albums = linkedMapOf<String, Pair<Int, Album>>()
        val wantedAlbum = normalize(albumTitle)
        val wantedTitle = normalize(title)
        val wantedArtists = metaTrack.artists.map { normalize(it.name) }.filter { it.isNotBlank() }.toSet()
        val nativeArtistAliases = linkedSetOf<String>()
        val seenArtistSpellings = mutableSetOf<String>()
        val triedArtistAliases = mutableSetOf<String>()
        var aliasSearches = 0

        // Collect a complete, verified alternate spelling from the provider itself.
        // These names are used only for discovery, never to override the matcher.
        fun collectArtistAlias(artist: Artist) {
            if (!localizedDiscovery || nativeArtistAliases.size >= 2 || artist.name.length > 80) return
            val alternate = normalize(artist.name)
            if (alternate.isBlank() || alternate == normalize(artistName)) return
            if (seenArtistSpellings.size >= 256 || !seenArtistSpellings.add(alternate)) return
            if (nativeArtistAliases.any { normalize(it) == alternate }) return
            if (!localizedArtistEquivalent(artistName, artist.name)) return
            if (nativeArtistAliases.add(artist.name)) {
                count("search localized artist aliases")
                trace("search LOCALIZED_ARTIST_ALIAS provider=${streamExt.id} count=${nativeArtistAliases.size}")
            }
        }

        fun collectAlbum(album: Album) {
            val name = normalize(album.title)
            val score = when {
                name.isBlank() -> return
                name == wantedAlbum -> 4
                localizedDiscovery && wantedAlbum.isNotBlank() &&
                    simplifiedEquivalent(album.title, albumTitle) -> 4
                name == wantedTitle -> 3
                localizedDiscovery && simplifiedEquivalent(album.title, title) -> 3
                wantedAlbum.length >= 5 && (name.startsWith("$wantedAlbum ") ||
                    (name.length >= 5 && wantedAlbum.startsWith("$name "))) -> 2
                album.artists.any { normalize(it.name) in wantedArtists ||
                    (localizedDiscovery && localizedArtistEquivalent(artistName, it.name)) } -> 1
                else -> 0
            }
            if ((albums[album.id]?.first ?: -1) >= score) return
            albums[album.id] = score to album
            if (albums.size > 8) {
                val lowest = albums.values.minOf { it.first }
                albums.remove(albums.entries.last { it.value.first == lowest }.key)
            }
        }

        suspend fun canExplore(): Boolean {
            kotlinx.coroutines.currentCoroutineContext().ensureActive()
            if (discoveryTimeNanos() - deadline < 0) return true
            trace("search DISCOVERY_LIMIT provider=${streamExt.id}")
            count("search ${streamExt.id} discovery limit")
            return false
        }

        fun rankedMatches(tracks: List<Track>, phase: String): List<Track> {
            val reasons = mutableMapOf<String, Int>()
            val accepted = tracks.filterIndexed { index, candidate ->
                if (isPodcastTrack(candidate)) {
                    count("matching podcast candidates skipped")
                    return@filterIndexed false
                }
                val reason = matchRejection(candidate, metaTrack, allowTitleVariant = allowAlias, alias = alias) { difference ->
                    val event = if (difference.startsWith("localizedCredit")) "LOCALIZED_MATCH" else "ISRC_TITLE"
                    trace("search $event provider=${streamExt.id} phase=$phase candidate=${index + 1} $difference")
                } ?: return@filterIndexed true
                count("matching rejected $reason")
                rejectedFingerprints.add(fingerprintOf(candidate))
                reasons[reason] = (reasons[reason] ?: 0) + 1
                if (reasons[reason] == 1) {
                    val code = when {
                        candidate.isrc.isNullOrBlank() || metaTrack.isrc.isNullOrBlank() -> "missing"
                        sameIsrc(candidate, metaTrack) -> "same"
                        else -> "differentOrInvalid"
                    }
                    val detail = "title='${candidate.title.replace(Regex("[\\r\\n]"), " ").take(80)}' " +
                        "artists=${candidate.artists.joinToString("|") { it.name.replace(Regex("[\\r\\n]"), " ").take(40) }} " +
                        "duration=${candidate.duration ?: -1}"
                    trace("search REJECT provider=${streamExt.id} phase=$phase candidate=${index + 1} reason=$reason isrc=$code $detail")
                }
                false
            }
            if (reasons.isNotEmpty()) trace("search REJECTIONS provider=${streamExt.id} phase=$phase counts=$reasons")
            // Best candidate first: same ISRC, then exact title, then the closest duration.
            val exactTitle = normalize(cleanTitle(metaTrack.title))
            val wantedMs = metaTrack.duration
            return accepted.sortedWith(
                compareByDescending<Track> { sameIsrc(it, metaTrack) }
                    .thenByDescending { normalize(cleanTitle(it.title)) == exactTitle }
                    .thenBy { candidate ->
                        val a = candidate.duration
                        if (wantedMs != null && a != null && wantedMs > 0 && a > 0) kotlin.math.abs(a - wantedMs) else Long.MAX_VALUE
                    }
            )
        }

        suspend fun direct(queryIndex: Int, query: String): Track? {
            if (!tried.add(query)) return null
            val label = if (queryIndex < 0) "alias" else "${queryIndex + 1}/${queries.size}"
            note("Query $label: $query")
            trace("search QUERY provider=${streamExt.id} index=$label")
            val feed = diagnose("Search feed") { searchClient.loadSearchFeed(query) }
            if (feed == null) {
                note("Search feed unavailable")
                return null
            }
            note("Search feed received")
            val tabs = (listOf(null) + feed.notSortTabs).distinct().filter {
                it?.id?.uppercase(Locale.ROOT) !in setOf("PLAYLIST", "PLAYLISTS", "ARTIST", "ARTISTS", "EPISODE", "EPISODES", "SHOW", "SHOWS", "PODCAST", "PODCASTS")
            }
            val orderedTabs = if (streamExt.id == "Youtube_music") tabs.sortedBy { tab ->
                when (tab?.id?.uppercase(Locale.ROOT)) {
                    "SONG", "SONGS", "TRACK", "TRACKS" -> 0
                    null -> 1
                    "ALL" -> 2
                    "VIDEO", "VIDEOS" -> 3
                    else -> 4
                }
            } else tabs
            note("Search tabs: total=${tabs.size}, notSort=${feed.notSortTabs.size}, regular=${feed.tabs.size}")


            // Prefer direct track matches before attempting album-based resolution.
            for (tab in orderedTabs) {
                if (!canExplore()) return null
                note("Opening tab: ${tab?.toString()?.take(100) ?: "default"}")
                val paged = diagnose("Open tab ${tab?.id ?: "default"}") { feed.getPagedData(tab).pagedData }
                if (paged == null) {
                    note("Unable to open tab")
                    continue
                }
                var cursor: String? = null
                val visitedCursors = mutableSetOf<String>()
                for (pageNumber in 0 until 3) {
                    if (!canExplore()) return null
                    val page = diagnose("Load page ${pageNumber + 1} of ${tab?.id ?: "default"}") { paged.loadPage(cursor) }
                    if (page == null) {
                        note("Unable to load page ${pageNumber + 1}")
                        break
                    }
                    note("Page ${pageNumber + 1}: shelves=${page.data.size}, types=" +
                        page.data.groupingBy { it.javaClass.simpleName }.eachCount().entries
                            .joinToString(",") { "${it.key}:${it.value}" }.take(240))

                    val media = page.data.flatMap { shelf ->
                        when (shelf) {
                            is Shelf.Item -> listOf(shelf.media)
                            is Shelf.Lists.Tracks -> shelf.list
                            is Shelf.Lists.Items -> shelf.list
                            else -> emptyList()
                        }
                    }
                    if (localizedDiscovery) {
                        media.filterIsInstance<Artist>().forEach(::collectArtistAlias)
                        media.filterIsInstance<Track>().forEach { it.artists.forEach(::collectArtistAlias) }
                        media.filterIsInstance<Album>().forEach { it.artists.forEach(::collectArtistAlias) }
                    }
                    media.filterIsInstance<Album>().forEach { album ->
                        collectAlbum(album)
                    }
                    if (diagnostics != null) {
                        note("Media types: " + media.groupingBy { it.javaClass.simpleName }
                            .eachCount().entries.joinToString(",") { "${it.key}:${it.value}" }.take(180))
                    }
                    val candidates = media.filterIsInstance<Track>().filter { candidate ->
                        val fingerprint = fingerprintOf(candidate)
                        val fresh = checkedCandidates.add(fingerprint)
                        if (!fresh) count("search duplicate candidates")
                        // Re-check a duplicate only when a new alias became available.
                        if (!fresh && fingerprint in rejectedFingerprints) {
                            count("search duplicate candidates skipped")
                            return@filter false
                        }
                        true
                    }
                    val matchedCandidates = rankedMatches(candidates, "query$label/${tab?.id ?: "default"}")
                    trace("search CANDIDATES provider=${streamExt.id} tab=${tab?.id ?: "default"} count=${candidates.size} matched=${matchedCandidates.size}")
                    for (candidate in matchedCandidates) {
                        if (!seenTracks.add(candidate.id)) continue
                        val loaded = diagnose("Load candidate track") { trackClient.loadTrack(candidate, isDownload) }
                        trace("search CANDIDATE_LOADED provider=${streamExt.id} servers=${loaded?.servers?.size ?: 0}")
                        note("Loaded ${candidate.title}: servers=${loaded?.servers?.size ?: 0}, streamables=${loaded?.streamables?.size ?: 0}")
                        if (loaded != null && loaded.servers.isNotEmpty()) {
                            kotlinx.coroutines.currentCoroutineContext().ensureActive()
                            if (loaded.id == candidate.id) onMatch(candidate)
                            else count("search cache identity changed")
                            return wrapStreams(loaded, metaTrack, streamExt.id, streamExt.name)
                        }
                    }
                    val next = page.continuation ?: break
                    if (!visitedCursors.add(next)) break
                    cursor = next
                }
            }
            return null
        }

        val seenAlbums = mutableSetOf<String>()
        suspend fun fallback(minimum: Int, limit: Int): Track? {
            // Deferred searches are short: keep the final seconds for direct queries.
            if (deferred && discoveryTimeNanos() > deadline - 2_000_000_000L) {
                count("search deferred album skipped")
                trace("search DEFERRED_ALBUM_SKIPPED provider=${streamExt.id}")
                return null
            }
            val albumClient = streamExt.clientOrNull<AlbumClient>() ?: return null
            val ranked = albums.values.sortedByDescending { it.first }
            for ((score, album) in ranked) {
                if (score < minimum || seenAlbums.size >= limit) break
                if (!seenAlbums.add(album.id)) continue
                if (!canExplore()) return null
                trace("search ALBUM provider=${streamExt.id} rank=$score attempt=${seenAlbums.size}")
                note("Opening album: ${album.title.take(90)}")
                val loadedAlbum = diagnose("Load album") { albumClient.loadAlbum(album) }
                if (loadedAlbum == null) {
                    note("Unable to load album")
                    continue
                }
                val trackFeed = diagnose("Load album tracks") { albumClient.loadTracks(loadedAlbum) }
                if (trackFeed == null) {
                    note("Album tracks unavailable")
                    continue
                }
                val albumTabs = (listOf(null) + trackFeed.notSortTabs).distinct()
                for (tab in albumTabs) {
                    val paged = diagnose("Open album track tab") { trackFeed.getPagedData(tab).pagedData } ?: continue
                    var cursor: String? = null
                    val visitedCursors = mutableSetOf<String>()
                    for (pageNumber in 0 until 3) {
                        if (!canExplore()) return null
                        val page = diagnose("Load album track page") { paged.loadPage(cursor) } ?: break
                        // Album track lists can omit the artist when the whole album has one artist.
                        val albumArtists = loadedAlbum.artists
                        val pageTracks = if (albumArtists.isEmpty()) page.data else page.data.map { candidate ->
                            if (candidate.artists.isEmpty()) candidate.copy(artists = albumArtists) else candidate
                        }
                        val matches = rankedMatches(pageTracks, "album")
                        note("Album page ${pageNumber + 1}: tracks=${page.data.size}, matched=${matches.size}")
                        for (candidate in matches) {
                            if (!seenTracks.add(candidate.id)) continue
                            val loaded = diagnose("Load album candidate track") { trackClient.loadTrack(candidate, isDownload) }
                            note("Album track ${candidate.title}: servers=${loaded?.servers?.size ?: 0}, streamables=${loaded?.streamables?.size ?: 0}")
                            if (loaded != null && loaded.servers.isNotEmpty()) {
                                kotlinx.coroutines.currentCoroutineContext().ensureActive()
                                if (loaded.id == candidate.id) onMatch(candidate)
                                else count("search cache identity changed")
                                return wrapStreams(loaded, metaTrack, streamExt.id, streamExt.name)
                            }
                        }
                        val next = page.continuation ?: break
                        if (!visitedCursors.add(next)) break
                        cursor = next
                    }
                }
            }
            return null
        }

        // Search the provider's spelling immediately rather than exhausting the generic
        // queries first; keep the same overall timeout and cap added searches.
        suspend fun tryArtistAliases(): Track? {
            for (nativeName in nativeArtistAliases.toList()) {
                if (!triedArtistAliases.add(nativeName)) continue
                val variants = listOf(
                    "$baseTitle $nativeName",
                    if (simplified.isNotEmpty()) "$simplified $nativeName" else ""
                ).filter { it.isNotBlank() }.distinct()
                for (query in variants) {
                    if (query in tried) continue
                    if (aliasSearches >= 2 || !canExplore()) return null
                    aliasSearches++
                    trace("search LOCALIZED_ARTIST_QUERY provider=${streamExt.id} attempt=$aliasSearches")
                    direct(-1, query)?.let { return it }
                    fallback(minimum = 4, limit = 1)?.let { return it }
                }
            }
            return null
        }

        // A concurrent provider may have verified a title while this search was running.
        suspend fun tryNewAlias(): Track? {
            if (!aliasEligible || alias != null) return null
            val learned = verifiedAlias(metaTrack, streamExt.id) ?: return null
            if (!canExplore()) return null
            alias = learned
            checkedCandidates.clear()
            rejectedFingerprints.clear()
            trace("search ALIAS_SHARED provider=${streamExt.id}")
            return direct(-1, "$learned $artistName".trim())
        }
        if (alias != null) trace("search ALIAS_QUERY provider=${streamExt.id}")

        for (index in queries.indices) {
            if (!canExplore()) return@tryProvider null
            tryNewAlias()?.let { return@tryProvider it }
            direct(index, queries[index])?.let { return@tryProvider it }
            if (localizedDiscovery) {
                tryArtistAliases()?.let { return@tryProvider it }
                fallback(minimum = 4, limit = 1)?.let { return@tryProvider it }
            }
            if (index == 1) fallback(minimum = 3, limit = 1)?.let { return@tryProvider it }
        }
        tryNewAlias()?.let { return@tryProvider it }
        fallback(minimum = 0, limit = 8)?.let { return@tryProvider it }
        tryNewAlias()?.let { return@tryProvider it }
        note("No playable match found after ${queries.size} search strategies")
        null
    }

    private val isrcPattern = Regex("[A-Z]{2}[A-Z0-9]{3}[0-9]{7}")
    private fun code(value: String?) = value.orEmpty().replace("-", "").trim().uppercase(Locale.ROOT)
    private fun validIsrc(value: String?) = isrcPattern.matches(code(value))
    private fun sameIsrc(candidate: Track, wanted: Track): Boolean =
        validIsrc(wanted.isrc) && code(wanted.isrc) == code(candidate.isrc)

    // Detect script changes without guessing kanji readings or translating titles.
    private val eastAsian = Regex("[\\u3040-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff\\u1100-\\u11ff\\u3130-\\u318f\\uac00-\\ud7af\\uff66-\\uff9f]")
    private val localizedEdition = Regex("""リミックス|ライブ|ライヴ|カバー|アコースティック|インスト|バージョン|伴奏|现场|現場|翻唱|混音|重制|重製|라이브|리믹스|커버|버전|어쿠스틱|\b(?:tv size|short ver|ver|sped up|alternate|re recording)\b""", RegexOption.IGNORE_CASE)

    private fun differentScripts(a: String, b: String): Boolean =
        eastAsian.containsMatchIn(a) != eastAsian.containsMatchIn(b) &&
            a.any { it.isLetter() } && b.any { it.isLetter() }

    // Only consult fresh, identity-validated entries for this exact metadata track.
    // A provider with missing ISRC can consume an alias but cannot teach one.
    private fun verifiedAlias(wanted: Track, provider: String): String? {
        if (provider.equals("soundcloud", true) || !validIsrc(wanted.isrc)) return null
        val source = settings.getString(KEY_METADATA_EXT)
        val now = System.nanoTime()
        val fresh = { created: Long -> now - created < 300_000_000_000L }
        val stored = synchronized(aliasCache) {
            val key = AliasKey(source, wanted.id)
            val entry = aliasCache[key]
            if (entry != null && !fresh(entry.created)) {
                aliasCache.remove(key)
                emptyList()
            } else listOfNotNull(entry?.candidate)
        }
        val entries = synchronized(searchCache) {
            searchCache.filter { (key, entry) ->
                key.metadataProvider == source && key.id == wanted.id &&
                    !key.provider.id.equals("soundcloud", true) && fresh(entry.created)
            }.values.map { it.candidate }
        }
        return (stored + entries).filter { sameIsrc(it, wanted) && differentScripts(it.title, wanted.title) &&
            matchRejection(it, wanted) == null }
            .map { cleanTitle(it.title) }.filter { normalize(it).isNotBlank() }
            .distinctBy { normalize(it) }.singleOrNull()
    }

    // Share an ISRC-verified alternate-script title from one provider with the others.
    private fun rememberAlias(wanted: Track, candidate: Track) {
        if (!validIsrc(wanted.isrc) || !sameIsrc(candidate, wanted)) return
        if (!differentScripts(candidate.title, wanted.title)) return
        val learned = cleanTitle(candidate.title)
        if (normalize(learned).isNotBlank() && matchRejection(candidate, wanted) == null) {
            val key = AliasKey(settings.getString(KEY_METADATA_EXT), wanted.id)
            synchronized(aliasCache) {
                aliasCache[key] = AliasEntry(
                    Track(candidate.id, learned, artists = candidate.artists.map { Artist(it.id, it.name) },
                        duration = candidate.duration, isrc = candidate.isrc), System.nanoTime())
                if (aliasCache.size > 32) {
                    aliasCache.entries.minByOrNull { it.value.created }?.key?.let { aliasCache.remove(it) }
                }
            }
            count("search alias shared")
        }
    }

    // The provider can expose the alias alone or together with the original title.
    private fun aliasTitleMatches(alias: String?, actualTitle: String, wantedTitle: String): Boolean {
        if (alias == null) return false
        val expected = normalize(alias)
        if (expected.isBlank()) return false
        if (actualTitle == expected) return true
        val actual = actualTitle.replace(" ", "")
        val aliasCompact = expected.replace(" ", "")
        val wantedCompact = wantedTitle.replace(" ", "")
        return actual == aliasCompact + wantedCompact || actual == wantedCompact + aliasCompact
    }

    // Some providers label an unidentified artist as "Unknown" instead of leaving it blank.
    private val placeholderArtists = setOf(
        "unknown", "unknown artist", "unknown artists", "no artist",
        "artista sconosciuto", "artiste inconnu", "artista desconocido", "unbekannter kunstler"
    )
    private fun placeholderArtist(name: String) = normalize(name) in placeholderArtists

    // A bare native-script artist can differ from the Latin credit of the same act.
    // Accept that only when the metadata ISRC is valid, the candidate has no ISRC,
    // the credits use different scripts, and both durations are within three seconds.
    private fun scriptArtistCompatible(wanted: Track, candidate: Track): Boolean {
        if (!validIsrc(wanted.isrc) || !candidate.isrc.isNullOrBlank()) return false
        val a = wanted.artists.firstOrNull()?.name ?: return false
        val b = candidate.artists.firstOrNull()?.name ?: return false
        if (!differentScripts(a, b)) return false
        val expected = wanted.duration ?: return false
        val actual = candidate.duration ?: return false
        return expected > 0 && actual > 0 && kotlin.math.abs(expected - actual) <= 3000L
    }

    private fun crossArtistCompatible(wanted: Track, candidate: Track): Boolean {
        val a = wanted.artists.firstOrNull()?.name ?: return false
        val b = candidate.artists.firstOrNull()?.name ?: return false
        return normalize(a) == normalize(b) || localizedArtistEquivalent(a, b) ||
            scriptArtistCompatible(wanted, candidate)
    }

    private fun matches(candidate: Track, wanted: Track, provider: String): Boolean =
        matchRejection(candidate, wanted, allowTitleVariant = !provider.equals("soundcloud", true),
            alias = verifiedAlias(wanted, provider)) == null

    // Split explicit collaboration separators before normalization, never substrings.
    private val collaborationSeparator = Regex("\\s+(?:feat\\.?|ft\\.?|with|x)\\s+|\\s*[&,]\\s*", RegexOption.IGNORE_CASE)

    private fun collaborationParts(name: String): Set<String> =
        collaborationSeparator.split(name).map { normalize(it) }.filter { it.isNotEmpty() }.toSet()

    private val creditSuffix = Regex("""\s+(?:feat|featuring|ft|prod by|produced by) .+$""")
    private val protectedEdition = Regex("""\b(?:mix|edit|radio|extended|dub|demo|cover|clean|explicit|version|vip|rework|original|mono|stereo|reprise|deluxe|session)\b""")

    private fun titleCore(title: String) = title.replace(creditSuffix, "").replace(" ", "")

    // Keep the original display title and search it too. Strip only trailing theme credits.
    private val themeCredit = Regex(
        """(?:\s*[(（【\[]\s*|\s+[-–—]\s+)[^()（）【】\[\]\r\n]{0,120}?(?:片[頭头尾]曲|主[題题]歌|主[題题]曲|宣[傳传]曲|插曲|挿入歌|オープニング(?:テーマ)?|エンディング(?:テーマ)?|오프닝|엔딩|주제가|\b(?:opening|ending)\s+(?:theme|song))\s*[)）】\]]?\s*$""",
        RegexOption.IGNORE_CASE
    )

    private fun themeBase(title: String): String {
        val credit = themeCredit.find(title) ?: return title
        val base = title.substring(0, credit.range.first).trim()
        return if (base.count { it.isLetterOrDigit() } >= 2) base else title
    }

    // Only a whole Latin name paired with an East Asian name, in either order.
    private val bilingual = Regex(
        """^(?:([\u3400-\u9fff\u3041-\u3096\u30a1-\u30fa\u30fc\uac00-\ud7a3]+)\s*[(（]?([A-Za-z][A-Za-z0-9 .'-]+)[)）]?|([A-Za-z][A-Za-z0-9 .'-]+?)\s*[(（]?([\u3400-\u9fff\u3041-\u3096\u30a1-\u30fa\u30fc\uac00-\ud7a3]+)[)）]?)$"""
    )

    private fun bilingualName(name: String): String? {
        if (!eastAsian.containsMatchIn(name)) return null
        val parts = bilingual.matchEntire(name.trim())?.groupValues ?: return null
        return parts[2].ifBlank { parts[3] }.trim().takeIf { it.count(Char::isLetter) >= 4 }
    }

    // Android provides ICU from API 29. JVM tests use ICU4J. On older devices
    // retain the original search and matching rules if ICU is unavailable.
    private class ScriptConverter(id: String) {
        private val type = sequenceOf("android.icu", "com.ibm.icu").mapNotNull { prefix ->
            try { Class.forName("$prefix.text.Transliterator") }
            catch (_: ClassNotFoundException) { null }
        }.first()
        private val instance = type.getMethod("getInstance", String::class.java).invoke(null, id)
        private val convert = type.getMethod("transliterate", String::class.java)
        @Synchronized fun apply(text: String): String = convert.invoke(instance, text) as String
    }

    private fun converter(id: String) = lazy {
        try { ScriptConverter(id) } catch (_: Exception) { null } catch (_: LinkageError) { null }
    }

    private val romanizer by converter("Han-Latin")
    private val simplifier by converter("Traditional-Simplified")
    private val han = Regex("""[\u3400-\u9fff]""")
    private val latinName = Regex("""[a-z][a-z0-9 ]+""")

    private fun converted(engine: ScriptConverter?, value: String): String? =
        try { engine?.apply(value) } catch (_: Exception) { null }

    private fun romanizedArtist(native: String, latin: String): Boolean {
        if (native.length > 80 || !han.containsMatchIn(native)) return false
        val fragment = bilingualName(native)?.let { normalize(it).replace(" ", "") } ?: return false
        val expected = normalize(latin)
        if (!latinName.matches(expected) || expected.count(Char::isLetter) < 6) return false
        val compact = expected.replace(" ", "")
        if (!compact.startsWith(fragment) && !compact.endsWith(fragment)) return false
        val full = converted(romanizer, native) ?: return false
        return normalize(full).replace(" ", "") == compact
    }

    private fun localizedArtistEquivalent(a: String, b: String): Boolean {
        val x = normalize(a)
        val y = normalize(b)
        if (x.isBlank() || y.isBlank()) return false
        return x == y || simplifiedEquivalent(a, b) || bilingualName(a)?.let { normalize(it) } == y ||
            bilingualName(b)?.let { normalize(it) } == x ||
            romanizedArtist(a, b) || romanizedArtist(b, a)
    }

    private fun simplifiedEquivalent(a: String, b: String): Boolean {
        if (!han.containsMatchIn(a) || !han.containsMatchIn(b)) return false
        val x = converted(simplifier, a)?.let { normalize(it) } ?: return false
        val y = converted(simplifier, b)?.let { normalize(it) } ?: return false
        return x.isNotBlank() && x == y
    }

    private fun localizedMatch(candidate: Track, wanted: Track, title: String): Boolean {
        val artist = wanted.artists.firstOrNull()?.name ?: return false
        val other = candidate.artists.firstOrNull()?.name ?: return false
        // Preserve the existing matcher verbatim for pairs with no CJK metadata.
        if (!eastAsian.containsMatchIn(wanted.title) && !eastAsian.containsMatchIn(candidate.title) &&
            !eastAsian.containsMatchIn(artist) && !eastAsian.containsMatchIn(other)) return false
        val expected = wanted.duration ?: return false
        val actual = candidate.duration ?: return false
        if (expected <= 0 || actual <= 0 || kotlin.math.abs(expected - actual) > 3000L) return false
        if (validIsrc(wanted.isrc) && validIsrc(candidate.isrc) && !sameIsrc(candidate, wanted)) return false
        val original = cleanTitle(wanted.title)
        val base = themeBase(original)
        val found = themeBase(title)
        val sameArtist = normalize(artist) == normalize(other)
        val basesEqual = normalize(base) == normalize(found)
        val simplifiedEqual = !basesEqual && simplifiedEquivalent(base, found)
        if (sameArtist && base == original && found == title && !simplifiedEqual) return false
        if (normalize(artist).isBlank() || normalize(base).isBlank() || (!basesEqual && !simplifiedEqual)) return false
        if (!localizedArtistEquivalent(artist, other)) return false
        return listOf(candidate.title, wanted.title).none {
            versionMarkers(it).isNotEmpty() || protectedEdition.containsMatchIn(normalize(it)) ||
                localizedEdition.containsMatchIn(it)
        }
    }

    private fun matchRejection(candidate: Track, wanted: Track, allowTitleVariant: Boolean = true, alias: String? = null, report: ((String) -> Unit)? = null): String? {
        val artists = wanted.artists.map { normalize(it.name) }.filter { it.isNotEmpty() }.toSet()
        var title = cleanTitle(candidate.title)
        val isFile = AUDIO_EXTENSION.containsMatchIn(candidate.title)
        val fileArtist = if (isFile) normalize(title.substringAfterLast(" - ", "")) else ""
        val candidateArtists = candidate.artists.map { normalize(it.name) }.toSet()
        val artistMatches = candidateArtists.any { it in artists } ||
            (candidate.artists.isEmpty() && fileArtist in artists)
        val wantedGroups = wanted.artists.map { collaborationParts(it.name) }
        val candidateGroups = candidate.artists.map { collaborationParts(it.name) }
        val wantedParts = wantedGroups.flatten().toSet()
        val candidateParts = candidateGroups.flatten().toSet()
        // Require a complete group to be covered, not just one fragment of a band name.
        val collaborationMatches = wantedParts.isNotEmpty() && candidateParts.isNotEmpty() &&
            (wantedGroups.any { it.size > 1 && candidateParts.containsAll(it) } ||
                candidateGroups.any { it.size > 1 && wantedParts.containsAll(it) })
        if (allowTitleVariant && !isFile && localizedMatch(candidate, wanted, title)) {
            report?.invoke("localizedCreditOrArtist=true result=accepted")
            return null
        }
        val wantedClean = normalize(cleanTitle(wanted.title))
        val aliasComposite = candidate.isrc.isNullOrBlank() && validIsrc(wanted.isrc) &&
            aliasTitleMatches(alias, normalize(title), wantedClean)
        val crossTitle = allowTitleVariant && (differentScripts(wantedClean, normalize(title)) || aliasComposite)
        val crossArtist = crossTitle && (localizedArtistEquivalent(
            wanted.artists.firstOrNull()?.name.orEmpty(), candidate.artists.firstOrNull()?.name.orEmpty()) ||
            scriptArtistCompatible(wanted, candidate))
        // A bare native-script artist credit can replace the Latin credit of the same act.
        // Accept this only for an exact title with no version labels and a close duration.
        val plainEdition = listOf(candidate.title, wanted.title).none {
            versionMarkers(it).isNotEmpty() || protectedEdition.containsMatchIn(normalize(it)) ||
                localizedEdition.containsMatchIn(it)
        }
        val scriptCredit = allowTitleVariant && !isFile && wantedClean.isNotEmpty() &&
            normalize(title) == wantedClean && plainEdition && scriptArtistCompatible(wanted, candidate)
        // An ISRC-verified alternate title can identify a candidate with no real artist credit.
        // Accept this only for the exact alias title, no candidate ISRC, and a close duration.
        val placeholderCandidate = candidate.artists.isEmpty() || candidate.artists.all { placeholderArtist(it.name) }
        val wantedMs = wanted.duration
        val candidateMs = candidate.duration
        val aliasCredit = allowTitleVariant && !isFile && wantedClean.isNotEmpty() && plainEdition &&
            placeholderCandidate && candidate.isrc.isNullOrBlank() && validIsrc(wanted.isrc) &&
            aliasTitleMatches(alias, normalize(title), wantedClean) &&
            wantedMs != null && candidateMs != null && wantedMs > 0 && candidateMs > 0 &&
            kotlin.math.abs(wantedMs - candidateMs) <= 3000L
        if (artists.isNotEmpty() && !artistMatches && !collaborationMatches && !sameIsrc(candidate, wanted) && !crossArtist && !scriptCredit && !aliasCredit) return "artist"
        if (isFile && fileArtist in artists) title = title.substringBeforeLast(" - ")
        if (versionMarkers(candidate.title) != versionMarkers(wanted.title)) return "version"
        val wantedTitle = normalize(cleanTitle(wanted.title))
        val actualTitle = normalize(title)
        val expected = wanted.duration
        val actual = candidate.duration
        if (wantedTitle.isEmpty()) return "title"
        if (actualTitle != wantedTitle) {
            if (!allowTitleVariant) return "title"
            val cross = differentScripts(wantedTitle, actualTitle)
            val linked = candidate.isrc.isNullOrBlank() && validIsrc(wanted.isrc) &&
                aliasTitleMatches(alias, actualTitle, wantedTitle)
            val crossLike = cross || linked
            if (!linked && !sameIsrc(candidate, wanted)) return "title"
            val delta = if (actual != null && expected != null && actual > 0 && expected > 0)
                kotlin.math.abs(actual - expected) else null
            val reason = when {
                versionMarkers(candidate.title).isNotEmpty() ||
                    protectedEdition.containsMatchIn(normalize(candidate.title)) ||
                    protectedEdition.containsMatchIn(normalize(wanted.title)) -> "version"
                !artistMatches && !collaborationMatches && !crossArtist && !aliasCredit -> "artist"
                delta == null || delta > 3000L -> "duration"
                crossLike && (localizedEdition.containsMatchIn(candidate.title) ||
                    localizedEdition.containsMatchIn(wanted.title)) -> "version"
                crossLike && !crossArtistCompatible(wanted, candidate) && !aliasCredit -> "artist"
                crossLike -> null
                titleCore(wantedTitle).length < 4 || titleCore(wantedTitle) != titleCore(actualTitle) -> "title"
                else -> null
            }
            report?.invoke("crossScript=$cross viaAlias=$linked wantedLength=${wantedTitle.length} actualLength=${actualTitle.length} " +
                "commonPrefix=${wantedTitle.commonPrefixWith(actualTitle).length} deltaMs=$delta result=${reason ?: "accepted"}")
            return reason
        }
        if (expected != null && actual != null && expected > 0 && actual > 0 && !sameIsrc(candidate, wanted)) {
            if (kotlin.math.abs(expected - actual) > maxOf(15000L, expected / 10)) return "duration"
        }
        return null
    }

    private val versionPattern = Regex("""\b(?:remix|live|acoustic|instrumental|slowed|sped\s+up|speed\s+up|nightcore|karaoke|remaster(?:ed)?)\b""")
    private fun versionMarkers(title: String): Set<String> =
        versionPattern.findAll(normalize(title)).map { it.value }.toSet()

    private val officialBracketSuffix = Regex("""\s*[\[(]\s*(?:official audio|official music video|official video|lyric video|lyrics|audio)\s*[\])]\s*$""", RegexOption.IGNORE_CASE)
    private val officialPlainSuffix = Regex("""\s+[-–—]\s+(?:official audio|official music video|official video|lyric video|lyrics|audio)\s*$""", RegexOption.IGNORE_CASE)
    private val productionSuffix = Regex("""\s+[-–—]\s+prod(?:uced)?\.?\s+by\s+.+$""", RegexOption.IGNORE_CASE)
    private val combiningMarks = Regex("\\p{M}+")
    private val apostrophes = Regex("['’]")
    private val wordSeparators = Regex("[^\\p{L}\\p{N}]+")

    private fun cleanTitle(title: String): String = title
        .replace(AUDIO_EXTENSION, "")
        .replace(FEATURE_BRACKETS, "")
        .replace(officialBracketSuffix, "")
        .replace(officialPlainSuffix, "")
        .replace(productionSuffix) { match ->
            if (versionMarkers(match.value).isEmpty()) "" else match.value
        }
        .replace(FEATURE_SUFFIX, "")
        .trim()

    private fun normalize(value: String): String = Normalizer.normalize(value, Normalizer.Form.NFKD)
        .lowercase(Locale.ROOT)
        .replace(combiningMarks, "")
        .replace(apostrophes, "")
        .replace(wordSeparators, " ")
        .trim()

    private suspend fun <T> tryProvider(block: suspend () -> T): T? = try {
        block()
    } catch (error: CancellationException) {
        throw error
    } catch (error: Exception) {
        generateSequence(error as Throwable?) { it.cause }.take(8)
            .filterIsInstance<CancellationException>().firstOrNull()?.let { throw it }
        count("provider operation errors")
        trace("provider operation ERROR type=${error.javaClass.simpleName}")
        null
    }

    // ── Podcasts: storage, shelves and favorites ──────────────────────────────────

    private data class FavoriteEpisode(
        val id: String, val title: String, val show: String, val feed: String,
        val enc: String, val mime: String, val desc: String, val published: String,
        val art: String, val showArt: String, val duration: Long
    )

    private fun followedShows(): List<Show> {
        val raw = runCatching { settings.getString("followed") }.getOrNull().orEmpty()
        if (raw.isBlank()) return emptyList()
        val array = runCatching { Json.parseToJsonElement(raw) as? JsonArray }.getOrNull() ?: return emptyList()
        return array.mapNotNull { item ->
            val obj = item as? JsonObject ?: return@mapNotNull null
            val feed = obj["feed"]?.jsonPrimitive?.contentOrNull.orEmpty()
            if (!feed.startsWith("http")) return@mapNotNull null
            Show(
                feedUrl = feed,
                title = obj["title"]?.jsonPrimitive?.contentOrNull.orEmpty().ifBlank { "Podcast" },
                author = obj["author"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                artwork = obj["art"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                description = obj["desc"]?.jsonPrimitive?.contentOrNull.orEmpty()
            )
        }
    }

    private fun saveFollowed(list: List<Show>) {
        val array = JsonArray(list.distinctBy { it.feedUrl }.map { show ->
            buildJsonObject {
                put("feed", JsonPrimitive(show.feedUrl))
                put("title", JsonPrimitive(show.title))
                put("author", JsonPrimitive(show.author))
                put("art", JsonPrimitive(show.artwork))
                put("desc", JsonPrimitive(show.description.take(1000)))
            }
        })
        runCatching { settings.putString("followed", array.toString()) }
    }

    private fun favoriteEpisodes(): List<FavoriteEpisode> {
        val raw = runCatching { settings.getString("fav_episodes") }.getOrNull().orEmpty()
        if (raw.isBlank()) return emptyList()
        val array = runCatching { Json.parseToJsonElement(raw) as? JsonArray }.getOrNull() ?: return emptyList()
        return array.mapNotNull { item ->
            val obj = item as? JsonObject ?: return@mapNotNull null
            val id = obj["id"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val feed = obj["feed"]?.jsonPrimitive?.contentOrNull.orEmpty()
            if (id.isBlank() || !feed.startsWith("http")) return@mapNotNull null
            FavoriteEpisode(
                id = id,
                title = obj["title"]?.jsonPrimitive?.contentOrNull.orEmpty().ifBlank { "Episode" },
                show = obj["show"]?.jsonPrimitive?.contentOrNull.orEmpty().ifBlank { "Podcast" },
                feed = feed,
                enc = obj["enc"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                mime = obj["mime"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                desc = obj["desc"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                published = obj["published"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                art = obj["art"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                showArt = obj["showArt"]?.jsonPrimitive?.contentOrNull.orEmpty(),
                duration = obj["duration"]?.jsonPrimitive?.contentOrNull?.toLongOrNull() ?: 0L
            )
        }
    }

    private fun saveFavorites(list: List<FavoriteEpisode>) {
        val array = JsonArray(list.distinctBy { it.id }.map { fav ->
            buildJsonObject {
                put("id", JsonPrimitive(fav.id))
                put("title", JsonPrimitive(fav.title))
                put("show", JsonPrimitive(fav.show))
                put("feed", JsonPrimitive(fav.feed))
                put("enc", JsonPrimitive(fav.enc))
                put("mime", JsonPrimitive(fav.mime))
                put("desc", JsonPrimitive(fav.desc.take(1500)))
                put("published", JsonPrimitive(fav.published))
                put("art", JsonPrimitive(fav.art))
                put("showArt", JsonPrimitive(fav.showArt))
                put("duration", JsonPrimitive(fav.duration))
            }
        })
        runCatching { settings.putString("fav_episodes", array.toString()) }
    }

    private fun favoriteTitle(): String =
        runCatching { settings.getString("fav_title") }.getOrNull()?.takeIf { it.isNotBlank() } ?: "Preferiti podcast"

    private fun favoriteDescription(): String =
        runCatching { settings.getString("fav_desc") }.getOrNull()?.takeIf { it.isNotBlank() } ?: "Episodi podcast salvati"

    private fun favoritePlaylist(): Playlist {
        val favorites = favoriteEpisodes()
        val cover = favorites.mapNotNull { fav ->
            (fav.art.takeIf { it.startsWith("http") } ?: fav.showArt.takeIf { it.startsWith("http") })
                ?.toImageHolder(crop = true)
        }.firstOrNull()
        return Playlist(
            id = FAVORITES_ID,
            title = favoriteTitle(),
            isEditable = true,
            isPrivate = true,
            cover = cover,
            authors = listOf(Artist(id = "nalivy_neptune_core", name = "Nalivy Neptune Core", isFollowable = false, isSaveable = false, isLikeable = false)),
            trackCount = favorites.size.toLong(),
            duration = favorites.sumOf { it.duration }.takeIf { it > 0 },
            description = favoriteDescription(),
            isRadioSupported = false,
            isFollowable = false,
            isSaveable = false,
            isLikeable = false,
            isHideable = false,
            isShareable = false,
            extras = mapOf("local" to "favorites")
        )
    }

    private fun snapshotEpisode(track: Track): FavoriteEpisode? {
        val feed = track.extras["feed"]?.takeIf { it.startsWith("http") } ?: return null
        val show = track.extras["show"]?.takeIf { it.isNotBlank() }
            ?: track.artists.firstOrNull()?.name.orEmpty()
        return FavoriteEpisode(
            id = track.id,
            title = track.title,
            show = show.ifBlank { "Podcast" },
            feed = feed,
            enc = track.extras["enc"].orEmpty(),
            mime = track.extras["mime"].orEmpty(),
            desc = track.extras["desc"].orEmpty(),
            published = track.extras["published"].orEmpty(),
            art = track.extras["art"].orEmpty(),
            showArt = track.extras["showArt"].orEmpty(),
            duration = track.duration ?: 0L
        )
    }

    private fun addFavorite(track: Track): Boolean {
        val snapshot = snapshotEpisode(track) ?: return false
        val list = favoriteEpisodes().toMutableList()
        if (list.any { it.id == snapshot.id }) return false
        list.add(0, snapshot)
        saveFavorites(list)
        return true
    }

    private fun removeFavorite(id: String): Boolean {
        val list = favoriteEpisodes().toMutableList()
        if (!list.removeAll { it.id == id }) return false
        saveFavorites(list)
        return true
    }

    private fun savedEpisodeTrack(fav: FavoriteEpisode): Track {
        val feed = fav.feed.takeIf { it.startsWith("http") }.orEmpty()
        val showId = if (feed.isNotBlank()) RssFeed.showId(feed) else "podcast-show:" + RssFeed.sha1(fav.show)
        val art = fav.art.takeIf { it.startsWith("http") } ?: fav.showArt.takeIf { it.startsWith("http") }
        return Track(
            id = fav.id,
            title = fav.title,
            type = Track.Type.Podcast,
            cover = art?.toImageHolder(crop = true),
            artists = listOf(Artist(id = showId, name = fav.show.ifBlank { "Podcast" }, isFollowable = false, isSaveable = false, isLikeable = false)),
            duration = fav.duration.takeIf { it > 0 },
            description = fav.desc.takeIf { it.isNotBlank() },
            extras = mapOf(
                "feed" to feed,
                "show" to fav.show,
                "enc" to fav.enc,
                "mime" to fav.mime,
                "desc" to fav.desc,
                "published" to fav.published,
                "art" to fav.art,
                "showArt" to fav.showArt
            ),
            isRadioSupported = false,
            isFollowable = false,
            isSaveable = true,
            isLikeable = true,
            isHideable = false,
            isShareable = false
        )
    }

    private fun showPlaylist(show: Show): Playlist {
        synchronized(shows) { shows[RssFeed.showId(show.feedUrl)] = show }
        return Playlist(
            id = RssFeed.showId(show.feedUrl),
            title = show.title,
            isEditable = false,
            isPrivate = false,
            cover = show.artwork.takeIf { it.startsWith("http") }?.toImageHolder(crop = true),
            authors = listOf(Artist(id = "podcast-author:" + RssFeed.sha1(show.author.lowercase()), name = show.author.ifBlank { "Podcast" }, isFollowable = false, isSaveable = false, isLikeable = false)),
            description = show.description.take(2000),
            subtitle = show.author.takeIf { it.isNotBlank() && it != "Podcast" },
            isRadioSupported = false,
            isFollowable = true,
            isSaveable = true,
            isLikeable = false,
            isHideable = false,
            isShareable = false,
            extras = mapOf(
                "feed" to show.feedUrl,
                "showTitle" to show.title,
                "showAuthor" to show.author,
                "showArt" to show.artwork,
                "showDesc" to show.description.take(1000)
            )
        )
    }

    private fun showOf(playlist: Playlist): Show {
        synchronized(shows) { shows[playlist.id] }?.let { return it }
        RssFeed.showFromPlaylistId(playlist.id, playlist.extras)?.let {
            synchronized(shows) { shows[playlist.id] = it }
            return it
        }
        throw IllegalStateException("Nalivy Neptune Core: show feed not found. Search the show again.")
    }

    private fun episodeTrack(show: Show, episode: Episode): Track = Track(
        id = episode.id,
        title = episode.title,
        type = Track.Type.Podcast,
        artists = listOf(Artist(id = RssFeed.showId(show.feedUrl), name = show.title, isFollowable = false, isSaveable = false, isLikeable = false)),
        cover = episode.artwork.takeIf { it.startsWith("http") }?.toImageHolder(crop = true),
        duration = episode.durationMs.takeIf { it > 0 },
        description = episode.description.take(1500).takeIf { it.isNotBlank() },
        extras = mapOf(
            "feed" to show.feedUrl,
            "show" to show.title,
            "enc" to episode.enclosure,
            "mime" to episode.mime,
            "desc" to episode.description.take(1500),
            "published" to episode.published.take(64),
            "art" to episode.artwork,
            "showArt" to show.artwork
        ),
        isRadioSupported = false,
        isFollowable = false,
        isSaveable = true,
        isLikeable = true,
        isHideable = false,
        isShareable = false
    )

    private fun episodeStreamTrack(track: Track): Track {
        if (track.streamables.any { it.extras["nc_podcast"] == "true" || it.extras["url"]?.startsWith("http") == true }) return track
        val url = track.extras["enc"]?.takeIf { it.startsWith("http") }
            ?: throw ClientException.NotSupported("Nalivy Neptune Core: episode audio URL is missing. Reload the show.")
        val streamable = Streamable.server(
            id = PODCAST_STREAM_PREFIX + RssFeed.sha1(url),
            quality = 30,
            title = "RSS",
            extras = mapOf("url" to url, "nc_podcast" to "true", "mime" to track.extras["mime"].orEmpty())
        )
        return track.copy(streamables = listOf(streamable))
    }

    private fun showShelf(id: String, title: String, list: List<Show>): Shelf =
        Shelf.Lists.Items(
            id = id,
            title = title,
            list = list.map { showPlaylist(it) },
            type = Shelf.Lists.Type.Linear
        )

    private fun countryCode(): String {
        val raw = runCatching { settings.getString("country") }.getOrNull().orEmpty().trim().lowercase(Locale.ROOT)
        if (raw.length == 2) return raw
        val fromLocale = Locale.getDefault().country.orEmpty().lowercase(Locale.ROOT)
        return if (fromLocale.length == 2) fromLocale else "us"
    }

    private fun podcastHomeShelves(): List<Shelf> {
        if (disableCoreNetworkForTests) return emptyList()
        val followed = followedShows()
        val shelves = ArrayList<Shelf>()
        if (followed.isNotEmpty()) shelves.add(showShelf("podcast_followed", "I tuoi podcast", followed))
        val popular = if (followed.size >= 6) emptyList()
        else runCatching { RssFeed.topShows(countryCode()) }.getOrElse { emptyList() }
        if (popular.isNotEmpty()) shelves.add(showShelf("podcast_popular", "Podcast popolari", popular))
        return shelves
    }

    private fun podcastLibraryShelves(): List<Shelf> {
        val shelves = ArrayList<Shelf>()
        val followed = followedShows()
        if (followed.isNotEmpty()) shelves.add(showShelf("podcast_followed", "I tuoi podcast", followed))
        if (favoriteEpisodes().isNotEmpty()) {
            shelves.add(Shelf.Lists.Items(
                id = "podcast_favorites",
                title = favoriteTitle(),
                list = listOf(favoritePlaylist()),
                subtitle = "I tuoi episodi salvati",
                type = Shelf.Lists.Type.Linear
            ))
        }
        return shelves
    }

    private fun podcastSearchShelves(term: String): List<Shelf> {
        if (disableCoreNetworkForTests) return emptyList()
        val found = runCatching { RssFeed.searchDirectory(term, 25, PODCAST_SEARCH_TIMEOUT_MS) }.getOrElse { emptyList() }
        if (found.isEmpty()) return emptyList()
        return listOf(
            Shelf.Lists.Items(
                id = "podcast_shows",
                title = "Podcast",
                list = found.map { showPlaylist(it) },
                subtitle = "Tocca uno show per vedere gli episodi",
                type = Shelf.Lists.Type.Linear
            )
        )
    }

    private fun isPodcastItem(item: EchoMediaItem): Boolean = when (item) {
        is Track -> isPodcastTrack(item)
        is Playlist -> item.id.startsWith(CoreFilters.PODCAST_SHOW_PREFIX) || item.id == FAVORITES_ID
        else -> false
    }

    private fun isPodcastShow(item: EchoMediaItem): Boolean =
        item is Playlist && item.id.startsWith(CoreFilters.PODCAST_SHOW_PREFIX)

    // ── Core audio: candidates, resolution and payload ────────────────────────────

    private fun coreSettingBool(key: String, default: Boolean): Boolean = when (key) {
        "followEchoQuality" -> runCatching { settings.getBoolean("followEchoQuality") }.getOrNull() == true
        else -> runCatching { settings.getBoolean(key) }.getOrNull() ?: default
    }

    private fun podcastsEnabled(): Boolean = coreSettingBool("podcasts", true)
    private fun podcastsAtTop(): Boolean = coreSettingBool("podcastTop", true)
    private fun debugLogsEnabled(): Boolean = runCatching { settings.getBoolean("debugLogs") }.getOrNull() == true

    private fun echoQuality(): String? {
        val g = globalSettings ?: return null
        if (networkConnection == NetworkConnection.Unmetered) {
            val unmetered = g.getString("unmetered_stream_quality")
            if (!unmetered.isNullOrBlank() && unmetered != "off") return unmetered
        }
        return g.getString("stream_quality")?.takeIf { it.isNotBlank() }
    }

    private fun readCoreSetting(key: String): String? {
        val engine = if (coreSettingBool("followEchoQuality", false)) engineForEchoQuality(echoQuality())
        else runCatching { settings.getString("engine") }.getOrNull()?.takeIf { it.isNotBlank() } ?: ENGINE_ADAPTIVE
        return when (key) {
            "engine" -> engine
            "matchToleranceMs" -> "15000"
            "b63Profile" -> "default"
            "adaptiveSwitch" -> "true"
            "debugLogs" -> debugLogsEnabled().toString()
            // Every source stays active: the toggles are hidden and old "off" values are ignored.
            "enable_deezer", "enable_arcod", "enable_stash", "enable_tido", "enable_netease", "enable_jiosaavn", "enable_ytm" ->
                "true"
            "cacheSongs" -> coreSettingBool("cacheSongs", true).toString()
            "firstAvailable" -> coreSettingBool("firstAvailable", true).toString()
            "podcasts" -> podcastsEnabled().toString()
            "podcastTop" -> podcastsAtTop().toString()
            "enable_ytv" -> "false"
            "laneOrder" -> laneOrderFor(engine)
            "smartQueue" -> "false"
            else -> runCatching { settings.getString(key) }.getOrNull()
        }
    }

    private val coreHost = object : NalivyJsHost.Host {
        override fun setting(key: String): String? = readCoreSetting(key)
        override fun storageGet(key: String): String? = runCatching { settings.getString(STORE_PREFIX + key) }.getOrNull()
        override fun storageSet(key: String, value: String) {
            runCatching { settings.putString(STORE_PREFIX + key, value) }
        }
        override fun storageRemove(key: String) {
            runCatching { settings.putString(STORE_PREFIX + key, null) }
        }
        override fun log(line: String) {
            if (debugLogsEnabled()) logger.info(line)
        }
        override fun locale(): String {
            val fromHost = globalSettings?.getString("echo.l10n.locale")
            return if (!fromHost.isNullOrBlank()) fromHost else Locale.getDefault().toLanguageTag()
        }
        override fun debug(): Boolean = debugLogsEnabled()
        override fun metered(): Boolean = networkConnection == NetworkConnection.Metered
    }

    private val js: NalivyJsHost by lazy { NalivyJsHost(MainJs.text(), coreHost) }

    private fun coreCandidateShelves(text: String): List<Shelf> {
        val words = text.trim().split(Regex("\\s+")).filter { it.isNotBlank() }
        if (words.isEmpty()) return emptyList()
        val pairs = mutableListOf<Pair<String, String>>()
        if (words.size == 1) {
            pairs.add(words[0] to "")
        } else {
            val maxArtistWords = minOf(6, words.size - 1)
            for (k in 1..maxArtistWords) {
                val title = words.subList(0, words.size - k).joinToString(" ")
                val artist = words.subList(words.size - k, words.size).joinToString(" ")
                pairs.add(title to artist)
            }
        }
        val durations = if (disableCoreNetworkForTests) emptyList() else durationsFor(text, pairs)
        val tracks = pairs.mapIndexed { i, pair ->
            candidateTrack(pair.first, pair.second, if (disableCoreNetworkForTests) 0L else durations.getOrElse(i) { 0L })
        }
        val shelf = Shelf.Lists.Items(
            id = "nalivy_candidates",
            title = "Nalivy Neptune Core",
            list = tracks,
            subtitle = "Candidati: suona la canzone che corrisponde a titolo e artista",
            type = Shelf.Lists.Type.Linear
        )
        return listOf(shelf)
    }

    private fun candidateTrack(title: String, artist: String, durationMs: Long = 0L): Track {
        val extras = linkedMapOf("nc_title" to title, "nc_artist" to artist)
        return Track(
            id = "nalivy:" + sha1(title + "|" + artist),
            title = title,
            artists = if (artist.isBlank()) emptyList()
            else listOf(Artist(id = "nalivy-artist:" + sha1(artist), name = artist, isFollowable = false, isSaveable = false, isLikeable = false)),
            duration = durationMs.takeIf { it > 0 },
            isFollowable = false,
            isSaveable = false,
            isLikeable = false,
            isRadioSupported = false,
            isShareable = false,
            extras = extras
        )
    }

    private fun durationKey(title: String, artist: String): String =
        title.trim().lowercase(Locale.ROOT) + "|" + artist.trim().lowercase(Locale.ROOT)

    private fun cachedDuration(title: String, artist: String): Long? {
        if (title.isBlank() || artist.isBlank()) return null
        synchronized(durationCache) { return durationCache[durationKey(title, artist)] }
    }

    private fun rememberDuration(title: String, artist: String, ms: Long) {
        if (title.isBlank() || artist.isBlank() || ms <= 0) return
        synchronized(durationCache) { durationCache[durationKey(title, artist)] = ms }
    }

    private fun recentDurationMiss(title: String, artist: String): Boolean {
        if (title.isBlank() || artist.isBlank()) return false
        synchronized(durationMiss) {
            val until = durationMiss[durationKey(title, artist)] ?: return false
            return until > System.currentTimeMillis()
        }
    }

    private fun rememberDurationMiss(title: String, artist: String) {
        if (title.isBlank() || artist.isBlank()) return
        synchronized(durationMiss) { durationMiss[durationKey(title, artist)] = System.currentTimeMillis() + 60_000L }
    }

    private fun durationsFor(query: String, pairs: List<Pair<String, String>>): List<Long> {
        val out = LongArray(pairs.size)
        val missing = mutableListOf<Int>()
        for ((i, pair) in pairs.withIndex()) {
            val known = cachedDuration(pair.first, pair.second)
            if (known != null && known > 0) out[i] = known
            else if (pair.first.isNotBlank() && pair.second.isNotBlank() && !recentDurationMiss(pair.first, pair.second)) missing.add(i)
        }
        if (missing.isEmpty()) return out.toList()
        val asked = JsonArray(missing.map { i ->
            buildJsonObject {
                put("title", JsonPrimitive(pairs[i].first))
                put("artist", JsonPrimitive(pairs[i].second))
            }
        })
        val raw = runCatching { js.ytDurations(query.take(240), asked.toString(), DURATION_LOOKUP_MS) }.getOrNull()
        val list = raw?.let { text ->
            runCatching {
                (Json.parseToJsonElement(text) as? JsonObject)?.get("durationsMs") as? JsonArray
            }.getOrNull()
        } ?: return out.toList()
        for ((j, i) in missing.withIndex()) {
            val ms = (list.getOrNull(j) as? JsonPrimitive)?.contentOrNull?.toLongOrNull() ?: 0L
            if (ms > 0) {
                out[i] = ms
                rememberDuration(pairs[i].first, pairs[i].second, ms)
            } else {
                rememberDurationMiss(pairs[i].first, pairs[i].second)
            }
        }
        return out.toList()
    }

    private suspend fun coreLoadTrack(base: Track, isDownload: Boolean): Track {
        if (CoreFilters.isPodcastEpisode(base)) return episodeStreamTrack(base)
        if (base.streamables.any { it.id.startsWith(STREAM_PREFIX) }) return base
        val title = base.extras["nc_title"]?.takeIf { it.isNotBlank() } ?: base.title
        val artistRaw = base.extras["nc_artist"]?.takeIf { it.isNotBlank() }
            ?: base.artists.firstOrNull()?.name.orEmpty()
        val artist = artistRaw.substringBefore(",").trim().ifBlank { "Unknown Artist" }
        val uri = base.extras["nc_uri"] ?: base.extras["uri"] ?: ""
        val extras = linkedMapOf(
            "nc_title" to title,
            "nc_artist" to artist,
            "nc_uri" to uri
        )
        base.album?.title?.let { extras["nc_album"] = it }
        base.duration?.let { extras["nc_durationMs"] = it.toString() }
        base.isrc?.let { extras["nc_isrc"] = it }
        val streamable = Streamable.server(
            id = STREAM_PREFIX + sha1(title + "|" + artist + "|" + uri),
            quality = 100,
            title = "Nalivy Neptune Core",
            extras = extras
        )
        return base.copy(streamables = listOf(streamable))
    }

    private suspend fun resolveCoreMedia(streamable: Streamable, isDownload: Boolean): Streamable.Media {
        val direct = streamable.extras["url"]?.trim().orEmpty()
        if (streamable.extras["nc_podcast"] == "true" || direct.startsWith("http://") || direct.startsWith("https://")) {
            if (!direct.startsWith("http://") && !direct.startsWith("https://")) {
                throw ClientException.NotSupported("Nalivy Neptune Core: episode audio URL is missing")
            }
            val source = Streamable.Source.Http(
                request = direct.toGetRequest(),
                type = Streamable.SourceType.Progressive,
                quality = 30,
                title = "RSS"
            )
            return Streamable.Media.Server(listOf(source), false)
        }
        if (disableCoreNetworkForTests) throw ClientException.NotSupported("Nalivy Neptune Core: offline test")
        val normalizedExtras = linkedMapOf<String, String>().apply {
            putAll(streamable.extras)
            val t = streamable.extras["nc_title"]?.takeIf { it.isNotBlank() } ?: streamable.title
            if (!t.isNullOrBlank() && t != "Nalivy Neptune Core") put("nc_title", t)
            val a = streamable.extras["nc_artist"]?.takeIf { it.isNotBlank() }?.substringBefore(",")?.trim()
            if (!a.isNullOrBlank()) put("nc_artist", a)
        }
        val payload = payloadJson(normalizedExtras, isDownload).toString()
        val raw = withContext(Dispatchers.IO) {
            if (isDownload) js.downloadSource(payload) else js.audioSource(payload)
        } ?: throw ClientException.NotSupported("Nalivy Neptune Core: no audio found for this song")
        return if (isDownload) downloadMedia(raw) else audioMedia(raw)
    }

    private fun payloadJson(extras: Map<String, String>, isDownload: Boolean): JsonObject {
        val now = System.currentTimeMillis()
        val defaultBudget = if (isDownload) DOWNLOAD_BUDGET_MS else AUDIO_BUDGET_MS
        val budgetMs = extras["nc_budget_ms"]?.toLongOrNull()
            ?.coerceIn(MIN_AUDIO_BUDGET_MS, defaultBudget) ?: defaultBudget
        return buildJsonObject {
            put("title", JsonPrimitive(extras["nc_title"].orEmpty()))
            put("artist", JsonPrimitive(extras["nc_artist"].orEmpty()))
            extras["nc_album"]?.takeIf { it.isNotBlank() }?.let { put("album", JsonPrimitive(it)) }
            extras["nc_isrc"]?.takeIf { it.isNotBlank() }?.let { put("isrc", JsonPrimitive(it)) }
            extras["nc_uri"]?.takeIf { it.isNotBlank() }?.let { put("uri", JsonPrimitive(it)) }
            extras["nc_durationMs"]?.toLongOrNull()?.let { put("durationMs", JsonPrimitive(it)) }
            put("ahead", JsonPrimitive(false))
            put("quality", JsonPrimitive("cd"))
            put("_nalivyAudioBudgetMs", JsonPrimitive(budgetMs))
            put("_nalivyAudioDeadline", JsonPrimitive(now + budgetMs))
            if (!isDownload) put("_nalivyPlaybackFirst", JsonPrimitive(true))
            if (extras["nc_lossless_only"] == "true") put("_nalivyLosslessOnly", JsonPrimitive(true))
            if (extras["nc_quality_first"] == "false") put("nc_quality_first", JsonPrimitive(false))
        }
    }

    private fun parseObject(raw: String): JsonObject =
        runCatching { Json.parseToJsonElement(raw).jsonObject }.getOrDefault(JsonObject(emptyMap()))

    private fun headerMap(element: JsonElement?): Map<String, String> {
        val obj = element as? JsonObject ?: return emptyMap()
        return obj.mapNotNull { (key, value) ->
            val text = (value as? JsonPrimitive)?.contentOrNull
            if (text != null && key.isNotBlank()) key to text else null
        }.toMap()
    }

    private fun audioMedia(raw: String): Streamable.Media {
        val obj = parseObject(raw)
        val url = obj["url"]?.jsonPrimitive?.contentOrNull
        if (url.isNullOrBlank() || !url.startsWith("http")) {
            throw ClientException.NotSupported("Nalivy Neptune Core: empty audio address")
        }
        val headers = headerMap(obj["headers"])
        val codec = obj["codec"]?.jsonPrimitive?.contentOrNull.orEmpty()
        val source = Streamable.Source.Http(
            request = url.toGetRequest(headers),
            type = Streamable.SourceType.Progressive,
            quality = qualityFor(codec),
            title = if (codec.isBlank()) "Nalivy Neptune Core" else "Nalivy Neptune Core · $codec"
        )
        return Streamable.Media.Server(listOf(source), false)
    }

    private fun qualityFor(codec: String): Int = when (codec.trim().lowercase(Locale.ROOT)) {
        "flac" -> 100
        "aac", "m4a", "mp3", "mp4", "mp4-container" -> 60
        "opus" -> 50
        else -> 100
    }

    private fun downloadMedia(raw: String): Streamable.Media {
        val array = runCatching { Json.parseToJsonElement(raw) as? JsonArray }.getOrNull()
            ?: JsonArray(emptyList())
        val sources = array.mapNotNull { element ->
            val obj = element as? JsonObject ?: return@mapNotNull null
            val url = obj["url"]?.jsonPrimitive?.contentOrNull ?: return@mapNotNull null
            if (!url.startsWith("http")) return@mapNotNull null
            val headers = headerMap(obj["headers"])
            val provider = obj["provider"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val format = obj["format"]?.jsonPrimitive?.contentOrNull.orEmpty()
            val title = listOf(provider, format).filter { it.isNotBlank() }
                .joinToString(" · ").ifBlank { "Nalivy Neptune Core" }
            Streamable.Source.Http(
                request = url.toGetRequest(headers),
                type = Streamable.SourceType.Progressive,
                quality = qualityFor(format.ifBlank { provider }),
                title = title
            )
        }
        if (sources.isEmpty()) throw ClientException.NotSupported("Nalivy Neptune Core: no download file")
        return Streamable.Media.Server(sources, false)
    }

    private fun sha1(text: String): String {
        val digest = MessageDigest.getInstance("SHA-1").digest(text.toByteArray(Charsets.UTF_8))
        return digest.joinToString("") { (it.toInt() and 0xff).toString(16).padStart(2, '0') }
    }

    // ── Episode queue feed ────────────────────────────────────────────────────────

    private suspend fun loadEpisodeQueueFeed(track: Track): Feed<Shelf>? = withContext(Dispatchers.IO) {
        if (disableCoreNetworkForTests) return@withContext null
        val feedUrl = track.extras["feed"]?.takeIf { it.startsWith("http") } ?: return@withContext null
        val (show, episodes) = runCatching { RssFeed.load(feedUrl) }.getOrNull() ?: return@withContext null
        val list = episodes.filter { it.id != track.id }.take(30).map { episodeTrack(show, it) }
        if (list.isEmpty()) return@withContext null
        val shelf = Shelf.Lists.Tracks(
            id = "podcast_episode_queue",
            title = "Altri episodi · ${show.title}",
            list = list,
            subtitle = "Aggiungi alla coda gli episodi di questo show",
            type = Shelf.Lists.Type.Linear
        )
        Feed(emptyList()) { listOf<Shelf>(shelf).toFeedData() }
    }

    // ── Delegation to the metadata extension ──────────────────────────────────────

    override suspend fun loadAlbum(album: Album): Album =
        getMetadataExtensionOrNull()?.clientOrNull<AlbumClient>()?.loadAlbum(album) ?: album
    override suspend fun loadTracks(album: Album): Feed<Track>? =
        getMetadataExtensionOrNull()?.clientOrNull<AlbumClient>()?.loadTracks(album)
    override suspend fun loadFeed(album: Album): Feed<Shelf>? =
        getMetadataExtensionOrNull()?.clientOrNull<AlbumClient>()?.loadFeed(album)
    override suspend fun loadArtist(artist: Artist): Artist =
        getMetadataExtensionOrNull()?.clientOrNull<ArtistClient>()?.loadArtist(artist) ?: artist
    override suspend fun loadFeed(artist: Artist): Feed<Shelf> =
        getMetadataExtensionOrNull()?.clientOrNull<ArtistClient>()?.loadFeed(artist) ?: emptyList<Shelf>().toFeed()

    override suspend fun loadPlaylist(playlist: Playlist): Playlist {
        if (playlist.id == FAVORITES_ID) return favoritePlaylist()
        if (playlist.id.startsWith(CoreFilters.PODCAST_SHOW_PREFIX)) {
            val show = showOf(playlist)
            val (loaded, _) = runCatching { RssFeed.load(show.feedUrl) }.getOrElse { return playlist }
            val merged = loaded.copy(
                title = loaded.title.ifBlank { show.title },
                author = loaded.author.ifBlank { show.author },
                artwork = loaded.artwork.ifBlank { show.artwork },
                description = loaded.description.ifBlank { show.description }
            )
            return showPlaylist(merged)
        }
        return getMetadataExtensionOrNull()?.clientOrNull<PlaylistClient>()?.loadPlaylist(playlist) ?: playlist
    }

    override suspend fun loadTracks(playlist: Playlist): Feed<Track> = withContext(Dispatchers.IO) {
        when {
            playlist.id == FAVORITES_ID -> {
                val tracks = favoriteEpisodes().map { savedEpisodeTrack(it) }
                Feed(emptyList()) { tracks.toFeedData() }
            }
            playlist.id.startsWith(CoreFilters.PODCAST_SHOW_PREFIX) -> {
                val show = showOf(playlist)
                val (loaded, episodes) = RssFeed.load(show.feedUrl)
                val tracks = episodes.map { episodeTrack(loaded, it) }
                Feed(emptyList()) { tracks.toFeedData() }
            }
            else -> getMetadataExtensionOrNull()?.clientOrNull<PlaylistClient>()?.loadTracks(playlist)
                ?: emptyList<Track>().toFeed()
        }
    }

    override suspend fun loadFeed(playlist: Playlist): Feed<Shelf>? {
        if (playlist.id == FAVORITES_ID || playlist.id.startsWith(CoreFilters.PODCAST_SHOW_PREFIX)) return null
        return getMetadataExtensionOrNull()?.clientOrNull<PlaylistClient>()?.loadFeed(playlist)
    }

    override suspend fun listEditablePlaylists(track: Track?): List<Pair<Playlist, Boolean>> {
        val metadata = getMetadataExtensionOrNull()?.clientOrNull<PlaylistEditClient>()
        if (track == null) {
            return metadata?.listEditablePlaylists(null).orEmpty() + (favoritePlaylist() to false)
        }
        if (isPodcastTrack(track)) {
            val contains = favoriteEpisodes().any { it.id == track.id }
            return listOf(favoritePlaylist() to contains)
        }
        return metadata?.listEditablePlaylists(track).orEmpty().filter { it.first.id != FAVORITES_ID }
    }

    override suspend fun createPlaylist(title: String, description: String?): Playlist =
        getMetadataExtensionOrNull()?.clientOrNull<PlaylistEditClient>()?.createPlaylist(title, description)
            ?: throw Exception(Localization.text("Not supported"))

    override suspend fun addTracksToPlaylist(playlist: Playlist, tracks: List<Track>, index: Int, new: List<Track>) {
        if (playlist.id == FAVORITES_ID) {
            val list = favoriteEpisodes().toMutableList()
            val snapshots = new.mapNotNull { snapshotEpisode(it) }.filter { s -> list.none { it.id == s.id } }
            val position = index.coerceIn(0, list.size)
            list.addAll(position, snapshots)
            saveFavorites(list)
            return
        }
        getMetadataExtensionOrNull()?.clientOrNull<PlaylistEditClient>()?.addTracksToPlaylist(playlist, tracks, index, new)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun removeTracksFromPlaylist(playlist: Playlist, tracks: List<Track>, indexes: List<Int>) {
        if (playlist.id == FAVORITES_ID) {
            val list = favoriteEpisodes().toMutableList()
            val ids = indexes.mapNotNull { tracks.getOrNull(it)?.id }.toSet()
            if (ids.isNotEmpty()) list.removeAll { it.id in ids }
            else {
                val positions = indexes.filter { it in list.indices }.sortedDescending()
                positions.forEach { list.removeAt(it) }
            }
            saveFavorites(list)
            return
        }
        getMetadataExtensionOrNull()?.clientOrNull<PlaylistEditClient>()?.removeTracksFromPlaylist(playlist, tracks, indexes)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun moveTrackInPlaylist(playlist: Playlist, tracks: List<Track>, fromIndex: Int, toIndex: Int) {
        if (playlist.id == FAVORITES_ID) {
            val list = favoriteEpisodes().toMutableList()
            if (fromIndex !in list.indices || toIndex !in list.indices || fromIndex == toIndex) return
            val moved = list.removeAt(fromIndex)
            list.add(toIndex, moved)
            saveFavorites(list)
            return
        }
        getMetadataExtensionOrNull()?.clientOrNull<PlaylistEditClient>()?.moveTrackInPlaylist(playlist, tracks, fromIndex, toIndex)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun editPlaylistMetadata(playlist: Playlist, title: String, description: String?) {
        if (playlist.id == FAVORITES_ID) {
            runCatching { settings.putString("fav_title", title.takeIf { it.isNotBlank() }) }
            runCatching { settings.putString("fav_desc", description?.takeIf { it.isNotBlank() }) }
            return
        }
        getMetadataExtensionOrNull()?.clientOrNull<PlaylistEditClient>()?.editPlaylistMetadata(playlist, title, description)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun deletePlaylist(playlist: Playlist) {
        if (playlist.id == FAVORITES_ID) {
            saveFavorites(emptyList())
            return
        }
        getMetadataExtensionOrNull()?.clientOrNull<PlaylistEditClient>()?.deletePlaylist(playlist)
            ?: throw Exception(Localization.text("Not supported"))
    }

    // ── Save / Like / Follow / Share / Hide / Radio ───────────────────────────────

    override suspend fun isItemSaved(item: EchoMediaItem): Boolean = when {
        item is Track && isPodcastTrack(item) -> favoriteEpisodes().any { it.id == item.id }
        isPodcastShow(item) -> followedShows().any { RssFeed.showId(it.feedUrl) == item.id }
        item is Playlist && item.id == FAVORITES_ID -> true
        else -> getMetadataExtensionOrNull()?.clientOrNull<SaveClient>()?.isItemSaved(item) ?: false
    }

    override suspend fun saveToLibrary(item: EchoMediaItem, shouldSave: Boolean) {
        when {
            item is Track && isPodcastTrack(item) -> {
                if (shouldSave) addFavorite(item) else removeFavorite(item.id)
            }
            isPodcastShow(item) -> followItem(item, shouldSave)
            else -> {
                getMetadataExtensionOrNull()?.clientOrNull<SaveClient>()?.saveToLibrary(item, shouldSave)
                    ?: throw Exception(Localization.text("Not supported"))
            }
        }
    }

    override suspend fun isItemLiked(item: EchoMediaItem): Boolean = when {
        item is Track && isPodcastTrack(item) -> favoriteEpisodes().any { it.id == item.id }
        else -> getMetadataExtensionOrNull()?.clientOrNull<LikeClient>()?.isItemLiked(item) ?: false
    }

    override suspend fun likeItem(item: EchoMediaItem, shouldLike: Boolean) {
        if (item is Track && isPodcastTrack(item)) {
            if (shouldLike) addFavorite(item) else removeFavorite(item.id)
            return
        }
        getMetadataExtensionOrNull()?.clientOrNull<LikeClient>()?.likeItem(item, shouldLike)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun onShare(item: EchoMediaItem): String = when {
        isPodcastItem(item) -> throw Exception(Localization.text("Not supported"))
        else -> getMetadataExtensionOrNull()?.clientOrNull<ShareClient>()?.onShare(item)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun isFollowing(item: EchoMediaItem): Boolean = when {
        isPodcastShow(item) -> followedShows().any { RssFeed.showId(it.feedUrl) == item.id }
        else -> getMetadataExtensionOrNull()?.clientOrNull<FollowClient>()?.isFollowing(item) ?: false
    }

    override suspend fun followItem(item: EchoMediaItem, shouldFollow: Boolean) {
        if (isPodcastShow(item) && item is Playlist) {
            val current = followedShows().filterNot { RssFeed.showId(it.feedUrl) == item.id }.toMutableList()
            if (shouldFollow) {
                val show = synchronized(shows) { shows[item.id] } ?: RssFeed.showFromPlaylistId(item.id, item.extras)
                    ?: Show(
                        feedUrl = item.extras["feed"].orEmpty(),
                        title = item.title,
                        author = item.authors.firstOrNull()?.name.orEmpty(),
                        artwork = item.extras["showArt"].orEmpty(),
                        description = item.description.orEmpty()
                    )
                if (show.feedUrl.startsWith("http")) current.add(0, show)
            }
            saveFollowed(current)
            return
        }
        getMetadataExtensionOrNull()?.clientOrNull<FollowClient>()?.followItem(item, shouldFollow)
    }

    override suspend fun getFollowersCount(item: EchoMediaItem): Long? = when {
        isPodcastShow(item) -> null
        else -> getMetadataExtensionOrNull()?.clientOrNull<FollowClient>()?.getFollowersCount(item)
    }

    override suspend fun isItemHidden(item: EchoMediaItem): Boolean =
        getMetadataExtensionOrNull()?.clientOrNull<HideClient>()?.isItemHidden(item) ?: false

    override suspend fun hideItem(item: EchoMediaItem, shouldHide: Boolean) {
        getMetadataExtensionOrNull()?.clientOrNull<HideClient>()?.hideItem(item, shouldHide)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun radio(item: EchoMediaItem, context: EchoMediaItem?): Radio {
        if (isPodcastItem(item)) throw Exception(Localization.text("Not supported"))
        return getMetadataExtensionOrNull()?.clientOrNull<RadioClient>()?.radio(item, context)
            ?: throw Exception(Localization.text("Not supported"))
    }

    override suspend fun loadRadio(radio: Radio): Radio =
        getMetadataExtensionOrNull()?.clientOrNull<RadioClient>()?.loadRadio(radio)
            ?: throw Exception(Localization.text("Not supported"))

    override suspend fun loadTracks(radio: Radio): Feed<Track> =
        getMetadataExtensionOrNull()?.clientOrNull<RadioClient>()?.loadTracks(radio)
            ?: throw Exception(Localization.text("Not supported"))
}
