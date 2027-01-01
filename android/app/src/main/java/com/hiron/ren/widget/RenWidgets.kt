package com.hiron.ren.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.text.Html
import android.widget.RemoteViews
import com.hiron.ren.MainActivity
import com.hiron.ren.R
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.core.RenState
import com.hiron.ren.core.ren
import com.hiron.ren.ui.Quick
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import org.commonmark.parser.Parser
import org.commonmark.renderer.html.HtmlRenderer

/** The 4x1 search bar: search with Oubli, or tap the voice key to talk. */
public class SearchWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray): Unit = RenWidgets.render(context, manager, ids, panel = false)
}

/** The 4x2 panel: status, Oubli's latest reply, the ask bar and quick keys. */
public class PanelWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray): Unit = RenWidgets.render(context, manager, ids, panel = true)
}

/** What the widgets show: Oubli's last reply as it wrote it, in Markdown, and how many requests wait for an OK. */
public data class WidgetSnapshot(val lastReply: String, val waiting: Int)

public object RenWidgets {
    public const val ACTION_LISTEN: String = "com.hiron.ren.action.LISTEN"
    public const val ACTION_TYPE: String = "com.hiron.ren.action.TYPE"
    public const val ACTION_QUICK: String = "com.hiron.ren.action.QUICK"
    public const val ACTION_SEARCH: String = "com.hiron.ren.action.SEARCH"

    private val markdown = Parser.builder().build()
    private val html = HtmlRenderer.builder().build()

    /** Keeps every placed widget in step with the runtime. */
    public fun follow(context: Context, runtime: RenRuntime) {
        val app = context.applicationContext
        CoroutineScope(SupervisorJob() + Dispatchers.Default).launch {
            runtime.state.map(::snapshotOf).distinctUntilChanged().collect { refresh(app) }
        }
    }

    public fun snapshotOf(state: RenState): WidgetSnapshot = WidgetSnapshot(
        lastReply = state.messages.lastOrNull { !it.fromUser && !it.system && it.text.isNotBlank() }?.text.orEmpty(),
        waiting = state.approvals.size,
    )

    public fun refresh(context: Context) {
        val manager = AppWidgetManager.getInstance(context) ?: return
        render(context, manager, manager.getAppWidgetIds(ComponentName(context, SearchWidget::class.java)), panel = false)
        render(context, manager, manager.getAppWidgetIds(ComponentName(context, PanelWidget::class.java)), panel = true)
    }

    public fun render(context: Context, manager: AppWidgetManager, ids: IntArray, panel: Boolean) {
        if (ids.isEmpty()) return
        val views = views(context, snapshotOf(context.ren.state.value), panel)
        ids.forEach { manager.updateAppWidget(it, views) }
    }

    public fun views(context: Context, snap: WidgetSnapshot, panel: Boolean): RemoteViews {
        val views = RemoteViews(context.packageName, if (panel) R.layout.widget_panel else R.layout.widget_search)
        val (colour, label) = when {
            snap.waiting > 0 -> R.color.ren_amber to "${snap.waiting} waiting"
            else -> R.color.ren_ok to "Ready"
        }
        // Widgets can't take typing, so the search bar opens Oubli's search, and the panel's bar the composer, in the app.
        views.setOnClickPendingIntent(R.id.ask, if (panel) open(context, ACTION_TYPE, 1) else open(context, ACTION_SEARCH, 3))
        views.setOnClickPendingIntent(R.id.head, open(context, null, 0))
        views.setOnClickPendingIntent(R.id.mic, open(context, ACTION_LISTEN, 2))
        if (panel) {
            views.setInt(R.id.status, "setColorFilter", context.getColor(colour))
            views.setTextViewText(R.id.status_text, label)
            views.setTextViewText(
                R.id.last,
                when {
                    snap.waiting > 0 -> context.resources.getQuantityString(R.plurals.widget_needs_ok, snap.waiting, snap.waiting)
                    snap.lastReply.isNotBlank() -> Html.fromHtml(html.render(markdown.parse(snap.lastReply)), Html.FROM_HTML_MODE_COMPACT).toString().trim()
                    else -> context.getString(R.string.widget_waiting)
                },
            )
            views.setOnClickPendingIntent(R.id.last, open(context, null, 0))
            mapOf(
                R.id.key_catchup to Quick.CatchUp, R.id.key_myday to Quick.MyDay,
                R.id.key_texts to Quick.Texts, R.id.key_calls to Quick.Calls,
            ).forEach { (id, quick) ->
                views.setOnClickPendingIntent(id, open(context, ACTION_QUICK, 10 + quick.ordinal, Uri.parse("ren://quick/${quick.name}")))
            }
        }
        return views
    }

    private fun open(context: Context, action: String?, code: Int, data: Uri? = null): PendingIntent {
        val intent = Intent(context, MainActivity::class.java).setAction(action).setData(data)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        return PendingIntent.getActivity(context, code, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
}
