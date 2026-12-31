package dev.brahmkshatriya.echo.extension.nalivycore

import dev.brahmkshatriya.echo.common.models.Album
import dev.brahmkshatriya.echo.common.models.Artist
import dev.brahmkshatriya.echo.common.models.Playlist
import dev.brahmkshatriya.echo.common.models.Shelf
import dev.brahmkshatriya.echo.common.models.Track
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UnifiedCoreTest {

    private fun obj(text: String): JsonObject = Json.parseToJsonElement(text).jsonObject

    // ── Podcast filter ──────────────────────────────────────────────────────────

    @Test
    fun spotifyPodcastItemsAreUnreachable() {
        assertTrue(CoreFilters.isUnreachablePodcast(Album(id = "spotify:album:1", title = "Show", type = Album.Type.Show)))
        assertTrue(CoreFilters.isUnreachablePodcast(Playlist(id = "spotify:playlist:show1", title = "S", isEditable = false, extras = mapOf("type" to "show"))))
        assertTrue(CoreFilters.isUnreachablePodcast(Playlist(id = "spotify:show:1", title = "S", isEditable = false)))
        assertTrue(CoreFilters.isUnreachablePodcast(Track(id = "spotify:episode:e1", title = "Ep", type = Track.Type.Podcast)))
        assertTrue(CoreFilters.isUnreachablePodcast(Track(id = "spotify:track:e1", title = "Ep", type = Track.Type.Podcast)))
        assertTrue(CoreFilters.isUnreachablePodcast(Track(id = "spotify:episode:e1", title = "Ep")))
        assertFalse(CoreFilters.isUnreachablePodcast(Track(id = "spotify:track:t1", title = "Song")))
        assertFalse(CoreFilters.isUnreachablePodcast(Playlist(id = "spotify:playlist:p1", title = "List", isEditable = false)))
        assertFalse(CoreFilters.isUnreachablePodcast(Artist(id = "spotify:artist:a1", name = "A")))
        // RSS shows are reachable and must stay.
        assertFalse(CoreFilters.isUnreachablePodcast(Playlist(id = "show:abc", title = "RSS", isEditable = false, extras = mapOf("feed" to "https://feed.test/rss"))))
    }

    @Test
    fun cleanShelvesDropsUnreachablePodcastsAndEmptyShelves() {
        val okTrack = Track(id = "spotify:track:t1", title = "Song")
        val okShow = Playlist(id = "show:abc", title = "RSS", isEditable = false, extras = mapOf("feed" to "https://feed.test/rss"))
        val spotifyShow = Playlist(id = "spotify:show:1", title = "Bad", isEditable = false)
        val onlyBad = Shelf.Lists.Items("only_bad", "Bad", listOf(spotifyShow))
        val mixed = Shelf.Lists.Items("mixed", "Mixed", listOf(spotifyShow, okShow))
        val tracks = Shelf.Lists.Tracks("tracks", "Tracks", listOf(okTrack))
        val cleaned = CoreFilters.cleanShelves(listOf(onlyBad, mixed, tracks))
        assertEquals(listOf("mixed", "tracks"), cleaned.map { it.id })
        val mixedList = (cleaned[0] as Shelf.Lists.Items).list
        assertEquals(listOf("show:abc"), mixedList.map { it.id })
    }

    @Test
    fun mergeShelvesPutsPodcastsAfterMusicOrBeforeIt() {
        val music = listOf(Shelf.Lists.Tracks("music", "Music", listOf(Track(id = "spotify:track:t1", title = "Song"))))
        val podcasts = listOf(Shelf.Lists.Items("podcast_followed", "I tuoi podcast", listOf(
            Playlist(id = "show:abc", title = "RSS", isEditable = false, extras = mapOf("feed" to "https://feed.test/rss"))
        )))
        assertEquals(listOf("music", "podcast_followed"), CoreFilters.mergeShelves(music, podcasts, false).map { it.id })
        assertEquals(listOf("podcast_followed", "music"), CoreFilters.mergeShelves(music, podcasts, true).map { it.id })
        assertEquals(listOf("music"), CoreFilters.mergeShelves(music, emptyList(), false).map { it.id })
    }

    // ── Podcast RSS parse ───────────────────────────────────────────────────────

    @Test
    fun rssFeedParsesShowAndEpisodes() {
        val xml = """
            <?xml version="1.0" encoding="UTF-8"?>
            <rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd">
              <channel>
                <title>Test Show</title>
                <itunes:author>Test Author</itunes:author>
                <itunes:image href="https://feed.test/cover.jpg"/>
                <description>Show description</description>
                <item>
                  <title>Episode One</title>
                  <guid>guid-1</guid>
                  <enclosure url="https://cdn.test/ep1.mp3" type="audio/mpeg"/>
                  <itunes:duration>01:02:03</itunes:duration>
                  <pubDate>Mon, 01 Jan 2024 10:00:00 GMT</pubDate>
                  <description>First episode</description>
                </item>
                <item>
                  <title>No audio</title>
                  <guid>guid-2</guid>
                </item>
              </channel>
            </rss>
        """.trimIndent()
        val (show, episodes) = RssFeed.parse(xml, "https://feed.test/rss")
        assertEquals("Test Show", show.title)
        assertEquals("Test Author", show.author)
        assertEquals("https://feed.test/cover.jpg", show.artwork)
        assertEquals(1, episodes.size)
        val ep = episodes[0]
        assertTrue(ep.id.startsWith("ep:"))
        assertEquals("Episode One", ep.title)
        assertEquals("https://cdn.test/ep1.mp3", ep.enclosure)
        assertEquals(3723000L, ep.durationMs)
        assertEquals(RssFeed.showId("https://feed.test/rss"), RssFeed.showId("https://feed.test/rss"))
        assertTrue(RssFeed.showId("https://feed.test/rss").startsWith("show:"))
    }
}
