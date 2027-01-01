package com.hiron.ren.device

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.ZoneId
import java.time.format.DateTimeParseException

class TimesTest {
    private val denver = ZoneId.of("America/Denver")

    @Test
    fun readsTheFormsTheModelSends() {
        val expected = 1_761_512_400_000L // 2025-10-26T15:00:00-06:00
        assertEquals(expected, Times.parse("2025-10-26T15:00:00-06:00", denver))
        assertEquals(expected, Times.parse("2025-10-26T21:00:00Z", denver))
        assertEquals(expected, Times.parse("2025-10-26T15:00", denver))
        assertEquals(1_761_458_400_000L, Times.parse("2025-10-26", denver))
    }

    @Test
    fun saysWhatItCouldNotRead() {
        val refused = assertThrows(DateTimeParseException::class.java) { val _ = Times.parse("next tuesday", denver) }
        assertEquals("Text 'next tuesday' could not be parsed at index 0", refused.message)
    }

    @Test
    fun formatsInThePhonesZone() {
        assertEquals("2025-10-26T15:00:00-06:00", Times.format(1_761_512_400_000L, denver))
    }
}
