package dev.brahmkshatriya.echo.extension.nalivycore

import dev.brahmkshatriya.echo.extension.NalivyNeptuneCoreExtension
import org.junit.Assert.assertEquals
import org.junit.Test

class NalivyNeptuneCoreExtensionTest {

    @Test
    fun echoQualityMapsToEngine() {
        assertEquals(NalivyNeptuneCoreExtension.ENGINE_HQ, NalivyNeptuneCoreExtension.engineForEchoQuality("highest"))
        assertEquals(NalivyNeptuneCoreExtension.ENGINE_ADAPTIVE, NalivyNeptuneCoreExtension.engineForEchoQuality("medium"))
        assertEquals(NalivyNeptuneCoreExtension.ENGINE_LOSSY, NalivyNeptuneCoreExtension.engineForEchoQuality("lowest"))
        assertEquals(NalivyNeptuneCoreExtension.ENGINE_ADAPTIVE, NalivyNeptuneCoreExtension.engineForEchoQuality(null))
        assertEquals(NalivyNeptuneCoreExtension.ENGINE_ADAPTIVE, NalivyNeptuneCoreExtension.engineForEchoQuality("off"))
    }

    @Test
    fun laneOrderPutsHqLanesBeforeLossy() {
        val hq = NalivyNeptuneCoreExtension.laneOrderFor(NalivyNeptuneCoreExtension.ENGINE_ADAPTIVE)
        // Fastest lanes first: Neptune (instant miss for other artists), NetEase FLAC, Deezer FLAC, Arcod FLAC, Tido FLAC.
        assertEquals("neptune", hq.split(",").first())
        // Every HQ lane comes before every lossy lane in HQ-first engines.
        val lanes = hq.split(",")
        val firstLossy = lanes.indexOfFirst { it != "neptune" && !it.endsWith("-hq") }
        assertEquals(6, firstLossy)
        assertEquals(listOf("neptune", "netease-hq", "deezer-hq", "arcod-hq", "stash-hq", "tido-hq"), lanes.take(6))
        assertEquals("jiosaavn", lanes[6])
        assertEquals(true, hq.indexOf("youtube") > hq.indexOf("tido-hq"))
        assertEquals(true, hq.indexOf("jiosaavn") > hq.indexOf("tido-hq"))
        assertEquals(true, hq.indexOf("deezer-hq") < hq.indexOf("arcod-hq"))
        assertEquals(true, hq.indexOf("arcod-hq") < hq.indexOf("tido-hq"))
        assertEquals(true, hq.indexOf("arcod-hq") < hq.indexOf("stash-hq"))
        assertEquals(true, hq.indexOf("stash-hq") < hq.indexOf("tido-hq"))
        val lossy = NalivyNeptuneCoreExtension.laneOrderFor(NalivyNeptuneCoreExtension.ENGINE_LOSSY)
        // Fastest lossy lane first: JioSaavn, then NetEase, Deezer, YouTube, Tido.
        assertEquals("jiosaavn", lossy.split(",").first())
        assertEquals(true, lossy.indexOf("netease-lossy") < lossy.indexOf("deezer-lossy"))
        assertEquals(true, lossy.indexOf("netease-lossy") < lossy.indexOf("stash-lossy"))
        assertEquals(true, lossy.indexOf("stash-lossy") < lossy.indexOf("deezer-lossy"))
        assertEquals(true, lossy.indexOf("deezer-lossy") < lossy.indexOf("youtube"))
        assertEquals(true, lossy.indexOf("youtube") < lossy.indexOf("tido-lossy"))
        // YouTube Video is off in Echo: the YouTube lane stays but enable_ytv is false.
        assertEquals(true, hq.contains("youtube"))
        assertEquals(true, lossy.contains("youtube"))
        // Colibrì is the lossy data saver.
        assertEquals(lossy, NalivyNeptuneCoreExtension.laneOrderFor("Colibrì"))
        // Unknown or empty engine follows the HQ-first order.
        assertEquals(hq, NalivyNeptuneCoreExtension.laneOrderFor(null))
    }
}
