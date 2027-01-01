package com.hiron.ren.device

import android.os.Handler
import android.os.Looper
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.time.Duration

/** When a page that shares the screen gets its pictures ([ScreenFrames]). */
@RunWith(RobolectricTestRunner::class)
// Robolectric's native ImageReader never runs out of pictures; its legacy one has those its surface was given.
@GraphicsMode(GraphicsMode.Mode.LEGACY)
@Config(sdk = [35])
class ScreenFramesTest {
    /** The phone has been on for a while. */
    private val main = shadowOf(Looper.getMainLooper()).apply { idleFor(Duration.ofMinutes(1)) }
    private var sent = 0

    /** The screen changes [times] times within a picture's wait of a second. */
    private fun changes(times: Int): Int {
        val screen = ScreenFrames(Handler(Looper.getMainLooper()), 1000, { sent++ }, {}).read(64, 128)
        repeat(times) {
            screen.unlockCanvasAndPost(screen.lockCanvas(null))
            main.idle()
        }
        return sent
    }

    @Test
    fun theFirstPictureGoesAtOnceAndTheLastOneWhenTheNextIsDue() {
        assertEquals(1, changes(10))
        main.idleFor(Duration.ofSeconds(1))
        assertEquals(2, sent)
    }

    @Test
    fun aStillScreenSendsNothingMore() {
        assertEquals(1, changes(1))
        main.idleFor(Duration.ofSeconds(5))
        assertEquals(1, sent)
    }
}
