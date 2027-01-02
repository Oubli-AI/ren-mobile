package com.hiron.ren.voice

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable

/*
 * What the owner's two ElevenLabs agents can run on and what a person picked for them, under ElevenLabs' own names, as Oubli's
 * server gives them (ren's `agent/api/endpoints/elevenlabs_agents.py`). The rules are Oubli desktop's (`lib/elevenlabs-agents.ts`).
 */

/** What steps in when the model in use doesn't answer (https://elevenlabs.io/docs/eleven-agents/customization/llm#backup-llm-configuration). */
@Serializable
internal sealed interface Backups {
    /** ElevenLabs picks them. */
    @Serializable
    @SerialName("default")
    data object Automatic : Backups

    @Serializable
    @SerialName("disabled")
    data object Off : Backups

    @Serializable
    @SerialName("override")
    data class Mine(val order: List<String>) : Backups
}

/** What a person picks for an agent. */
@Serializable
internal data class ElevenLabsSettings(
    val llm: String,
    @SerialName("reasoning_effort") val effort: String?,
    @SerialName("service_tier") val speed: String,
    @SerialName("backup_llm_config") val backups: Backups,
    @SerialName("cascade_timeout_seconds") val wait: Double,
    @SerialName("realtime_model") val realtime: String?,
) {
    /** What the agent runs on: its realtime model, else its LLM. */
    val model: String get() = realtime ?: llm

    /** The backups a person put in their own order. */
    val order: List<String> get() = if (backups is Backups.Mine) backups.order else emptyList()

    /** With a model tapped among the backups: last in the person's own order, or out of it. None left is off. */
    fun withBackup(id: String): ElevenLabsSettings {
        val next = if (id in order) order - id else order + id
        return copy(backups = if (next.isEmpty()) Backups.Off else Backups.Mine(next))
    }
}

@Serializable
internal data class ElevenLabsModel(
    val llm: String,
    /** One fixed release, which ElevenLabs lists beside the model that moves on. */
    @SerialName("is_checkpoint") val fixed: Boolean,
    @SerialName("max_context_limit") val context: Long,
    @SerialName("supports_image_input") val images: Boolean,
    @SerialName("available_reasoning_efforts") val efforts: List<String>? = null,
    @SerialName("available_service_tiers") val speeds: List<String>,
    /** Who bills a model that ElevenLabs runs at its maker's own address, xAI for Grok. */
    @SerialName("billed_by") val biller: String? = null,
) {
    /** Its reasoning levels, least first. Models always think (Tim, 2026-12-04), so off and next to off aren't offered. */
    val levels: List<String> get() = efforts.orEmpty().filter { it != "none" && it != "minimal" }
}

/** One agent in the model picker (`GET /elevenlabs/{kind}`): what it can run on, the owner's settings and the person's. */
@Serializable
internal data class ElevenLabsAgent(
    val models: List<ElevenLabsModel>,
    val realtime: List<String>,
    @SerialName("default") val owners: ElevenLabsSettings,
    val mine: ElevenLabsSettings,
) {
    /**
     * The person's settings with another model. The owner's model comes with the owner's level and speed. Any other keeps
     * the person's where it has them, and always gets a level, since ElevenLabs runs some models without thinking when none
     * is set: the highest for the text agent, as the owner's has, the lowest for a voice that has to answer at once
     * (https://elevenlabs.io/docs/eleven-agents/customization/llm). Backups the person never changed stay the owner's, and
     * those step in where ElevenLabs picks none itself: for a model at its maker's own address
     * (https://elevenlabs.io/docs/eleven-agents/customization/llm/llm-cascading#custom-llms).
     */
    fun withModel(id: String, mode: AgentMode): ElevenLabsSettings {
        val order = if (mine.order == backupsFor(mine.model, owners.order)) owners.order else mine.order
        val kept = if (mine.backups is Backups.Mine) mine.copy(backups = Backups.Mine(backupsFor(id, order))) else mine
        if (id == owners.model) return kept.copy(llm = owners.llm, effort = owners.effort, speed = owners.speed, realtime = owners.realtime)
        if (id in realtime) return kept.copy(realtime = id)
        val model = models.firstOrNull { it.llm == id }
        val levels = model?.levels.orEmpty()
        return kept.copy(
            llm = id,
            effort = levels.find { it == mine.effort } ?: if (mode == AgentMode.Voice) levels.firstOrNull() else levels.lastOrNull(),
            speed = model?.speeds?.find { it == mine.speed } ?: STANDARD,
            backups = if (model?.biller != null && mine.backups == Backups.Automatic) Backups.Mine(backupsFor(id, owners.order)) else kept.backups,
            realtime = null,
        )
    }
}

/** The speed every model has. */
private const val STANDARD = "standard"

/** Backups for a model: it doesn't back itself up, as long as another one does. */
internal fun backupsFor(id: String, order: List<String>): List<String> = (order - id).ifEmpty { order }

/** What opens a conversation on a person's own version of an agent: a link for a typed one, a token for a spoken one. */
@Serializable
public data class ElevenLabsSession(val signedUrl: String? = null, val conversationToken: String? = null)

/** One of ElevenLabs' realtime models, as its docs name and describe it (https://elevenlabs.io/docs/eleven-agents/customization/realtime-models). */
internal data class RealtimeModel(val name: String, val about: String)

internal val REALTIME_MODELS: Map<String, RealtimeModel> = mapOf(
    "eleven_realtime_v1_max" to
        RealtimeModel("Eleven Realtime v1 Max", "Reasons before it responds, for complex instructions and multi-step tool use. Costs more."),
    "eleven_realtime_v1_mini" to RealtimeModel("Eleven Realtime v1 Mini", "Lowest latency and cost."),
)

/** The shortest and longest wait before a backup steps in that ElevenLabs takes, in seconds. */
internal val BACKUP_WAIT: IntRange = 2..15
