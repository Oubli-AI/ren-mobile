package com.hiron.ren.ui

import android.widget.Toast
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.selection.selectable
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.outlined.Add
import androidx.compose.material.icons.outlined.CollectionsBookmark
import androidx.compose.material.icons.outlined.Android
import androidx.compose.material.icons.outlined.AutoAwesome
import androidx.compose.material.icons.outlined.Build
import androidx.compose.material.icons.outlined.CalendarToday
import androidx.compose.material.icons.outlined.Description
import androidx.compose.material.icons.outlined.Explore
import androidx.compose.material.icons.outlined.MusicNote
import androidx.compose.material.icons.outlined.Public
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.ViewWeek
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.hiron.ren.browser.Applications
import com.hiron.ren.browser.Destination
import com.hiron.ren.browser.Favorite
import com.hiron.ren.browser.Favorites
import com.hiron.ren.browser.RenApplication
import com.hiron.ren.browser.SearchLevel
import com.hiron.ren.core.RenRuntime
import kotlinx.coroutines.launch

public const val HOME_SEARCH_TAG: String = "home-search"
public const val HOME_SEARCH_HINT: String = "Ask me anything. I dare you."
public const val HOME_DISCOVER_TAG: String = "home-discover"
public const val HOME_ADD_FAVORITE_TAG: String = "home-add-favorite"

/**
 * Oubli's home page, the page a new tab opens on: the logotype, the search box with how hard the search should work,
 * Oubli desktop's destinations as a grid of icons, the favorite links and the account's apps. What is typed goes where
 * the address bar would take it; a favorite opens in this tab.
 */
@Composable
internal fun BrowserHome(runtime: RenRuntime, onGo: (String) -> Unit) {
    val p = LocalPalette.current
    var level by rememberSaveable { mutableStateOf(runtime.settings.searchLevel) }
    val favorites by runtime.favorites.list.collectAsState()
    Column(
        Modifier.fillMaxSize().background(p.bg).verticalScroll(rememberScrollState()).padding(horizontal = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Spacer(Modifier.height(48.dp))
        OubliWordmark(size = 80f)
        Spacer(Modifier.height(40.dp))
        SearchBox(onGo)
        Spacer(Modifier.height(16.dp))
        Levels(level) { option ->
            level = option
            runtime.settings.searchLevel = option
        }
        Spacer(Modifier.height(48.dp))
        Destinations(onGo)
        Spacer(Modifier.height(48.dp))
        FavoriteLinks(favorites, runtime.favorites, onGo)
        val apps by runtime.applications.list.collectAsState()
        LaunchedEffect(Unit) { runtime.applications.refresh() }
        if (apps.isNotEmpty()) {
            Spacer(Modifier.height(32.dp))
            AppLinks(apps, runtime.applications, onGo)
        }
        Spacer(Modifier.height(32.dp))
    }
}

/** How hard a search works, as words in a row: the chosen one in ink over an ink underline. */
@Composable
private fun Levels(level: SearchLevel, onPick: (SearchLevel) -> Unit) {
    val p = LocalPalette.current
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        SearchLevel.entries.forEach { option ->
            val on = option == level
            Column(
                Modifier.clip(RoundedCornerShape(Radius.card)).selectable(on, role = Role.RadioButton) { onPick(option) }
                    .padding(horizontal = 8.dp, vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Text(option.label, style = if (on) Type.caption.copy(fontWeight = FontWeight.SemiBold) else Type.caption, color = if (on) p.ink else p.muted)
                Spacer(Modifier.height(4.dp))
                Box(Modifier.width(24.dp).height(2.dp).clip(RoundedCornerShape(50)).background(if (on) p.ink else Color.Transparent))
            }
        }
    }
}

/** Oubli desktop's destinations, as its sidebar lists them, in a grid of four across. */
@Composable
private fun Destinations(onGo: (String) -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Destination.entries.chunked(4).forEach { row ->
            Row(Modifier.fillMaxWidth()) {
                row.forEach { destination ->
                    val tag = if (destination == Destination.Discover) Modifier.testTag(HOME_DISCOVER_TAG) else Modifier
                    DestinationTile(destination.icon, destination.name, { onGo(destination.address) }, Modifier.weight(1f).then(tag))
                }
                repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

/**
 * The icon Oubli desktop's sidebar draws for a destination (lucide's Compass, Users, Columns3, FileText, Calendar,
 * Music2, Hammer); the agent panel has none there, so it takes a sparkle.
 */
private val Destination.icon: ImageVector
    get() = when (this) {
        Destination.Discover -> Icons.Outlined.Explore
        Destination.Squad -> Icons.Outlined.Groups
        Destination.Execute -> Icons.Outlined.ViewWeek
        Destination.Documents -> Icons.Outlined.Description
        Destination.Library -> Icons.Outlined.CollectionsBookmark
        Destination.Calendar -> Icons.Outlined.CalendarToday
        Destination.Vibe -> Icons.Outlined.MusicNote
        Destination.Build -> Icons.Outlined.Build
        Destination.Agent -> Icons.Outlined.AutoAwesome
    }

@Composable
private fun DestinationTile(icon: ImageVector, label: String, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    Column(
        modifier.clip(RoundedCornerShape(Radius.card)).clickable(role = Role.Button, onClick = onClick).padding(vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Icon(icon, contentDescription = null, tint = p.ink, modifier = Modifier.size(24.dp))
        Text(label, style = Type.caption, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

/**
 * The search box: a flat pill with the search glyph, the field, and the go key once there is something to go to. It
 * takes an ink edge while it has focus. The hint shrinks to fit the field rather than being cut off.
 */
@Composable
private fun SearchBox(onGo: (String) -> Unit) {
    val p = LocalPalette.current
    var text by rememberSaveable { mutableStateOf("") }
    val source = remember { MutableInteractionSource() }
    val focused by source.collectIsFocusedAsState()
    val shape = RoundedCornerShape(50)
    val edge by animateColorAsState(if (focused) p.accent else Color.Transparent, tween(Motion.QUICK), label = "search-edge")
    val go = { if (text.isNotBlank()) onGo(text) }
    Row(
        Modifier.fillMaxWidth().height(56.dp).clip(shape).background(p.card).border(1.dp, edge, shape).padding(start = 20.dp, end = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Outlined.Search, contentDescription = null, tint = p.muted, modifier = Modifier.size(20.dp))
        Spacer(Modifier.width(12.dp))
        BasicTextField(
            value = text,
            onValueChange = { text = it },
            modifier = Modifier.weight(1f).testTag(HOME_SEARCH_TAG),
            singleLine = true,
            textStyle = Type.body.copy(color = p.ink),
            cursorBrush = SolidColor(p.mark),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.None, imeAction = ImeAction.Search),
            keyboardActions = KeyboardActions(onSearch = { go() }),
            interactionSource = source,
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (text.isEmpty()) {
                        BasicText(
                            HOME_SEARCH_HINT,
                            style = Type.body.copy(color = p.muted),
                            maxLines = 1,
                            autoSize = TextAutoSize.StepBased(minFontSize = 11.sp, maxFontSize = Type.body.fontSize),
                        )
                    }
                    inner()
                }
            },
        )
        Spacer(Modifier.width(8.dp))
        AnimatedVisibility(text.isNotBlank(), enter = fadeIn(tween(Motion.QUICK)), exit = fadeOut(tween(Motion.QUICK))) {
            Box(
                Modifier.size(44.dp).clip(CircleShape).background(p.accent).clickable(role = Role.Button, onClick = go)
                    .semantics { contentDescription = "Search" },
                contentAlignment = Alignment.Center,
            ) {
                Icon(Icons.AutoMirrored.Outlined.ArrowForward, contentDescription = null, tint = p.accentInk, modifier = Modifier.size(20.dp))
            }
        }
    }
}

/**
 * The favorite links as Oubli desktop's home page draws them (`FavoriteLinks.tsx`, its `dial` variant): each link a
 * favicon tile with its title underneath, then Add, here four across in the destinations' columns. Holding a tile offers
 * to remove it.
 */
@Composable
private fun FavoriteLinks(list: List<Favorite>, favorites: Favorites, onGo: (String) -> Unit) {
    var adding by rememberSaveable { mutableStateOf(false) }
    val tiles: List<Favorite?> = list + null
    Column(Modifier.fillMaxWidth().semantics { contentDescription = "Favorite links" }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
        tiles.chunked(4).forEach { row ->
            Row(Modifier.fillMaxWidth()) {
                row.forEach { favorite ->
                    if (favorite == null) AddTile(onClick = { adding = true }, Modifier.weight(1f))
                    else key(favorite.id) {
                        FavoriteTile(favorite, onOpen = { onGo(favorite.url) }, onRemove = { favorites.remove(favorite.id) }, Modifier.weight(1f))
                    }
                }
                repeat(4 - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
    if (adding) AddFavorite(favorites, onDone = { adding = false })
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun FavoriteTile(favorite: Favorite, onOpen: () -> Unit, onRemove: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    var menu by remember { mutableStateOf(false) }
    Box(modifier) {
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(Radius.card))
                .combinedClickable(role = Role.Button, onLongClickLabel = "Remove ${favorite.title}", onLongClick = { menu = true }, onClick = onOpen)
                .padding(4.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            Box(Modifier.size(48.dp).clip(CircleShape).background(p.card), contentAlignment = Alignment.Center) {
                SiteIcon(favorite.url, 20.dp)
            }
            Text(favorite.title, style = Type.caption, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
            DropdownMenuItem(text = { Text("Remove from favorites") }, onClick = {
                menu = false
                onRemove()
            })
        }
    }
}

/**
 * The apps OpenCode built for the Oubli account, as Oubli desktop's sidebar shows them: icon tiles with the name under
 * them. A web app opens in this tab; an Android app downloads and Android's installer opens on it.
 */
@Composable
private fun AppLinks(list: List<RenApplication>, applications: Applications, onGo: (String) -> Unit) {
    val p = LocalPalette.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    Eyebrow("Applications", Modifier.fillMaxWidth().padding(start = 4.dp, bottom = 8.dp), dot = false)
    LazyRow(Modifier.fillMaxWidth().semantics { contentDescription = "Applications" }, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        items(list, key = { it.id }) { app ->
            Column(
                Modifier.width(88.dp).clip(RoundedCornerShape(Radius.card)).clickable(role = Role.Button) {
                    if (!app.android) onGo(app.location)
                    else scope.launch {
                        Toast.makeText(context, "Downloading ${app.name}…", Toast.LENGTH_SHORT).show()
                        applications.install(app)?.let { Toast.makeText(context, it, Toast.LENGTH_LONG).show() }
                    }
                }.padding(4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Box(Modifier.size(48.dp).clip(CircleShape).background(p.card), contentAlignment = Alignment.Center) {
                    when {
                        app.android -> Icon(Icons.Outlined.Android, contentDescription = null, tint = p.accent, modifier = Modifier.size(24.dp))
                        // A pinned spreadsheet, at its page in Documents.
                        app.location.startsWith(Destination.Documents.address) ->
                            Icon(Icons.Outlined.Description, contentDescription = null, tint = p.accent, modifier = Modifier.size(24.dp))
                        else -> SiteIcon(app.location, 28.dp, app.icon)
                    }
                }
                Text(app.name, style = Type.caption, color = p.ink2, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}

/** [icon], else the site's icon from Google's favicon service, as Oubli desktop shows it; a globe while it loads or when it can't. */
@Composable
private fun SiteIcon(url: String, size: Dp, icon: String = "") {
    val p = LocalPalette.current
    val images = LocalImages.current
    val px = with(LocalDensity.current) { size.roundToPx() }
    val image = produceState<ImageBitmap?>(null, url, icon, images) {
        value = icon.takeIf(String::isNotBlank)?.let { images?.bitmap(it, px * 2) }
            ?: Favorites.icon(url)?.let { images?.bitmap(it, px * 2) }
    }.value
    if (image != null) Image(image, contentDescription = null, modifier = Modifier.size(size))
    else Icon(Icons.Outlined.Public, contentDescription = null, tint = p.muted, modifier = Modifier.size(size))
}

@Composable
private fun AddTile(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val p = LocalPalette.current
    Column(
        modifier.clip(RoundedCornerShape(Radius.card)).clickable(role = Role.Button, onClick = onClick)
            .padding(4.dp).testTag(HOME_ADD_FAVORITE_TAG),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(
            Modifier.size(48.dp).drawBehind {
                drawCircle(p.lineHi, style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))))
            },
            contentAlignment = Alignment.Center,
        ) {
            Icon(Icons.Outlined.Add, contentDescription = null, tint = p.muted, modifier = Modifier.size(16.dp))
        }
        Text("Add", style = Type.caption, color = p.muted)
    }
}

/** Oubli desktop's "Add a favorite": an optional title and the address, which has to be an http(s) one. */
@Composable
private fun AddFavorite(favorites: Favorites, onDone: () -> Unit) {
    val p = LocalPalette.current
    var title by rememberSaveable { mutableStateOf("") }
    var address by rememberSaveable { mutableStateOf("") }
    var error by rememberSaveable { mutableStateOf<String?>(null) }
    val save = {
        if (favorites.add(title, address) == null) error = "Enter a valid http(s) address." else onDone()
    }
    AlertDialog(
        onDismissRequest = onDone,
        containerColor = p.card,
        title = { Text("Add a favorite", style = Type.heading, color = p.ink) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                RecessedField(title, { title = it }, placeholder = "Title (optional)")
                RecessedField(
                    address,
                    {
                        address = it
                        error = null
                    },
                    placeholder = "https://…",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { save() }),
                )
                error?.let { Text(it, style = Type.caption, color = p.danger) }
            }
        },
        confirmButton = { TextButton(onClick = save) { Text("Save", style = Type.label, color = p.accent) } },
        dismissButton = { TextButton(onClick = onDone) { Text("Cancel", style = Type.label, color = p.ink2) } },
    )
}
