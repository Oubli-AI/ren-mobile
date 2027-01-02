package com.hiron.ren.ui

import androidx.annotation.DrawableRes
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.KeyboardArrowRight
import androidx.compose.material.icons.outlined.WarningAmber
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SecondaryScrollableTabRow
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRowDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.hiron.ren.R
import com.hiron.ren.core.RenRuntime
import com.hiron.ren.core.Settings
import com.hiron.ren.voice.AgentMode
import com.hiron.ren.voice.BACKUP_WAIT
import com.hiron.ren.voice.Backups
import com.hiron.ren.voice.ElevenLabsAgent
import com.hiron.ren.voice.ElevenLabsSettings
import com.hiron.ren.voice.Maker
import com.hiron.ren.voice.Provider
import com.hiron.ren.voice.REALTIME_MODELS
import com.hiron.ren.voice.backupsFor
import com.hiron.ren.voice.byMaker
import com.hiron.ren.voice.contextSize
import com.hiron.ren.voice.levelName
import com.hiron.ren.voice.makerOf
import com.hiron.ren.voice.readableModelName
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

/*
 * The model picker, as Oubli desktop has it (its `components/agent-panel/ModelPicker.tsx`): the providers along the top, the
 * model in use on a card with its reasoning and its speed, and what steps in for it. The models of a provider, under whoever
 * makes them, open over it. Everything counts as it is picked.
 */

/** A model to pick, whoever lists it; [about] is what sets it apart, in a few words. */
private data class Choice(val provider: Provider, val id: String, val name: String, val maker: Maker, val about: String = "") {
    /** Whether every one of a search's [words] is somewhere in its name, its id, its maker's name or its provider's. */
    fun matches(words: List<String>): Boolean = "$id $name ${maker.name} ${provider.label}".lowercase().let { text -> words.all { it in text } }
}

/** Models under one heading, or under none when the [name] is empty. */
private data class Group(val name: String, val maker: Maker?, val choices: List<Choice>)

/** How a model stands in a list: picked or not, its place among the backups, a word beside it, and whether it can be tapped. */
private data class Standing(val on: Boolean, val order: Int = 0, val note: String = "", val open: Boolean = true)

/** A list that is open over the model in use. */
private enum class Lists { Models, Backups }

private val VERSION = Regex("""\d+(\.\d+)?""")

/** ElevenLabs' models for an agent, the newest version first and fixed releases last; a voice's [realtime] models lead them. */
private fun groupsOf(agent: ElevenLabsAgent, realtime: Boolean): List<Group> {
    val live = if (realtime) agent.realtime.map { Choice(Provider.ElevenLabs, it, nameOf(it), makerOf(it), REALTIME_MODELS[it]?.about.orEmpty()) } else emptyList()
    val models = agent.models.map { it.fixed to Choice(Provider.ElevenLabs, it.llm, nameOf(it.llm), makerOf(it.llm), contextSize(it.context)) }
        .sortedWith(compareBy<Pair<Boolean, Choice>> { it.first }.thenByDescending { VERSION.find(it.second.name)?.value?.toDouble() ?: Double.MAX_VALUE })
    return listOf(Group("Realtime", makerOf(Provider.ElevenLabs.label), live)).filter { it.choices.isNotEmpty() } + groupsOf(models.map { it.second })
}

/** Models under their makers, where at least two makers have several. */
private fun groupsOf(choices: List<Choice>): List<Group> {
    val groups = byMaker(choices) { it.maker }
    return if (groups.count { it.first != null } < 2) listOf(Group("", null, choices)) else groups.map { (maker, made) -> Group(maker?.name ?: "More", maker, made) }
}

private fun nameOf(id: String) = REALTIME_MODELS[id]?.name ?: readableModelName(id)

/** A maker's mark. */
@get:DrawableRes
internal val Maker.logo: Int
    get() = when (id) {
        "openai" -> R.drawable.maker_openai
        "google" -> R.drawable.maker_google
        "anthropic" -> R.drawable.maker_anthropic
        "mistral" -> R.drawable.maker_mistral
        "xai" -> R.drawable.maker_xai
        "deepseek" -> R.drawable.maker_deepseek
        "alibaba" -> R.drawable.maker_alibaba
        "zai" -> R.drawable.maker_zai
        "moonshotai" -> R.drawable.maker_moonshotai
        "minimax" -> R.drawable.maker_minimax
        "nvidia" -> R.drawable.maker_nvidia
        "meta" -> R.drawable.maker_meta
        "elevenlabs" -> R.drawable.maker_elevenlabs
        "thinkingmachines" -> R.drawable.maker_thinkingmachines
        else -> R.drawable.maker_other
    }

/** What a chat runs on: whose mark it goes by, and its model with the reasoning picked for it. [revision] reads it again. */
@Composable
internal fun modelInUse(runtime: RenRuntime, revision: Int): Pair<Maker, String> {
    val provider = runtime.settings.provider
    val catalogue by runtime.strands.catalogue.collectAsStateWithLifecycle()
    val picks by runtime.picks.getValue(AgentMode.Text).state.collectAsStateWithLifecycle()
    LaunchedEffect(provider, revision) { if (provider.strands != null && runtime.strands.catalogue.value == null) runtime.strands.readModels() }
    if (provider == Provider.ElevenLabs) {
        val mine = picks.agent?.mine
        return makerOf(provider.label) to listOfNotNull(mine?.model?.let(::nameOf) ?: provider.label, mine?.effort?.let(::levelName)).joinToString(" · ")
    }
    val id = runtime.settings.textModel(provider) ?: catalogue?.defaults?.get(provider) ?: return makerOf(provider.label) to provider.label
    val level = runtime.settings.effort(provider).takeIf { it != Settings.AUTO }
    return makerOf(id, catalogue?.models?.find { it.id == id && it.provider == provider }?.ownedBy.orEmpty().ifEmpty { provider.label }) to
        listOfNotNull(nameOf(id), level?.let(::levelName)).joinToString(" · ")
}

/** What a talk with the ElevenLabs voice agent runs on, once it is known. */
@Composable
internal fun voiceModelInUse(runtime: RenRuntime): String? {
    val picks by runtime.picks.getValue(AgentMode.Voice).state.collectAsStateWithLifecycle()
    return picks.agent?.mine?.model?.let(::nameOf)
}

/**
 * The model picker in a sheet, for the composer and the voice screen; [voice] opens it on what the ElevenLabs agents talk
 * with. The provider in view as it closes is the one in use: another one ends the chat, looking through them doesn't.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ModelPickerSheet(runtime: RenRuntime, voice: Boolean = false, onDismiss: () -> Unit) {
    val p = LocalPalette.current
    var provider by rememberSaveable { mutableStateOf(runtime.settings.provider) }
    ModalBottomSheet(
        onDismissRequest = {
            runtime.choose(provider)
            onDismiss()
        },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = p.raised,
        contentColor = p.ink,
    ) {
        AgentChoice(runtime, provider, 0, Modifier.verticalScroll(rememberScrollState()).padding(bottom = 24.dp), voice, inset = 20.dp) { provider = it }
    }
}

/**
 * The picker itself, one piece for its sheet and Settings › Agents: the [provider]s, the model in use, and for ElevenLabs
 * its backups. ElevenLabs' models are those its own list names for the owner's two agents, for typing (Chat) and for
 * talking (Voice); every other provider's come from the provider itself. [inset] is the margin its parts keep from the edges
 * that the providers' row runs to.
 */
@Composable
internal fun AgentChoice(
    runtime: RenRuntime,
    provider: Provider,
    refresh: Int,
    modifier: Modifier = Modifier,
    voice: Boolean = false,
    inset: Dp = 0.dp,
    onProvider: (Provider) -> Unit,
) {
    val settings = runtime.settings
    var mode by rememberSaveable { mutableStateOf(if (voice) AgentMode.Voice else AgentMode.Text) }
    var list by rememberSaveable { mutableStateOf<Lists?>(null) }
    var attempt by remember { mutableIntStateOf(0) }
    LaunchedEffect(refresh, attempt) {
        runtime.picks.values.forEach { launch { it.load() } }
        runtime.strands.readModels()
    }
    val catalogue by runtime.strands.catalogue.collectAsStateWithLifecycle()
    val picks = AgentMode.entries.associateWith { runtime.picks.getValue(it).state.collectAsStateWithLifecycle().value }.getValue(mode)
    val agent = picks.agent
    val eleven = provider == Provider.ElevenLabs
    val groups = remember(catalogue, agent?.models, agent?.realtime, mode) {
        Provider.entries.associateWith { host ->
            if (host == Provider.ElevenLabs) agent?.let { groupsOf(it, realtime = mode == AgentMode.Voice) }.orEmpty()
            else groupsOf(catalogue?.models.orEmpty().filter { it.provider == host }.map { Choice(host, it.id, nameOf(it.id), makerOf(it.id, it.ownedBy.ifEmpty { host.label })) })
        }
    }
    val failures = catalogue?.errors.orEmpty() + listOfNotNull(picks.error?.let { Provider.ElevenLabs to it })

    // What is kept for the other providers' models, read again after every choice.
    var choices by remember(refresh) { mutableIntStateOf(0) }
    val defaults = catalogue?.defaults.orEmpty()
    val picked = remember(provider, choices) { settings.textModel(provider) }
    val effort = remember(provider, choices) { settings.effort(provider) }
    val used = if (eleven) agent?.mine?.model else picked ?: defaults[provider]
    val save = { pick: ElevenLabsSettings -> runtime.picks.getValue(mode).save(pick) }
    fun choose(host: Provider, id: String?, level: String) {
        runtime.chooseModel(host, id.takeIf { it != defaults[host] })
        runtime.chooseEffort(host, level)
        choices++
    }

    Column(modifier) {
        ProviderTabs(provider, groups.mapValues { (_, listed) -> listed.sumOf { it.choices.size } }, failures.keys, inset, onProvider)
        Column(Modifier.padding(horizontal = inset).padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
            if (eleven) Segments(listOf(AgentMode.Text to "Chat", AgentMode.Voice to "Voice"), mode, Modifier.fillMaxWidth()) { mode = it }
            val more = groups.getValue(provider).sumOf { it.choices.size }.let { if (it > 0) "All $it models" else "All models" }
            val open = { list = Lists.Models }
            if (eleven) {
                ElevenLabsCard(agent, waits = runtime.pickWaits(mode), mode, more, open, save)
            } else {
                val made = groups.getValue(provider).flatMap { it.choices }.find { it.id == used }?.maker ?: makerOf(used.orEmpty().ifEmpty { provider.label }, provider.label)
                val home = makerOf(provider.label)
                Card(
                    made, used?.let(::nameOf) ?: "Default model", if (used != null && made != home) "On ${provider.label}" else "",
                    picked = (picked != null || effort != Settings.AUTO).takeIf { provider in defaults }, onReset = { choose(provider, null, Settings.AUTO) }, more, open,
                ) { Reasoning(runtime, provider, used, effort, attempt) { choose(provider, used, it) } }
            }
            failures[provider]?.let { Trouble(it) { attempt++ } }
            if (eleven && agent != null) BackupsInUse(agent.mine, onEdit = { list = Lists.Backups }, save)
        }
    }

    val inUse = { choice: Choice -> choice.provider == provider && choice.id == used }
    when (list) {
        Lists.Models -> ModelSheet(
            "${provider.label} models", "Search every model", provider, groups, start = used,
            empty = failures[provider] ?: if (if (eleven) agent == null else catalogue == null) "Loading models…" else "No models here.",
            onDismiss = { list = null },
            standing = { choice ->
                val usual = if (choice.provider == Provider.ElevenLabs) agent?.owners?.model else defaults[choice.provider]
                Standing(inUse(choice), note = if (choice.id == usual) "Default" else "")
            },
        ) { choice ->
            if (inUse(choice)) return@ModelSheet
            if (choice.provider != Provider.ElevenLabs) choose(choice.provider, choice.id, Settings.AUTO)
            else if (agent != null) save(agent.withModel(choice.id, mode))
            if (choice.provider != provider) onProvider(choice.provider)
        }
        Lists.Backups -> if (agent != null) {
            // The person's own order outlasts a look at the others.
            var kept by remember { mutableStateOf(agent.mine.order) }
            val mine = agent.mine
            val own = mine.backups as? Backups.Mine ?: Backups.Mine(backupsFor(mine.model, kept.ifEmpty { agent.owners.order }))
            // Only a model ElevenLabs runs itself can be a backup, or be given some by it (https://elevenlabs.io/docs/eleven-agents/customization/llm/llm-cascading#custom-llms).
            val (hosted, outside) = agent.models.partition { it.biller == null }
            val automatic = (Backups.Automatic to "Automatic").takeIf { outside.none { it.llm == mine.llm } }
            ModelSheet(
                if (mode == AgentMode.Voice) "Backups for voice" else "Backups for chat", "Search backups", provider,
                remember(agent.models) { mapOf(Provider.ElevenLabs to groupsOf(agent.copy(models = hosted), realtime = false)) }, start = mine.order.firstOrNull(),
                empty = "No models here.", onDismiss = { list = null }, several = true,
                top = {
                    Segments(listOfNotNull(own to "My order", automatic, Backups.Off to "Off"), mine.backups, Modifier.fillMaxWidth()) {
                        if (mine.order.isNotEmpty()) kept = mine.order
                        save(mine.copy(backups = it))
                    }
                },
                standing = { choice ->
                    val order = mine.order.indexOf(choice.id) + 1
                    Standing(order > 0, order, if (choice.id == mine.model) "In use" else "", open = choice.id != mine.model)
                },
            ) { save(mine.withBackup(it.id)) }
        }
        null -> {}
    }
}

/** The providers on Material's own tabs, each with how many models it has, or a red dot when they couldn't be read. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ProviderTabs(provider: Provider, sizes: Map<Provider, Int>, failed: Set<Provider>, inset: Dp, onChoose: (Provider) -> Unit) {
    val p = LocalPalette.current
    SecondaryScrollableTabRow(
        provider.ordinal,
        containerColor = Color.Transparent,
        contentColor = p.ink,
        edgePadding = (inset - TAB_INSET).coerceAtLeast(0.dp),
        indicator = { TabRowDefaults.SecondaryIndicator(Modifier.tabIndicatorOffset(provider.ordinal).padding(horizontal = TAB_INSET), 2.dp, p.ink) },
        divider = { Rule() },
        minTabWidth = 0.dp,
    ) {
        Provider.entries.forEach { host ->
            val on = host == provider
            val count = sizes[host] ?: 0
            Tab(on, { if (!on) onChoose(host) }, Modifier.height(48.dp), selectedContentColor = p.ink, unselectedContentColor = p.muted) {
                Row(Modifier.padding(horizontal = TAB_INSET), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(host.label, style = Type.label, maxLines = 1)
                    if (host in failed) SignalDot(p.danger, Modifier.semantics { contentDescription = "Failed" })
                    else if (count > 0) Text("$count", style = Type.mono.copy(fontSize = 11.sp), modifier = Modifier.alpha(0.6f))
                }
            }
        }
    }
}

/** The room on either side of a provider's name. */
private val TAB_INSET = 10.dp

/** A quiet key at the end of a line, its words ending where the line does. */
@Composable
private fun EndKey(text: String, onClick: () -> Unit, modifier: Modifier = Modifier) = TextKey(text, onClick, modifier.offset(x = 10.dp))

@Composable
internal fun Logo(maker: Maker, tint: Color, size: Dp = 16.dp): Unit = Icon(painterResource(maker.logo), contentDescription = null, tint = tint, modifier = Modifier.size(size))

/**
 * The model in use, in the view's largest type on the opposite ground: bone on ink, or ink on bone. [picked] says that it is
 * the person's own pick and not the default; null where no default is known. [controls] are on the card's own ground.
 */
@Composable
private fun Card(
    maker: Maker,
    name: String,
    facts: String,
    picked: Boolean?,
    onReset: () -> Unit,
    more: String,
    onMore: () -> Unit,
    controls: @Composable ColumnScope.() -> Unit = {},
) {
    val page = LocalPalette.current
    CompositionLocalProvider(LocalPalette provides if (page.dark) LightPalette else DarkPalette) {
        val p = LocalPalette.current
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(Radius.panel)).background(page.accent)
                .animateContentSize(tween(Motion.BASE, easing = Motion.Emphasized)).padding(20.dp),
        ) {
            Row(Modifier.heightIn(min = 44.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Box(Modifier.size(40.dp).clip(RoundedCornerShape(11.dp)).background(Color.White), contentAlignment = Alignment.Center) { Logo(maker, LightPalette.ink, 20.dp) }
                Column(Modifier.weight(1f)) {
                    Text(maker.name, style = Type.label, color = p.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (picked != null) Text(if (picked) "Your pick" else "Default", style = Type.caption, color = p.ink2)
                }
                if (picked == true) EndKey("Reset", onReset)
            }
            Text(
                name, style = Type.display.copy(fontWeight = FontWeight.Medium, fontSize = 32.sp, lineHeight = 33.sp, letterSpacing = Type.heading.letterSpacing), color = p.ink,
                modifier = Modifier.padding(top = 16.dp).semantics { heading() },
            )
            if (facts.isNotEmpty()) Text(facts, style = Type.caption, color = p.ink2, modifier = Modifier.padding(top = 8.dp))
            Row(
                Modifier.padding(top = 16.dp).fillMaxWidth().height(44.dp).clip(RoundedCornerShape(50)).background(p.tile)
                    .clickable(role = Role.Button, onClick = onMore).padding(start = 18.dp, end = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(more, style = Type.caption, color = p.ink)
                Icon(Icons.AutoMirrored.Outlined.KeyboardArrowRight, contentDescription = null, tint = p.ink, modifier = Modifier.size(20.dp))
            }
            controls()
        }
    }
}

/** What the ElevenLabs agent for [mode] runs on for the person here. [waits] says the conversation that is on goes on without it. */
@Composable
private fun ElevenLabsCard(agent: ElevenLabsAgent?, waits: Boolean, mode: AgentMode, more: String, onMore: () -> Unit, onChange: (ElevenLabsSettings) -> Unit) {
    val label = Provider.ElevenLabs.label
    if (agent == null) return Card(makerOf(label), label, "", picked = null, onReset = {}, more, onMore)
    val mine = agent.mine
    val model = agent.models.find { it.llm == mine.model }
    val facts = if (mine.realtime != null) listOfNotNull(REALTIME_MODELS[mine.realtime]?.about, "ElevenLabs sets its reasoning and speed.").joinToString(" ")
    else listOfNotNull(model?.let { "${contextSize(it.context)} context" }, "Sees images".takeIf { model?.images == true }, model?.biller?.let { "Billed by $it" }).joinToString(" · ")
    Card(makerOf(mine.model), nameOf(mine.model), facts, picked = mine != agent.owners, onReset = { onChange(agent.owners) }, more, onMore) {
        val p = LocalPalette.current
        if (waits) Text(if (mode == AgentMode.Voice) "Counts from your next talk." else "Counts from your next chat.", style = Type.caption, color = p.ink, modifier = Modifier.padding(top = 16.dp))
        if (mine.realtime != null || model == null) return@Card
        if (model.levels.isNotEmpty()) {
            Dial("Reasoning", model.levels.map { it to levelName(it) }, mine.effort.orEmpty(), Modifier.padding(top = 24.dp), p.mark) { onChange(mine.copy(effort = it)) }
        }
        if (model.speeds.size > 1) {
            Row(Modifier.fillMaxWidth().padding(top = 20.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("Speed", style = Type.caption, color = p.ink2)
                Segments(model.speeds.map { it to levelName(it) }, mine.speed, Modifier.width(200.dp)) { onChange(mine.copy(speed = it)) }
            }
        }
    }
}

/** The reasoning of a [provider]'s [model]: Auto, the model's own, then the levels the provider lists for it. */
@Composable
private fun Reasoning(runtime: RenRuntime, provider: Provider, model: String?, effort: String, attempt: Int, onChange: (String) -> Unit) {
    val p = LocalPalette.current
    // Until they are known the dial says only where it stands.
    var levels by remember(provider, model) { mutableStateOf<List<String>?>(null) }
    var failure by remember(provider, model) { mutableStateOf<String?>(null) }
    var again by remember(provider, model) { mutableIntStateOf(0) }
    LaunchedEffect(provider, model, attempt, again) {
        if (model == null) return@LaunchedEffect
        try {
            levels = runtime.strands.efforts(provider, model)
            failure = null
        } catch (e: Exception) {
            if (e is CancellationException) throw e
            failure = "Reasoning levels unavailable. ${e.message.orEmpty()}"
        }
    }
    val stops = levels?.let { listOf(Settings.AUTO) + it } ?: listOf(effort)
    Dial("Reasoning", stops.map { it to levelName(it) }, effort, Modifier.padding(top = 24.dp), p.mark, onChange)
    failure?.let { Trouble(it, Modifier.padding(top = 16.dp)) { again++ } }
}

/** Why a list couldn't be read or a pick wasn't kept, in the words it came with. */
@Composable
private fun Trouble(reason: String, modifier: Modifier = Modifier, onRetry: () -> Unit) {
    Column(modifier) {
        InfoStrip(reason, icon = Icons.Outlined.WarningAmber, tone = Tone.Amber)
        TextKey("Try again", onRetry, Modifier.offset(x = (-10).dp))
    }
}

/** What steps in when the model in use doesn't answer, in order, and how long it has before they do. */
@Composable
private fun BackupsInUse(settings: ElevenLabsSettings, onEdit: () -> Unit, onChange: (ElevenLabsSettings) -> Unit) {
    val p = LocalPalette.current
    Column {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Text("Backups", style = Type.heading, color = p.ink, modifier = Modifier.semantics { heading() })
            EndKey("Edit", onEdit, Modifier.semantics { contentDescription = "Edit the backups" })
        }
        settings.order.forEachIndexed { index, id ->
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("${index + 1}", style = Type.mono, color = p.muted, modifier = Modifier.width(12.dp))
                Logo(makerOf(id), p.ink)
                Text(nameOf(id), style = Type.label, color = p.ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Rule()
        }
        if (settings.order.isEmpty()) Text(if (settings.backups == Backups.Off) "Off. If the model fails, the answer stops." else "ElevenLabs picks them.", style = Type.body, color = p.ink2)
        // A realtime model hands over on its own.
        if (settings.backups != Backups.Off && settings.realtime == null) {
            Dial("Step in after", BACKUP_WAIT.map { "$it" to "$it seconds" }, "${settings.wait.roundToInt()}", Modifier.padding(top = 20.dp)) { onChange(settings.copy(wait = it.toDouble())) }
        }
    }
}

/**
 * Models to choose from, over the picker: a search, their makers, and the models of the [provider] in view. A search goes
 * through [all] the providers, the one in view first. It starts at the model it opened on ([start]). Picking one closes it,
 * unless [several] can be picked. [empty] is what stands in an empty list; [top] is what goes over the search.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ModelSheet(
    title: String,
    hint: String,
    provider: Provider,
    all: Map<Provider, List<Group>>,
    start: String?,
    empty: String,
    onDismiss: () -> Unit,
    several: Boolean = false,
    top: @Composable () -> Unit = {},
    standing: (Choice) -> Standing,
    onPick: (Choice) -> Unit,
) {
    val p = LocalPalette.current
    val scope = rememberCoroutineScope()
    val sheet = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val close = { val _ = scope.launch { sheet.hide() }.invokeOnCompletion { onDismiss() } }
    var query by rememberSaveable { mutableStateOf("") }
    var maker by rememberSaveable { mutableStateOf("") }
    val own = all.getValue(provider)
    val words = query.lowercase().split(' ').filter { it.isNotEmpty() }
    val shown = if (words.isEmpty()) own.filter { maker.isEmpty() || it.name == maker }
    else (listOf(provider) + (all.keys - provider)).map { host ->
        Group(host.label, makerOf(host.label), all.getValue(host).flatMap { it.choices }.filter { it.matches(words) })
    }.filter { it.choices.isNotEmpty() }
    val at = rememberLazyListState(remember { own.lineOf(start) })
    LaunchedEffect(query, maker) { if (query.isNotEmpty() || maker.isNotEmpty()) at.scrollToItem(0) }
    ModalBottomSheet(onDismiss, sheetState = sheet, containerColor = p.raised, contentColor = p.ink) {
        Column(Modifier.fillMaxWidth().fillMaxHeight(0.9f)) {
            Column(Modifier.padding(horizontal = 20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                    Text(title, style = Type.heading, color = p.ink, modifier = Modifier.weight(1f).semantics { heading() })
                    EndKey("Done", close)
                }
                top()
                RecessedField(query, { query = it }, placeholder = hint)
            }
            if (words.isEmpty() && own.size > 1) {
                ChipRail(Modifier.padding(top = 12.dp)) {
                    item { FilterChip("All", maker.isEmpty(), { maker = "" }) }
                    items(own) { group -> FilterChip(group.name, maker == group.name, { maker = group.name }, leading = group.maker?.let { painterResource(it.logo) }) }
                }
            }
            LazyColumn(Modifier.fillMaxWidth().weight(1f).padding(top = 8.dp), at, PaddingValues(start = 8.dp, end = 8.dp, bottom = 24.dp)) {
                if (shown.all { it.choices.isEmpty() }) item { Text(if (words.isEmpty()) empty else "No models match.", style = Type.body, color = p.ink2, modifier = Modifier.padding(12.dp)) }
                shown.forEach { group ->
                    if (group.name.isNotEmpty()) stickyHeader { Heading(group) }
                    // A model shows its maker where the ones around it have others.
                    val mixed = group.choices.any { it.maker != (group.maker ?: group.choices.first().maker) }
                    items(group.choices) { choice ->
                        ModelRow(choice, standing(choice), logo = mixed, several) {
                            onPick(choice)
                            if (!several) close()
                        }
                    }
                }
            }
        }
    }
}

/** Where a list starts, so that the model it opens on is in view: at its heading, or with the heading over a line further up. */
private fun List<Group>.lineOf(id: String?): Int {
    val lines = flatMap { group -> List(if (group.name.isEmpty()) 0 else 1) { "" } + group.choices.map { it.id } }
    val line = lines.indexOf(id)
    return (if (lines.getOrNull(line - 1) == "") line - 1 else line - 2).coerceAtLeast(0)
}

@Composable
private fun Heading(group: Group) {
    val p = LocalPalette.current
    Row(
        Modifier.fillMaxWidth().background(p.raised).padding(start = 12.dp, end = 12.dp, top = 18.dp, bottom = 8.dp).semantics(mergeDescendants = true) { heading() },
        horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically,
    ) {
        group.maker?.let { Logo(it, p.ink) }
        Text(group.name, style = Type.heading.copy(fontSize = 18.sp, lineHeight = 22.sp), color = p.ink)
        Rule(Modifier.weight(1f))
        Text("${group.choices.size}", style = Type.mono, color = p.muted)
    }
}

@Composable
private fun ModelRow(choice: Choice, standing: Standing, logo: Boolean, several: Boolean, onClick: () -> Unit) {
    val p = LocalPalette.current
    val ink = if (standing.on) p.accentInk else p.ink
    // A sentence needs lines of its own; a size stands at the end of the name's.
    val sentence = ' ' in choice.about
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).alpha(if (standing.open) 1f else 0.5f).clip(RoundedCornerShape(Radius.card))
            .background(if (standing.on) p.accent else Color.Transparent)
            .then(
                if (several) Modifier.toggleable(standing.on, standing.open, Role.Checkbox) { onClick() }
                else Modifier.selectable(standing.on, standing.open, Role.RadioButton, onClick = onClick),
            )
            .padding(horizontal = 12.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = if (sentence) Alignment.Top else Alignment.CenterVertically,
    ) {
        if (logo) Logo(choice.maker, ink)
        Column(Modifier.weight(1f)) {
            Text(choice.name, style = Type.label, color = ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sentence) Text(choice.about, style = Type.caption.copy(fontWeight = FontWeight.Normal), color = ink.copy(alpha = 0.7f))
        }
        if (standing.note.isNotEmpty()) Text(standing.note, style = Type.caption, color = ink.copy(alpha = 0.7f))
        if (standing.order > 0) Text("${standing.order}", style = Type.mono, color = ink)
        else if (!sentence && choice.about.isNotEmpty()) Text(choice.about, style = Type.mono, color = ink.copy(alpha = 0.6f))
    }
}
