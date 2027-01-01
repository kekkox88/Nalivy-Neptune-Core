package dev.brahmkshatriya.echo.extension

import org.junit.Assert.*
import org.junit.Test
import java.util.Locale

class SpotifyLocalizationTest {
    @Test fun italianLabelsAndFormatting() {
        val it = Locale.ITALY
        assertEquals("Tutto", SpotifyLocalization.text("All", it))
        assertEquals("Ritaglia copertine", SpotifyLocalization.text("Crop Covers", it))
        assertEquals("Con TheNewGessiko", SpotifyLocalization.featuring("TheNewGessiko", it))
        assertEquals("Playlist pubbliche totali: 7", SpotifyLocalization.publicPlaylistCount(7, it))
        assertEquals("Brani", SpotifyLocalization.label("TRACKS", it))
        assertEquals("Custom filter", SpotifyLocalization.label("Custom filter", it))
    }

    @Test fun allSupportedLanguagesHaveLocalizedLabels() {
        val expected = mapOf("it" to "Tutto", "fr" to "Tout", "es" to "Todo", "de" to "Alle", "pt" to "Tudo", "ru" to "Все", "pl" to "Wszystko", "tr" to "Tümü", "ja" to "すべて", "zh" to "全部", "ko" to "전체", "ar" to "الكل")
        expected.forEach { (tag, label) ->
            assertEquals(label, SpotifyLocalization.text("All", Locale.forLanguageTag(tag)))
            assertEquals(tag, SpotifyLocalization.apiLocale(Locale.forLanguageTag(tag)))
        }
    }

    @Test fun englishAndUnsupportedLanguageFallback() {
        assertEquals("Crop Covers", SpotifyLocalization.text("Crop Covers", Locale.ENGLISH))
        val unsupported = Locale.forLanguageTag("sv-SE")
        assertEquals("Crop Covers", SpotifyLocalization.text("Crop Covers", unsupported))
        assertEquals("en", SpotifyLocalization.apiLocale(unsupported))
        assertEquals("en", SpotifyLocalization.acceptLanguage(unsupported))
        assertEquals("Unknown key", SpotifyLocalization.text("Unknown key", Locale.ITALY))
    }

    @Test fun navigationAndAuthenticationRequestsKeepOriginalLanguage() {
        val locale = Locale.ITALY
        assertNull(SpotifyLocalization.graphLanguage("libraryV3", locale))
        assertNull(SpotifyLocalization.graphLanguage("editablePlaylists", locale))
        assertNull(SpotifyLocalization.graphLanguage("unknownOperation", locale))
        assertNull(SpotifyLocalization.graphLanguage("home", Locale.ENGLISH))
        assertEquals("it-IT,it;q=0.9,en;q=0.8", SpotifyLocalization.graphLanguage("home", locale))
    }

    @Test fun languageHeaders() {
        assertEquals("it-IT,it;q=0.9,en;q=0.8", SpotifyLocalization.acceptLanguage(Locale.ITALY))
        assertEquals("pt-BR,pt;q=0.9,en;q=0.8", SpotifyLocalization.acceptLanguage(Locale.forLanguageTag("pt-BR")))
        assertEquals("en-US,en;q=0.9", SpotifyLocalization.acceptLanguage(Locale.US))
    }
}
