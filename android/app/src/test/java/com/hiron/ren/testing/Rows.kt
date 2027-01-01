package com.hiron.ren.testing

import android.content.ContentProvider
import android.content.ContentUris
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri

/** Stands where one of the phone's content providers stands: [rows] answers a query by column name, and what was asked and saved is kept. */
class Rows : ContentProvider() {
    val asked: MutableList<Uri> = mutableListOf()
    val saved: MutableList<Pair<Uri, ContentValues>> = mutableListOf()
    var rows: (Uri) -> List<Map<String, Any?>> = { emptyList() }

    override fun onCreate(): Boolean = true

    override fun query(uri: Uri, projection: Array<String>?, selection: String?, selectionArgs: Array<String>?, sortOrder: String?): Cursor {
        asked += uri
        val columns = requireNotNull(projection)
        return MatrixCursor(columns).apply { rows(uri).forEach { row -> addRow(columns.map(row::get)) } }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri {
        saved += uri to requireNotNull(values)
        return ContentUris.withAppendedId(uri, saved.size.toLong())
    }

    override fun getType(uri: Uri): String? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<String>?): Int = 0

    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<String>?): Int = 0
}
