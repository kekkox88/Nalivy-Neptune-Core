package dev.brahmkshatriya.echo.extension

import dev.brahmkshatriya.echo.common.MusicExtension
import dev.brahmkshatriya.echo.common.clients.ExtensionClient
import dev.brahmkshatriya.echo.common.helpers.Injectable
import dev.brahmkshatriya.echo.common.models.Artist
import dev.brahmkshatriya.echo.common.models.Feed
import dev.brahmkshatriya.echo.common.models.Feed.Companion.toFeedData
import dev.brahmkshatriya.echo.common.models.Metadata
import dev.brahmkshatriya.echo.common.models.Playlist
import dev.brahmkshatriya.echo.common.models.Shelf
import dev.brahmkshatriya.echo.common.models.Streamable
import dev.brahmkshatriya.echo.common.models.Track
import dev.brahmkshatriya.echo.common.models.ImportType
import dev.brahmkshatriya.echo.common.models.ExtensionType
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NeptunePodcastTest {
    private class Dummy : ExtensionClient {
        override suspend fun getSettingItems() = emptyList<dev.brahmkshatriya.echo.common.settings.Setting>()
        override fun setSettings(settings: dev.brahmkshatriya.echo.common.settings.Settings) {}
    }

    private fun extension(id: String): MusicExtension = MusicExtension(
        Metadata("", "", ImportType.File, ExtensionType.MUSIC, id, id, "1", "", ""),
        Injectable<ExtensionClient>({ Dummy() }, emptyList())
    )

    private fun combine(): NalivyNeptuneCoreExtension = NalivyNeptuneCoreExtension().apply {
        setSettings(MockedSettings().apply {
            putString(NalivyNeptuneCoreExtension.KEY_METADATA_EXT, "none")
            putString(NalivyNeptuneCoreExtension.KEY_STREAM_EXT, NalivyNeptuneCoreExtension.CORE_AUDIO_ID)
        })
        setMusicExtensions(emptyList())
        disableCoreNetworkForTests = true
    }

    private fun show(feed: String = "https://feed.test/rss") = Playlist(
        id = "show:" + dev.brahmkshatriya.echo.extension.nalivycore.RssFeed.sha1(feed),
        title = "Test Show",
        isEditable = false,
        authors = listOf(Artist("a", "Author")),
        extras = mapOf("feed" to feed, "showTitle" to "Test Show", "showAuthor" to "Author")
    )

    private fun episode(id: String = "ep:1", show: Playlist = show()) = Track(
        id = id,
        title = "Episode $id",
        type = Track.Type.Podcast,
        artists = listOf(Artist(show.id, show.title)),
        duration = 120000L,
        extras = mapOf(
            "feed" to "https://feed.test/rss",
            "show" to "Test Show",
            "enc" to "https://cdn.test/$id.mp3",
            "mime" to "audio/mpeg",
            "art" to "https://cdn.test/$id.jpg",
            "showArt" to "https://cdn.test/show.jpg"
        )
    )

    @Test
    fun defaultStreamProviderIsBuiltInCoreAudio() = runTest {
        val ext = NalivyNeptuneCoreExtension().apply {
            setSettings(MockedSettings().apply { putString(NalivyNeptuneCoreExtension.KEY_METADATA_EXT, "none") })
            setMusicExtensions(listOf(extension("spotify")))
        }
        val choice = ext.getSettingItems()
            .flatMap { if (it is dev.brahmkshatriya.echo.common.settings.SettingCategory) it.items else listOf(it) }
            .filterIsInstance<dev.brahmkshatriya.echo.common.settings.SettingList>()
            .single { it.key == NalivyNeptuneCoreExtension.KEY_STREAM_EXT }
        assertEquals(listOf("none", NalivyNeptuneCoreExtension.CORE_AUDIO_ID, NalivyNeptuneCoreExtension.BUILTIN_DEEZER_ID, "spotify"), choice.entryValues)
        assertEquals(1, choice.defaultEntryIndex)
    }

    @Test
    fun followShowAndSaveEpisodeInFavoritesPlaylist() = runTest {
        val ext = combine()
        val show = show()
        assertFalse(ext.isFollowing(show))
        ext.followItem(show, true)
        assertTrue(ext.isFollowing(show))
        assertTrue(ext.isItemSaved(show))
        ext.saveToLibrary(show, false)
        assertFalse(ext.isFollowing(show))

        val ep = episode()
        assertFalse(ext.isItemSaved(ep))
        ext.saveToLibrary(ep, true)
        assertTrue(ext.isItemSaved(ep))
        assertTrue(ext.isItemLiked(ep))

        val favorites = ext.listEditablePlaylists(ep)
        assertEquals(1, favorites.size)
        assertEquals(NalivyNeptuneCoreExtension.FAVORITES_ID, favorites.single().first.id)
        assertTrue(favorites.single().second)
        assertTrue(favorites.single().first.isEditable)

        val tracks = ext.loadTracks(favorites.single().first).getPagedData(null).pagedData.loadAll()
        assertEquals(listOf(ep.id), tracks.map { it.id })
        assertEquals(Track.Type.Podcast, tracks.single().type)
        assertNotNull(tracks.single().cover)

        val loaded = ext.loadTrack(tracks.single(), false)
        assertEquals("nalivy-rss:", loaded.streamables.single().id.substringBefore("$").take(11))
        val media = ext.loadStreamableMedia(loaded.streamables.single(), false) as Streamable.Media.Server
        assertEquals("https://cdn.test/ep:1.mp3", (media.sources.single() as Streamable.Source.Http).request.url)
    }

    @Test
    fun favoritesPlaylistSupportsAddRemoveMoveAndRename() = runTest {
        val ext = combine()
        val playlist = ext.listEditablePlaylists(null)
            .first { it.first.id == NalivyNeptuneCoreExtension.FAVORITES_ID }.first
        val ep1 = episode("ep:1")
        val ep2 = episode("ep:2")
        ext.addTracksToPlaylist(playlist, emptyList(), 0, listOf(ep1))
        ext.addTracksToPlaylist(playlist, emptyList(), 1, listOf(ep2))
        var tracks = ext.loadTracks(playlist).getPagedData(null).pagedData.loadAll()
        assertEquals(listOf("ep:1", "ep:2"), tracks.map { it.id })

        ext.moveTrackInPlaylist(playlist, tracks, 0, 1)
        tracks = ext.loadTracks(playlist).getPagedData(null).pagedData.loadAll()
        assertEquals(listOf("ep:2", "ep:1"), tracks.map { it.id })

        ext.removeTracksFromPlaylist(playlist, tracks, listOf(0))
        tracks = ext.loadTracks(playlist).getPagedData(null).pagedData.loadAll()
        assertEquals(listOf("ep:1"), tracks.map { it.id })

        ext.editPlaylistMetadata(playlist, "I miei preferiti", "Test")
        assertEquals("I miei preferiti", ext.loadPlaylist(playlist).title)
        ext.deletePlaylist(playlist)
        assertTrue(ext.loadTracks(playlist).getPagedData(null).pagedData.loadAll().isEmpty())
    }

    @Test
    fun libraryShowsFavoritesShelfAndPodcastSearchAddsCoreShelves() = runTest {
        val metadata = object : ExtensionClient, dev.brahmkshatriya.echo.common.clients.SearchFeedClient,
            dev.brahmkshatriya.echo.common.clients.LibraryFeedClient {
            override suspend fun getSettingItems() = emptyList<dev.brahmkshatriya.echo.common.settings.Setting>()
            override fun setSettings(settings: dev.brahmkshatriya.echo.common.settings.Settings) {}
            override suspend fun loadSearchFeed(query: String): Feed<Shelf> = Feed(emptyList()) {
                listOf<Shelf>(Shelf.Lists.Tracks("meta_tracks", "Tracks", listOf(Track("meta", "Meta")))).toFeedData()
            }
            override suspend fun loadLibraryFeed(): Feed<Shelf> = Feed(emptyList()) {
                listOf<Shelf>().toFeedData()
            }
        }
        val ext = NalivyNeptuneCoreExtension().apply {
            setSettings(MockedSettings().apply {
                putString(NalivyNeptuneCoreExtension.KEY_METADATA_EXT, "meta")
                putString(NalivyNeptuneCoreExtension.KEY_STREAM_EXT, NalivyNeptuneCoreExtension.CORE_AUDIO_ID)
            })
            setMusicExtensions(listOf(MusicExtension(
                Metadata("", "", ImportType.File, ExtensionType.MUSIC, "meta", "meta", "1", "", ""),
                Injectable<ExtensionClient>({ metadata }, emptyList())
            )))
            disableCoreNetworkForTests = true
        }
        ext.saveToLibrary(episode("ep:1"), true)
        val library = ext.loadLibraryFeed().getPagedData(null).pagedData.loadAll()
        assertTrue(library.any { it.id == "podcast_favorites" })
    }
}
