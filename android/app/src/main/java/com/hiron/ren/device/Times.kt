package com.hiron.ren.device

import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit

/** Times the model sends and reads: ISO-8601, in the phone's zone unless they carry their own. */
public object Times {
    /** Epoch millis for `2026-10-26T15:00:00-06:00`, `2026-10-26T15:00` or `2026-10-26`. */
    public fun parse(value: String, zone: ZoneId = ZoneId.systemDefault()): Long = when {
        'T' !in value -> LocalDate.parse(value).atStartOfDay(zone)
        else -> when (val time = DateTimeFormatter.ISO_DATE_TIME.parseBest(value, ZonedDateTime::from, LocalDateTime::from)) {
            is ZonedDateTime -> time
            else -> LocalDateTime.from(time).atZone(zone)
        }
    }.toInstant().toEpochMilli()

    public fun format(millis: Long, zone: ZoneId = ZoneId.systemDefault()): String =
        Instant.ofEpochMilli(millis).atZone(zone).truncatedTo(ChronoUnit.SECONDS)
            .format(DateTimeFormatter.ISO_OFFSET_DATE_TIME)
}
