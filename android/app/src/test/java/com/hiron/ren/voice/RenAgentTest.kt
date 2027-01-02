package com.hiron.ren.voice

import android.Manifest
import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import com.hiron.ren.core.ApprovalAnswer
import com.hiron.ren.core.RenState
import com.hiron.ren.core.Settings
import io.elevenlabs.ConversationConfig
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.IOException
import kotlin.coroutines.EmptyCoroutineContext

/** What an ElevenLabs conversation opens on: the owner's agent, or the person's own version of it by ElevenLabs' link or token. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RenAgentTest {
    private val app = ApplicationProvider.getApplicationContext<android.app.Application>()
    private val state = MutableStateFlow(RenState())
    private var opened: ConversationConfig? = null

    private fun start(mode: AgentMode, own: suspend (AgentMode) -> ElevenLabsSession?) {
        shadowOf(app).grantPermissions(Manifest.permission.RECORD_AUDIO)
        val connect: suspend (ConversationConfig, Context) -> Nothing = { config, _ ->
            opened = config
            awaitCancellation()
        }
        RenAgent(app, Settings(app), { _, _ -> "" }, { ApprovalAnswer(false) }, state::update, CoroutineScope(EmptyCoroutineContext), null, emptyMap(), own, connect).start(mode)
        shadowOf(Looper.getMainLooper()).idle()
    }

    private val ways get() = opened?.run { listOf(agentId, signedUrl, conversationToken) }

    @Test
    fun someoneWhoPickedNothingOpensTheOwnersAgent() {
        start(AgentMode.Voice) { null }
        assertEquals(listOf(RenAgent.AGENTS[AgentMode.Voice], null, null), ways)
    }

    @Test
    fun aPickOpensThePersonsOwnVersion() {
        start(AgentMode.Text) { ElevenLabsSession(signedUrl = "wss://own") }
        assertEquals(listOf(null, "wss://own", null), ways)
        start(AgentMode.Voice) { ElevenLabsSession(conversationToken = "token") }
        assertEquals(listOf(null, null, "token"), ways)
    }

    @Test
    fun aVersionThatCannotBeOpenedSaysWhyAndNothingElseOpens() {
        start(AgentMode.Text) { throw IOException("ElevenLabs: This LLM isn't available to you.") }
        assertNull(opened)
        assertEquals("ElevenLabs: This LLM isn't available to you.", state.value.lastError)
    }
}
