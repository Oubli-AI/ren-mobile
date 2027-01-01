package com.hiron.ren.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.io.File

/** The reminders on the phone: kept on disk, listed soonest first, gone once taken off. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RemindersTest {
    @get:Rule
    val folder: TemporaryFolder = TemporaryFolder()

    private lateinit var store: ReminderStore

    @Before
    fun open() {
        store = ReminderStore(File(folder.root, "reminders.json"))
    }

    @Test
    fun areKeptOnDiskAndListedSoonestFirst() {
        store.put("b", "Call Dana", 2_000)
        store.put("a", "Lunch", 1_000)
        val kept = ReminderStore(File(folder.root, "reminders.json")).all()
        assertEquals(listOf("Lunch", "Call Dana"), List(kept.length()) { kept.getJSONObject(it).getString("text") })
        assertTrue(store.remove("a"))
        assertFalse(store.remove("a"))
        assertNull(store.get("a"))
    }

    @Test
    fun aTimeThatHasPassedIsRefused() {
        val reminders = Reminders(RuntimeEnvironment.getApplication(), store)
        val refused = assertThrows(IllegalStateException::class.java) { val _ = reminders.create("Lunch", "2020-01-01T12:00:00Z") }
        assertEquals("That time (${Times.format(1_577_880_000_000L)}) has already passed.", refused.message)
        assertEquals(0, store.all().length())
    }
}
