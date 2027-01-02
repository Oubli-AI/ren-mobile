package com.hiron.ren.ui

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.webkit.MimeTypeMap
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.slideInVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.BrokenImage
import androidx.compose.material.icons.outlined.Close
import androidx.compose.material.icons.outlined.Share
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import coil3.compose.SubcomposeAsyncImage
import coil3.request.ImageRequest
import coil3.size.Size
import com.hiron.ren.core.ImageResult
import com.hiron.ren.core.ren
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.Request
import okio.sink
import java.io.File
import java.io.IOException

/** Sharing results through the Android Sharesheet: an image as the picture itself, anything else as its link. */
public object Share {
    /** Under `cacheDir`, served by the FileProvider (`res/xml/file_paths.xml`); emptied before each share. */
    public const val DIR: String = "shared"

    public fun authority(context: Context): String = "${context.packageName}.files"

    public fun image(uri: Uri, title: String): Intent {
        val send = Intent(Intent.ACTION_SEND).setType("image/*")
            .putExtra(Intent.EXTRA_STREAM, uri)
            .putExtra(Intent.EXTRA_TITLE, title)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = ClipData.newRawUri(title, uri)
        return Intent.createChooser(send, title)
    }

    public fun text(title: String, url: String): Intent {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain")
            .putExtra(Intent.EXTRA_TEXT, "$title\n$url")
            .putExtra(Intent.EXTRA_TITLE, title)
        return Intent.createChooser(send, title)
    }

    /** Downloads [item]'s full image and shares it; when it can't be had, shares the title and link instead. */
    public suspend fun image(context: Context, item: ImageResult) {
        val uri = withContext(Dispatchers.IO) {
            listOfNotNull(item.properties?.url, item.thumbnail?.src).firstNotNullOfOrNull { saved(context, it) }
        }
        start(context, if (uri != null) image(uri, item.title.orEmpty()) else text(item.title.orEmpty(), item.url.orEmpty()))
    }

    public fun start(context: Context, intent: Intent) {
        try {
            context.startActivity(if (context is Activity) intent else intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: ActivityNotFoundException) {
            // Nothing on the phone can take it.
        }
    }

    /** The picture at [url] as a file other apps can read, or null when it can't be had. */
    private fun saved(context: Context, url: String): Uri? {
        val address = url.toHttpUrlOrNull() ?: return null
        try {
            context.ren.http.newCall(Request.Builder().url(address).build()).execute().use { response ->
                val body = response.body ?: return null
                val extension = body.contentType()?.takeIf { it.type == "image" }
                    ?.let { MimeTypeMap.getSingleton().getExtensionFromMimeType("${it.type}/${it.subtype}") }
                if (!response.isSuccessful || extension == null) return null
                val file = File(File(context.cacheDir, DIR).apply { deleteRecursively(); mkdirs() }, "oubli-image.$extension")
                file.sink().use { out -> val _ = body.source().readAll(out) }
                return FileProvider.getUriForFile(context, authority(context), file)
            }
        } catch (e: IOException) {
            return null
        }
    }
}

/**
 * An image result full screen: pinch to zoom, Close and Open page across the top, and a caption over a soft dark
 * fade with its number and title in the display face, its source and size in Switzer, and Share (the image itself, the
 * primary pill). A tap on the image hides or shows the caption; Back closes it.
 */
@Composable
public fun ImageViewer(item: ImageResult, n: Int, onDismiss: () -> Unit) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var scale by remember { mutableFloatStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    val zoom = rememberTransformableState { _, change, pan, _ ->
        scale = (scale * change).coerceIn(1f, 5f)
        offset = if (scale == 1f) Offset.Zero else offset + pan
    }
    var panel by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { panel = true }
    Dialog(onDismiss, DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false)) {
        Box(Modifier.fillMaxSize().background(Color.Black)) {
            SubcomposeAsyncImage(
                // The picture's own pixels, so zooming in shows more of it.
                ImageRequest.Builder(context).data(item.properties?.url ?: item.thumbnail?.src).size(Size.ORIGINAL).build(), item.title,
                Modifier.fillMaxSize().transformable(zoom)
                    .graphicsLayer { scaleX = scale; scaleY = scale; translationX = offset.x; translationY = offset.y }
                    .clickable(remember { MutableInteractionSource() }, indication = null) { panel = !panel },
                error = {
                    Box(contentAlignment = Alignment.Center) {
                        Icon(Icons.Outlined.BrokenImage, contentDescription = null, tint = p.ink2.copy(alpha = 0.6f), modifier = Modifier.size(22.dp))
                    }
                },
            )
            IconKey(Icons.Outlined.Close, "Close", onDismiss, Modifier.statusBarsPadding().padding(12.dp).align(Alignment.TopStart))
            Keycap(
                "Open page", { val _ = item.url?.let { openExternally(context, it) } }, Modifier.statusBarsPadding().padding(12.dp).align(Alignment.TopEnd),
                icon = Icons.AutoMirrored.Outlined.OpenInNew,
            )
            AnimatedVisibility(
                panel,
                Modifier.align(Alignment.BottomCenter),
                enter = slideInVertically(tween(Motion.BASE, easing = Motion.Emphasized)) { it } + fadeIn(),
            ) {
                Column(
                    Modifier.fillMaxWidth()
                        .background(Brush.verticalGradient(0f to Color.Transparent, 0.32f to p.bg.copy(alpha = 0.86f), 1f to p.bg))
                        .navigationBarsPadding().padding(start = 20.dp, end = 20.dp, top = 56.dp, bottom = 20.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    Text(
                        buildAnnotatedString {
                            withStyle(SpanStyle(color = p.ink2)) { append("$n.") }
                            append(" ${item.title.orEmpty()}")
                        },
                        style = Type.heading.copy(fontSize = 26.sp, lineHeight = 31.sp), color = p.ink, maxLines = 3, overflow = TextOverflow.Ellipsis,
                    )
                    val size = item.properties?.run { if (width != null && height != null) "$width × $height" else null }
                    val meta = listOfNotNull(item.source, size)
                    if (meta.isNotEmpty()) Text(meta.joinToString(" · "), style = Type.caption, color = p.ink2)
                    Spacer(Modifier.height(10.dp))
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Keycap("Share", { scope.launch { Share.image(context, item) } }, tone = KeyTone.Accent, icon = Icons.Outlined.Share)
                    }
                }
            }
        }
    }
}
