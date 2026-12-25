package com.hiron.ren.voice

import android.Manifest
import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Bundle
import android.service.voice.VoiceInteractionSession
import android.view.View
import android.view.WindowManager
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.core.view.WindowCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import androidx.lifecycle.LifecycleRegistry
import androidx.lifecycle.ViewModelStore
import androidx.lifecycle.ViewModelStoreOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.setViewTreeLifecycleOwner
import androidx.lifecycle.setViewTreeViewModelStoreOwner
import androidx.savedstate.SavedStateRegistry
import androidx.savedstate.SavedStateRegistryController
import androidx.savedstate.SavedStateRegistryOwner
import androidx.savedstate.setViewTreeSavedStateRegistryOwner
import com.hiron.ren.MainActivity
import com.hiron.ren.core.ren
import com.hiron.ren.service.Notifications
import com.hiron.ren.core.ApprovalAnswer
import com.hiron.ren.ui.AssistOverlay
import com.hiron.ren.ui.VoiceScreenView
import com.hiron.ren.ui.VoiceShown
import com.hiron.ren.ui.VoiceTap
import com.hiron.ren.ui.RenTheme
import kotlinx.coroutines.flow.MutableStateFlow

/**
 * The assistant overlay in the session's own window, over whatever app is showing. It starts Oubli's voice agent as
 * soon as it opens, the same live conversation as the app's talk key (two-way audio the user can interrupt), on Oubli's
 * voice screen, with [TalkService] holding the microphone; typing sends to the text agent with `ren.ask`. Both show from
 * `ren.state`, from what was said since the overlay opened. A locked phone shows the overlay's own panel, which asks to unlock. A session window is not an activity, so the session owns the lifecycle, saved state and
 * view-model store that Compose looks up from the view tree.
 */
public class RenSession(context: Context) :
    VoiceInteractionSession(context), LifecycleOwner, SavedStateRegistryOwner, ViewModelStoreOwner {

    private val registry = LifecycleRegistry(this)
    private val saved = SavedStateRegistryController.create(this)
    override val lifecycle: Lifecycle get() = registry
    override val savedStateRegistry: SavedStateRegistry get() = saved.savedStateRegistry
    override val viewModelStore: ViewModelStore = ViewModelStore()

    private val runtime get() = context.ren
    private val local = MutableStateFlow(AssistLocal())
    private var showing = false

    /** Whether Oubli's own screen was in front when the overlay opened; restored when it closes. */
    private var appWasVisible = false

    /** Set when the overlay hands over to the app, which then owns `ren.visible`. */
    private var handedOff = false

    /** Set when the lock screen closes the overlay; the conversation carries on, as a phone call does. */
    private var locking = false

    /** Approvals already pending when the overlay opened; any others are notified when it closes unseen. */
    private var knownApprovals = emptySet<String>()

    /** How many messages the chat held when the overlay opened; the screen shows what was said after. */
    private var shownFrom = 0

    override fun onCreate() {
        super.onCreate()
        saved.performRestore(null)
        registry.currentState = Lifecycle.State.CREATED
    }

    override fun onCreateContentView(): View {
        val view = ComposeView(context).apply {
            setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnLifecycleDestroyed(this@RenSession))
            setContent { RenTheme { Overlay() } }
        }
        own(view)
        getWindow().window?.let { window ->
            own(window.decorView)
            // The scrim runs edge to edge; the panel pads itself for the system bars and the keyboard, as the app
            // does with adjustResize and edge-to-edge.
            WindowCompat.setDecorFitsSystemWindows(window, false)
            @Suppress("DEPRECATION")
            window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
            WindowCompat.getInsetsController(window, window.decorView).apply {
                isAppearanceLightStatusBars = false
                isAppearanceLightNavigationBars = false
            }
        }
        return view
    }

    private fun own(view: View) {
        view.setViewTreeLifecycleOwner(this)
        view.setViewTreeSavedStateRegistryOwner(this)
        view.setViewTreeViewModelStoreOwner(this)
    }

    @Composable
    private fun Overlay() {
        val state by runtime.state.collectAsStateWithLifecycle()
        val mine by local.collectAsStateWithLifecycle()
        if (mine.locked) return AssistOverlay(AssistModel.ui(mine, state), onDismiss = ::hide)
        val presence by runtime.presence.collectAsStateWithLifecycle()
        val muted by runtime.muted.collectAsStateWithLifecycle()
        val said = state.copy(messages = state.messages.drop(shownFrom))
        val shown = VoiceShown.of(said, presence, muted, !mine.needsMic, heyOubli = false, more = listOf(OPEN to "Open Oubli"))
        VoiceScreenView(shown, runtime.voiceLevel, onTap = { tap ->
            when (tap) {
                VoiceTap.Mic -> when (shown.mic) {
                    "ready" -> if (!state.voice) talk()
                    "on" -> runtime.agent.mute(true)
                    "off" -> if (state.voice) runtime.agent.mute(false) else talk()
                    "stop" -> runtime.agent.cutIn()
                }
                VoiceTap.End -> {
                    quiet()
                    hide()
                }
                VoiceTap.Offer -> if (mine.needsMic) open(RenVoiceService.ACTION_ALLOW_MIC) else talk()
                // The fingerprint that approves needs an activity: the app asks for it.
                is VoiceTap.Answer -> if (tap.yes) open(null) else runtime.answer(tap.id, ApprovalAnswer(false))
                is VoiceTap.Send -> ask(tap.text)
                is VoiceTap.More -> if (tap.id == OPEN) open(null)
            }
        }, Modifier.fillMaxSize().imePadding())
    }

    override fun onShow(args: Bundle?, showFlags: Int) {
        super.onShow(args, showFlags)
        if (!showing) {
            showing = true
            appWasVisible = runtime.visible
            handedOff = false
            locking = false
            knownApprovals = runtime.state.value.approvals.map { it.id }.toSet()
            shownFrom = runtime.state.value.messages.size
        }
        // As with the app on screen: device tools may open apps directly, and approvals show here instead of as
        // notifications.
        runtime.visible = true
        registry.currentState = Lifecycle.State.RESUMED
        val locked = context.getSystemService(KeyguardManager::class.java)?.isDeviceLocked == true
        // "Hey Oubli" on a locked phone asks for the fingerprint first, in the app (ACTION_UNLOCK), then talks there.
        if (locked && args?.getBoolean(RenVoiceService.HEY_REN) == true) return open(RenVoiceService.ACTION_UNLOCK)
        local.value = AssistLocal(locked = locked)
        if (!locked) talk()
    }

    /** The lock screen closes the overlay (the platform's default here), and leaves the conversation on. */
    override fun onLockscreenShown() {
        locking = true
        super.onLockscreenShown()
    }

    override fun onHide() {
        leave()
        super.onHide()
    }

    override fun onDestroy() {
        leave()
        registry.currentState = Lifecycle.State.DESTROYED
        viewModelStore.clear()
        super.onDestroy()
    }

    /** Ends the voice conversation (unless the lock screen closed the overlay), and gives `ren.visible` back. */
    private fun leave() {
        if (!showing) return
        showing = false
        if (!handedOff) {
            if (!locking) quiet()
            runtime.visible = appWasVisible
            if (!appWasVisible) {
                runtime.state.value.approvals.filter { it.id !in knownApprovals }.forEach { Notifications.approval(context, it) }
            }
        }
        registry.currentState = Lifecycle.State.CREATED
    }


    /** Talks with Oubli's voice agent, as the app's talk key does, once the microphone is allowed. */
    private fun talk() {
        val typing = local.value.typing
        if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            local.value = AssistLocal(needsMic = true, typing = typing)
            return
        }
        local.value = AssistLocal(since = runtime.state.value.messages.size, typing = typing)
        runtime.agent.switchMode(AgentMode.Voice)
    }

    /** Ends the voice conversation, if one is on. */
    private fun quiet() {
        if (runtime.agent.mode == AgentMode.Voice) runtime.agent.stop()
    }


    private fun ask(text: String) {
        val request = text.trim()
        if (request.isEmpty()) return
        local.value = AssistLocal(messageId = runtime.ask(request), asked = request)
    }

    /** Opens the full app (with [action], if any) and closes the overlay. */
    private fun open(action: String?) {
        handedOff = true
        context.startActivity(Intent(context, MainActivity::class.java).setAction(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        hide()
    }
}

private const val OPEN = "open"
