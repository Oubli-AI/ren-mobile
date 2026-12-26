(function webpackUniversalModuleDefinition(root, factory) {
	if(typeof exports === 'object' && typeof module === 'object')
		module.exports = factory();
	else if(typeof define === 'function' && define.amd)
		define([], factory);
	else if(typeof exports === 'object')
		exports["rive"] = factory();
	else
		root["rive"] = factory();
})(this, () => {
return /******/ (() => { // webpackBootstrap
/******/ 	var __webpack_modules__ = ([
/* 0 */,
/* 1 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   Animation: () => (/* reexport safe */ _Animation__WEBPACK_IMPORTED_MODULE_0__.Animation)
/* harmony export */ });
/* harmony import */ var _Animation__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(2);



/***/ }),
/* 2 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   Animation: () => (/* binding */ Animation)
/* harmony export */ });
/**
 * Represents an animation that can be played on an Artboard.
 * Wraps animations and instances from the runtime and keeps track of playback state.
 *
 * The `Animation` class manages the state and behavior of a single animation instance,
 * including its current time, loop count, and ability to scrub to a specific time.
 *
 * The class provides methods to advance the animation, apply its interpolated keyframe
 * values to the Artboard, and clean up the underlying animation instance when the
 * animation is no longer needed.
 */
class Animation {
    /**
     * Constructs a new animation
     * @constructor
     * @param {any} animation: runtime animation object
     * @param {any} instance: runtime animation instance object
     */
    constructor(animation, artboard, runtime, playing) {
        this.animation = animation;
        this.artboard = artboard;
        this.playing = playing;
        this.loopCount = 0;
        /**
         * The time to which the animation should move to on the next render.
         * If not null, the animation will scrub to this time instead of advancing by the given time.
         */
        this.scrubTo = null;
        this.instance = new runtime.LinearAnimationInstance(animation, artboard);
    }
    /**
     * Returns the animation's name
     */
    get name() {
        return this.animation.name;
    }
    /**
     * Returns the animation's name
     */
    get time() {
        return this.instance.time;
    }
    /**
     * Sets the animation's current time
     */
    set time(value) {
        this.instance.time = value;
    }
    /**
     * Returns the animation's loop type
     */
    get loopValue() {
        return this.animation.loopValue;
    }
    /**
     * Indicates whether the animation needs to be scrubbed.
     * @returns `true` if the animation needs to be scrubbed, `false` otherwise.
     */
    get needsScrub() {
        return this.scrubTo !== null;
    }
    /**
     * Advances the animation by the give time. If the animation needs scrubbing,
     * time is ignored and the stored scrub value is used.
     * @param time the time to advance the animation by if no scrubbing required
     */
    advance(time) {
        if (this.scrubTo === null) {
            this.instance.advance(time);
        }
        else {
            this.instance.time = 0;
            this.instance.advance(this.scrubTo);
            this.scrubTo = null;
        }
    }
    /**
     * Apply interpolated keyframe values to the artboard. This should be called after calling
     * .advance() on an animation instance so that new values are applied to properties.
     *
     * Note: This does not advance the artboard, which updates all objects on the artboard
     * @param mix - Mix value for the animation from 0 to 1
     */
    apply(mix) {
        this.instance.apply(mix);
    }
    /**
     * Deletes the backing Wasm animation instance; once this is called, this
     * animation is no more.
     */
    cleanup() {
        this.instance.delete();
    }
}


/***/ }),
/* 3 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   XRUnavailableError: () => (/* binding */ XRUnavailableError)
/* harmony export */ });
/** Why `enterXR` could not start a session. `cause` is the browser's own error, if any. */
class XRUnavailableError extends Error {
    constructor(message, cause) {
        super(message);
        this.cause = cause;
        this.name = "XRUnavailableError";
        // An es5 build loses the subclass, which instanceof needs.
        Object.setPrototypeOf(this, XRUnavailableError.prototype);
    }
}


/***/ }),
/* 4 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   XRDriver: () => (/* binding */ XRDriver),
/* harmony export */   xrModeFor: () => (/* binding */ xrModeFor)
/* harmony export */ });
/* harmony import */ var _xr__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(3);

const kViewFloats = 12;
const kInputFloats = 24;
// A hand's joints as the runtime wants them: 26, each a position, an
// orientation and a radius. WebXR has the 25 after the palm, in this order.
const kJoints = 26;
const kJointFloats = 8;
const kWebJoints = [
    "wrist",
    "thumb-metacarpal",
    "thumb-phalanx-proximal",
    "thumb-phalanx-distal",
    "thumb-tip",
    ...["index", "middle", "ring", "pinky"].flatMap((finger) => [
        `${finger}-finger-metacarpal`,
        `${finger}-finger-phalanx-proximal`,
        `${finger}-finger-phalanx-intermediate`,
        `${finger}-finger-phalanx-distal`,
        `${finger}-finger-tip`,
    ]),
];
const kMiddleMetacarpal = 11;
const kMiddleProximal = 12;
// Draws each view's image into the texture a WebXR session on WebGPU hands
// over for it, whatever that texture's format or layout.
class XRGPUViews {
    constructor(device, binding, format) {
        this.device = device;
        this.binding = binding;
        this.shown = new WeakMap();
        const module = device.createShaderModule({
            code: `
struct Corner { @builtin(position) position: vec4f, @location(0) uv: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> Corner {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Corner(vec4f(p * 2.0 - 1.0, 0.0, 1.0), vec2f(p.x, 1.0 - p.y));
}
@group(0) @binding(0) var image: texture_2d<f32>;
@group(0) @binding(1) var nearest: sampler;
@fragment fn fs(corner: Corner) -> @location(0) vec4f {
  return textureSample(image, nearest, corner.uv);
}`,
        });
        this.pipeline = device.createRenderPipeline({
            layout: "auto",
            vertex: { module, entryPoint: "vs" },
            fragment: { module, entryPoint: "fs", targets: [{ format }] },
        });
        this.sampler = device.createSampler();
    }
    show(subImages, eye) {
        const encoder = this.device.createCommandEncoder();
        // Views may share a texture, which only the first to reach it clears.
        const reached = [];
        for (let i = 0; i < subImages.length; i++) {
            const image = eye(i);
            if (!image) {
                continue;
            }
            let bindGroup = this.shown.get(image);
            if (!bindGroup) {
                bindGroup = this.device.createBindGroup({
                    layout: this.pipeline.getBindGroupLayout(0),
                    entries: [
                        { binding: 0, resource: image.createView() },
                        { binding: 1, resource: this.sampler },
                    ],
                });
                this.shown.set(image, bindGroup);
            }
            const sub = subImages[i];
            const descriptor = sub.getViewDescriptor?.() ?? {};
            const layer = descriptor.baseArrayLayer ?? 0;
            const first = !reached.some(([texture, at]) => texture === sub.colorTexture && at === layer);
            reached.push([sub.colorTexture, layer]);
            const pass = encoder.beginRenderPass({
                colorAttachments: [
                    {
                        view: sub.colorTexture.createView(descriptor),
                        loadOp: first ? "clear" : "load",
                        clearValue: [0, 0, 0, 0],
                        storeOp: "store",
                    },
                ],
            });
            const viewport = sub.viewport;
            pass.setViewport(viewport.x, viewport.y, viewport.width, viewport.height, 0, 1);
            pass.setPipeline(this.pipeline);
            pass.setBindGroup(0, bindGroup);
            pass.draw(3);
            pass.end();
        }
        this.device.queue.submit([encoder.finish()]);
    }
}
// A gap between frames, in milliseconds, past which time did not run.
const kLongestFrame = 1000;
// A phone or tablet, where showing the room means its camera on its screen.
// A guess from the browser's name, since WebXR does not say before a session.
function handheld() {
    const agent = navigator.userAgent;
    if (/OculusBrowser|PicoBrowser|Wolvic/.test(agent)) {
        return false;
    }
    return navigator.userAgentData?.mobile ?? /Mobi|Android|iPhone|iPad/.test(agent);
}
/**
 * The mode a session for `session`'s file would ask for, null where the
 * browser has none. The page's `asked` comes first, then what the file's
 * scripts asked. With neither a headset shows the room where it can and a
 * handheld stays in VR, so its camera never starts unasked.
 */
async function xrModeFor(session, asked) {
    const xr = navigator.xr;
    if (!xr) {
        return null;
    }
    const has = (mode) => xr.isSessionSupported(mode).catch(() => false);
    const prefers = session.xrPreferredBlendMode();
    const room = asked ? asked === "room" : prefers >= 0 ? prefers !== 0 : !handheld();
    if (room && (await has("immersive-ar"))) {
        return "room";
    }
    return (await has("immersive-vr")) ? "vr" : null;
}
/**
 * Runs one WebXR session for a Rive instance: asks the browser for it, and at
 * the top of every frame tells the runtime where the wearer's eyes and hands
 * are and where the frame's views go.
 */
class XRDriver {
    constructor(canvas, renderer, session, 
    // Where the hand that last pressed points on the panel, null when it
    // points elsewhere. Called before the frame draws.
    onPoint, 
    // `changed` is true when the session starts or its visibility changes.
    // `resumed` is true on the first frame after some went missing.
    onFrame, onEnd) {
        this.canvas = canvas;
        this.renderer = renderer;
        this.session = session;
        this.onPoint = onPoint;
        this.onFrame = onFrame;
        this.onEnd = onEnd;
        this.xrSession = null;
        this.layer = null;
        // Set while the session draws with WebGPU.
        this.gpu = null;
        this.subImages = [];
        this.space = null;
        this.spaceIsFloor = true;
        this.near = 0;
        this.far = 0;
        this.visibility = "";
        this.missed = false;
        this.lastFrame = 0;
        // Sources pressed by an event of their own, for those with no buttons.
        this.selecting = new Set();
        this.viewFloats = new Float32Array(0);
        this.inputFloats = new Float32Array(0);
        // The frame rate last asked of the session, so it is asked once.
        this.askedRate = 0;
        // The sources a frame listed, in the order scripts index them.
        this.listed = [];
        this.jointFloats = new Float32Array(0);
        this.viewports = new Int32Array(0);
        this.ended = () => {
            if (this.xrSession === null) {
                return;
            }
            this.release();
            this.xrSession = null;
            this.layer = this.gpu = null;
            this.onEnd();
        };
        this.frame = (time, frame) => {
            const xrSession = this.xrSession;
            if (xrSession === null) {
                return;
            }
            xrSession.requestAnimationFrame(this.frame);
            const pose = frame.getViewerPose(this.space);
            if (!pose) {
                this.missed = true;
                return;
            }
            const views = pose.views;
            // A headset that slept may have no image to hand over for a while.
            try {
                for (let i = 0; this.gpu && i < views.length; i++) {
                    this.subImages[i] = this.gpu.binding.getViewSubImage(this.layer, views[i]);
                }
            }
            catch {
                this.missed = true;
                return;
            }
            if (this.viewFloats.length !== views.length * kViewFloats) {
                this.viewFloats = new Float32Array(views.length * kViewFloats);
                this.viewports = new Int32Array(views.length * 4);
            }
            let width = 0;
            let height = 0;
            for (let i = 0; i < views.length; i++) {
                const view = views[i];
                const sub = this.gpu ? this.subImages[i] : null;
                const viewport = sub ? sub.viewport : this.layer.getViewport(view);
                this.viewports.set([viewport.x, viewport.y, viewport.width, viewport.height], i * 4);
                width = viewport.width;
                height = viewport.height;
                const out = this.viewFloats.subarray(i * kViewFloats);
                out[0] = view.eye === "left" ? 1 : view.eye === "right" ? 2 : 0;
                writePose(out, 1, view.transform);
                // The browser hands over a matrix, which may be off center.
                const m = view.projectionMatrix;
                out[8] = Math.atan((m[8] - 1) / m[0]);
                out[9] = Math.atan((m[8] + 1) / m[0]);
                out[10] = Math.atan((m[9] + 1) / m[5]);
                out[11] = Math.atan((m[9] - 1) / m[5]);
            }
            // The display's rate, and a move to the one scripts asked for.
            const rates = Array.from(xrSession.supportedFrameRates ?? []);
            const wanted = this.session.xrRefreshRates?.(xrSession.frameRate ?? 0, rates) ?? 0;
            if (wanted !== this.askedRate) {
                this.askedRate = wanted;
                if (wanted > 0) {
                    // A refusal is asked again on the next frame.
                    xrSession.updateTargetFrameRate?.(wanted)?.catch?.(() => (this.askedRate = 0));
                }
            }
            // What scripts asked to shake last frame, by the index they knew it by.
            const shakes = this.session.xrTakeVibrations?.() ?? [];
            for (let i = 0; i + 3 < shakes.length; i += 4) {
                const motor = this.listed[shakes[i]]?.gamepad?.hapticActuators?.[0];
                motor?.pulse?.(shakes[i + 1], shakes[i + 2] * 1000);
            }
            const sources = Array.from(xrSession.inputSources ?? []);
            if (this.inputFloats.length !== sources.length * kInputFloats) {
                this.inputFloats = new Float32Array(sources.length * kInputFloats);
                this.jointFloats = new Float32Array(sources.length * kJoints * kJointFloats);
            }
            this.inputFloats.fill(0);
            // A source with no pose and no joints is not listed, as on other hosts.
            let inputs = 0;
            for (const source of sources) {
                const out = this.inputFloats.subarray(inputs * kInputFloats);
                const aim = source.targetRaySpace ? frame.getPose(source.targetRaySpace, this.space) : null;
                const grip = source.gripSpace ? frame.getPose(source.gripSpace, this.space) : null;
                const joints = this.writeJoints(frame, source.hand, inputs);
                if (!aim && !grip && !joints) {
                    continue;
                }
                out[0] = source.handedness === "left" ? 1 : source.handedness === "right" ? 2 : 0;
                out[1] = source.hand
                    ? 1
                    : source.targetRayMode === "tracked-pointer"
                        ? 2
                        : source.targetRayMode === "gaze"
                            ? 3
                            : source.targetRayMode === "screen"
                                ? 4
                                : 0;
                out[2] = aim ? 1 : 0;
                out[3] = grip ? 1 : 0;
                out[10] = out[17] = 1;
                if (aim) {
                    writePose(out, 4, aim.transform);
                }
                if (grip) {
                    writePose(out, 11, grip.transform);
                }
                const buttons = source.gamepad?.buttons;
                out[18] = Math.max(buttons?.[0]?.value ?? 0, this.selecting.has(source) ? 1 : 0);
                out[19] = buttons?.[1]?.value ?? 0;
                out[20] = joints ? 1 : 0;
                // The xr-standard gamepad: axes 2 and 3 are the thumbstick, pulled
                // back positive, and buttons 3 to 5 its click and the face buttons.
                const axes = source.gamepad?.axes;
                out[21] = axes?.[2] ?? 0;
                out[22] = -(axes?.[3] ?? 0);
                out[23] =
                    (buttons?.[3]?.pressed ? 1 : 0) |
                        (buttons?.[4]?.pressed ? 2 : 0) |
                        (buttons?.[5]?.pressed ? 4 : 0);
                this.listed[inputs] = source;
                inputs++;
            }
            this.listed.length = inputs;
            const state = xrSession.visibilityState === "visible"
                ? 3
                : xrSession.visibilityState === "visible-blurred"
                    ? 2
                    : 1;
            const blend = xrSession.environmentBlendMode === "additive"
                ? 1
                : xrSession.environmentBlendMode === "alpha-blend"
                    ? 2
                    : 0;
            this.session.latchXR(state, blend, this.spaceIsFloor ? 0 : 1, 
            // When the frame will be seen, where the browser says.
            (frame.predictedDisplayTime ?? time) / 1000, width, height, this.near, this.far, this.canvas.width / Math.max(1, this.canvas.height), this.viewFloats, this.inputFloats.subarray(0, inputs * kInputFloats), this.jointFloats.subarray(0, inputs * kJoints * kJointFloats));
            this.subImages.length = views.length;
            if (!this.gpu) {
                this.renderer.setXRLayer(this.layer.framebuffer, this.viewports);
            }
            const point = this.session.xrPanelPointer();
            const pointer = point ? { x: point[0], y: point[1], pressed: point[2] !== 0 } : null;
            this.onPoint(pointer);
            const changed = xrSession.visibilityState !== this.visibility;
            this.visibility = xrSession.visibilityState;
            // A hidden session may send no frames at all, so a long gap counts too.
            const resumed = this.missed || time - this.lastFrame > kLongestFrame;
            this.missed = false;
            this.lastFrame = time;
            this.onFrame(time, changed, resumed);
            // The draw may have ended the session or cleaned the instance up.
            if (this.xrSession !== xrSession) {
                return;
            }
            this.gpu?.show(this.subImages, (slot) => this.renderer.xrEyeTexture(slot));
            // Clip planes a script set reach the browser for the next frame.
            const near = this.session.xrNear();
            const far = this.session.xrFar();
            if (near !== this.near || far !== this.far) {
                this.near = near;
                this.far = far;
                xrSession.updateRenderState({ depthNear: near, depthFar: finiteFar(far) });
            }
        };
    }
    get active() {
        return this.xrSession !== null;
    }
    /** Must be called from a user gesture. */
    async enter(asked) {
        const xr = navigator.xr;
        const device = this.renderer.xrDevice?.();
        const gl = device ? null : this.renderer.xrContext?.();
        const Binding = globalThis.XRGPUBinding;
        if (!xr || (!gl && !(device && Binding))) {
            throw new _xr__WEBPACK_IMPORTED_MODULE_0__.XRUnavailableError("WebXR is not available on this page.");
        }
        const chosen = await xrModeFor(this.session, asked);
        if (chosen === null) {
            throw new _xr__WEBPACK_IMPORTED_MODULE_0__.XRUnavailableError("This browser or device has no immersive WebXR session.");
        }
        const mode = chosen === "room" ? "immersive-ar" : "immersive-vr";
        const init = {
            optionalFeatures: ["local-floor", "hand-tracking"],
            ...(device ? { requiredFeatures: ["webgpu"] } : {}),
        };
        // A browser may not have the room, or show it with WebGL only.
        const xrSession = await xr
            .requestSession(mode, init)
            .catch((error) => mode === "immersive-ar" && error?.name === "NotSupportedError"
            ? xr.requestSession("immersive-vr", init)
            : Promise.reject(error))
            .catch((error) => {
            throw new _xr__WEBPACK_IMPORTED_MODULE_0__.XRUnavailableError(`Rive: the browser refused the WebXR session: ${error?.message ?? error}`, error);
        });
        try {
            this.near = this.session.xrNear();
            this.far = this.session.xrFar();
            const clip = { depthNear: this.near, depthFar: finiteFar(this.far) };
            if (device) {
                let binding;
                try {
                    binding = new Binding(xrSession, device);
                }
                catch {
                    throw new _xr__WEBPACK_IMPORTED_MODULE_0__.XRUnavailableError("Rive: the WebGPU device cannot show a WebXR session. Make the page's first Rive instance with `xr: true`, or call RuntimeLoader.setXRCompatible(true) before any loads.");
                }
                const format = binding.getPreferredColorFormat();
                this.layer = binding.createProjectionLayer({ colorFormat: format });
                this.gpu = new XRGPUViews(device, binding, format);
                xrSession.updateRenderState({ layers: [this.layer], ...clip });
            }
            else {
                await gl.makeXRCompatible();
                // Our views are copied in, which a multisampled framebuffer refuses.
                this.layer = new globalThis.XRWebGLLayer(xrSession, gl, {
                    antialias: false,
                    // Nothing of ours writes its depth.
                    depth: false,
                    alpha: true,
                });
                xrSession.updateRenderState({ baseLayer: this.layer, ...clip });
            }
            this.spaceIsFloor = this.session.xrPreferredSpace() !== 1;
            if (this.spaceIsFloor) {
                try {
                    this.space = await xrSession.requestReferenceSpace("local-floor");
                }
                catch {
                    this.spaceIsFloor = false;
                }
            }
            if (!this.spaceIsFloor) {
                this.space = await xrSession.requestReferenceSpace("local");
            }
        }
        catch (error) {
            this.layer = this.gpu = null;
            xrSession.end().catch(() => { });
            throw error;
        }
        this.xrSession = xrSession;
        this.visibility = "";
        this.missed = false;
        this.askedRate = 0;
        this.selecting.clear();
        xrSession.addEventListener("end", this.ended);
        xrSession.addEventListener("selectstart", (event) => this.selecting.add(event.inputSource));
        xrSession.addEventListener("selectend", (event) => this.selecting.delete(event.inputSource));
        xrSession.requestAnimationFrame(this.frame);
    }
    // Over at once, not when the browser says so, so a new one can be asked for.
    exit() {
        const xrSession = this.xrSession;
        this.ended();
        xrSession?.end().catch(() => { });
    }
    /**
     * Ends the session at once and calls back no more. `alive` says the
     * renderer and the file's session still exist, and so are told of the end.
     */
    stop(alive) {
        const xrSession = this.xrSession;
        if (alive) {
            this.release();
        }
        this.xrSession = null;
        this.layer = this.gpu = null;
        xrSession?.end().catch(() => { });
    }
    release() {
        if (this.xrSession !== null) {
            this.session.endXR();
            this.renderer.setXRLayer?.(null, this.viewports.subarray(0, 0));
        }
    }
    // False when the source is no hand or any of its joints is not tracked.
    writeJoints(frame, hand, input) {
        if (!hand || !frame.getJointPose) {
            return false;
        }
        const out = this.jointFloats.subarray(input * kJoints * kJointFloats);
        for (let i = 0; i < kWebJoints.length; i++) {
            const space = hand.get(kWebJoints[i]);
            const pose = space ? frame.getJointPose(space, this.space) : null;
            if (!pose) {
                return false;
            }
            const at = (i + 1) * kJointFloats;
            writePose(out, at, pose.transform);
            out[at + 7] = pose.radius ?? 0;
        }
        writePalm(out);
        return true;
    }
}
// The palm, which WebXR leaves out: the middle of the middle finger's
// metacarpal bone, turned as that bone is.
function writePalm(joints) {
    const from = kMiddleMetacarpal * kJointFloats;
    const to = kMiddleProximal * kJointFloats;
    joints.copyWithin(0, from, from + kJointFloats);
    for (let axis = 0; axis < 3; axis++) {
        joints[axis] = (joints[from + axis] + joints[to + axis]) / 2;
    }
}
// A script may ask for no far plane, which a browser's own depth range
// cannot say. Our projection still has none.
function finiteFar(far) {
    return Number.isFinite(far) ? far : 1e6;
}
function writePose(out, at, transform) {
    const p = transform.position;
    const q = transform.orientation;
    out[at] = p.x;
    out[at + 1] = p.y;
    out[at + 2] = p.z;
    out[at + 3] = q.x;
    out[at + 4] = q.y;
    out[at + 5] = q.z;
    out[at + 6] = q.w;
}


/***/ }),
/* 5 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   RuntimeLoader: () => (/* binding */ RuntimeLoader),
/* harmony export */   cloudOptions: () => (/* binding */ cloudOptions)
/* harmony export */ });
/* harmony import */ var _rive_advanced_mjs__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(6);
/* harmony import */ var _rive_threads_mjs__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(7);
/* harmony import */ var _rive_threads_mjs__WEBPACK_IMPORTED_MODULE_1___default = /*#__PURE__*/__webpack_require__.n(_rive_threads_mjs__WEBPACK_IMPORTED_MODULE_1__);
/* harmony import */ var package_json__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(8);



// A module with a shared memory, an atomic load and a SIMD constant.
const threadsProbe = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x09, 0x02, 0x60, 0x00,
    0x01, 0x7f, 0x60, 0x00, 0x01, 0x7b, 0x03, 0x03, 0x02, 0x00, 0x01, 0x05, 0x04,
    0x01, 0x03, 0x01, 0x01, 0x0a, 0x1f, 0x02, 0x08, 0x00, 0x41, 0x00, 0xfe, 0x10,
    0x02, 0x00, 0x0b, 0x14, 0x00, 0xfd, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x0b,
]);
// Words for the refusals the loader warns about when it decides; the
// package's and host's choices stay silent.
const pageRefusalWords = {
    notIsolated: "the page is not cross origin isolated",
    isolationUnsupported: "the page is not cross origin isolated",
    noSharedMemory: "the page cannot share memory with workers",
    noWasmThreads: "the browser cannot run wasm threads with SIMD",
};
// A page that is not isolated gets no shared memory, and the threaded build
// never loads.
function pageThreadsRefusal() {
    if (globalThis.crossOriginIsolated !== true) {
        return globalThis.crossOriginIsolated === undefined
            ? "isolationUnsupported"
            : "notIsolated";
    }
    try {
        new MessageChannel().port1.postMessage(new SharedArrayBuffer(1));
    }
    catch {
        return "noSharedMemory";
    }
    if (typeof WebAssembly !== "object" || !WebAssembly.validate(threadsProbe)) {
        return "noWasmThreads";
    }
    return null;
}
/**
 * @internal A copy of `options`, as plain strings, which is what the runtime
 * is given.
 */
const cloudOptions = (options) => ({
    url: String(options.url),
    namespace: String(options.namespace),
    ...(options.signInUrl ? { signInUrl: String(options.signInUrl) } : {}),
});
// Whole bytes that fit in a uint32; 0 keeps the runtime's default.
const responseBytesOption = (value) => typeof value === "number" && value > 0
    ? Math.min(Math.max(Math.floor(value), 1), 0xffffffff)
    : 0;
const hostPattern = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*$/;
// Warns about allowedHosts entries that never match, or match a whole
// top-level domain.
const checkAllowedHosts = (hosts) => {
    for (const entry of hosts) {
        const given = String(entry).trim().toLowerCase();
        if (given === "*") {
            continue;
        }
        // A trailing dot names the same host, but "*." is not "*".
        const host = given.replace(/\.$/, "");
        if (!hostPattern.test(host)) {
            console.warn(`[Rive] allowedHosts entry "${entry}" never matches. Use a host name ` +
                `("api.example.com"), "*.example.com" or "*".`);
        }
        else if (host.startsWith("*.") && !host.includes(".", 2)) {
            console.warn(`[Rive] allowedHosts entry "${entry}" allows every host under a ` +
                `top-level domain.`);
        }
    }
};
// Warns about a proxy on this page's own origin, where the iframe's sandbox
// keeps nothing apart from the page.
const checkProxyUrl = (proxyUrl) => {
    let origin;
    try {
        origin = new URL(proxyUrl, document.baseURI).origin;
    }
    catch {
        return;
    }
    if (origin === location.origin) {
        console.warn(`[Rive] proxyUrl "${proxyUrl}" is on this page's origin, so the proxy ` +
            `is not isolated from it. Host it on a separate domain.`);
    }
};
// Runtime singleton; use getInstance to provide a callback that returns the
// Rive runtime
class RuntimeLoader {
    // Class is never instantiated
    constructor() { }
    // Rejects all pending awaitInstance() promises and resets loading state so
    // the next call to getInstance() / awaitInstance() can retry with a new URL.
    static notifyError(error) {
        RuntimeLoader.isLoading = false;
        // The retry decides again, so the answer follows the settings until then.
        if (!RuntimeLoader.triedThreads) {
            RuntimeLoader.threadsOutcome = undefined;
        }
        while (RuntimeLoader.errorCallbackQueue.length > 0) {
            RuntimeLoader.errorCallbackQueue.shift()?.(error);
        }
        RuntimeLoader.callBackQueue = [];
    }
    static setSystemLanguages(languages) {
        RuntimeLoader.systemLanguages = languages;
        RuntimeLoader.applySystemLanguages();
    }
    static applySystemLanguages() {
        const rive = RuntimeLoader.runtime;
        if (!rive) {
            // Applied once it loads.
            return;
        }
        const languages = RuntimeLoader.systemLanguages ??
            (typeof navigator !== "undefined" && navigator.languages
                ? navigator.languages
                : []);
        rive.setSystemLanguages?.([...languages]);
    }
    static loaded(rive) {
        if (RuntimeLoader.enablePerfMarks) {
            performance.mark('rive:wasm-init:end');
            performance.measure('rive:wasm-init', 'rive:wasm-init:start', 'rive:wasm-init:end');
        }
        RuntimeLoader.runtime = rive;
        RuntimeLoader.applyParallelParts();
        RuntimeLoader.applySystemLanguages();
        if (!RuntimeLoader.listeningForLanguageChange &&
            typeof window !== "undefined" &&
            typeof window.addEventListener === "function") {
            RuntimeLoader.listeningForLanguageChange = true;
            window.addEventListener("languagechange", () => {
                if (RuntimeLoader.systemLanguages === null) {
                    RuntimeLoader.applySystemLanguages();
                }
            });
        }
        RuntimeLoader.errorCallbackQueue = [];
        // Before any callback can import a file, so its images reach the worker.
        if (RuntimeLoader.replayWorker) {
            rive.enableReplayWorker?.();
        }
        RuntimeLoader.applyScriptFetch();
        RuntimeLoader.applyCloud();
        // Fire all the callbacks
        while (RuntimeLoader.callBackQueue.length > 0) {
            RuntimeLoader.callBackQueue.shift()?.(RuntimeLoader.runtime);
        }
    }
    // @rive-app/webgpu can't run without a WebGPU adapter, so it says so before
    // downloading its wasm or starting threads.
    static loadRuntime() {
        if (false) {}
        RuntimeLoader.loadRuntimeBuild();
    }
    static findWebGPUAdapter() {
        const gpu = typeof navigator !== "undefined"
            ? navigator.gpu
            : undefined;
        if (!gpu) {
            return Promise.resolve(false);
        }
        return gpu.requestAdapter().then((adapter) => !!adapter, () => false);
    }
    // Loads the runtime, threaded once per page where it can be, and otherwise
    // without threads.
    static loadRuntimeBuild() {
        if (RuntimeLoader.triedThreads) {
            RuntimeLoader.loadUnthreaded();
            return;
        }
        const refusal = RuntimeLoader.decideThreads();
        RuntimeLoader.threadsOutcome = refusal;
        const words = refusal && pageRefusalWords[refusal];
        // A package's or host's choice stays silent, and a retry decides again.
        if (refusal !== null && !words) {
            RuntimeLoader.loadUnthreaded();
            return;
        }
        RuntimeLoader.triedThreads = true;
        if (words) {
            console.warn(`Rive is running without threads: ${words}.`);
            RuntimeLoader.loadUnthreaded();
            return;
        }
        const threadsUrl = RuntimeLoader.wasmThreadsURL;
        if (RuntimeLoader.enablePerfMarks)
            performance.mark('rive:wasm-init:start');
        // Not a catch, which would also take a throw from a callback.
        _rive_threads_mjs__WEBPACK_IMPORTED_MODULE_1___default()({
            locateFile: () => threadsUrl,
            riveXRCompatible: RuntimeLoader.xrCompatible,
        }).then(RuntimeLoader.loaded, (error) => {
            RuntimeLoader.threadsOutcome = "loadFailed";
            console.warn(`Rive is running without threads: the threaded build failed to load (${error?.message ?? error}).`);
            RuntimeLoader.loadUnthreaded();
        });
    }
    // Shared by the loader and threadsRefusal, so the two never disagree.
    static decideThreads() {
        // Other packages bundle an empty module here, which webpack's interop
        // hands over as an object rather than undefined.
        if (typeof (_rive_threads_mjs__WEBPACK_IMPORTED_MODULE_1___default()) !== "function") {
            return "noThreadedBuild";
        }
        if (RuntimeLoader.wasmThreadsURL === null) {
            return "threadsOff";
        }
        // A host's own binary is a build without threads.
        if (RuntimeLoader.wasmBinary !== null) {
            return "wasmBinary";
        }
        return pageThreadsRefusal();
    }
    static loadUnthreaded() {
        // Capture the URL at call time so the catch closure always refers to the
        // URL this particular attempt used, even if wasmURL is mutated for a retry.
        const attemptedUrl = RuntimeLoader.wasmURL;
        const wasmBinary = RuntimeLoader.wasmBinary;
        if (RuntimeLoader.enablePerfMarks)
            performance.mark('rive:wasm-init:start');
        _rive_advanced_mjs__WEBPACK_IMPORTED_MODULE_0__["default"]({
            // Loads Wasm bundle
            locateFile: () => attemptedUrl,
            riveXRCompatible: RuntimeLoader.xrCompatible,
            ...(wasmBinary ? { wasmBinary } : {})
        })
            .then(RuntimeLoader.loaded)
            .catch((error) => {
            // Capture specific error details
            const errorDetails = {
                message: error?.message || "Unknown error",
                type: error?.name || "Error",
                // Some browsers may provide additional WebAssembly-specific details
                wasmError: typeof WebAssembly !== "undefined" &&
                    (error instanceof WebAssembly.CompileError ||
                        error instanceof WebAssembly.RuntimeError),
                originalError: error,
            };
            // Log detailed error for debugging
            console.debug("Rive WASM load error details:", errorDetails);
            // In case the primary URL fails, or the wasm was not supported, try the
            // fallback URL (a rive_fallback.wasm compiled for older architectures).
            // The fallback can be customised or disabled via setWasmFallbackUrl().
            // TODO: (Gordon): preemptively test browser support and load the correct wasm file. Then use the fallback only if the primary fails.
            const fallbackUrl = RuntimeLoader.wasmFallbackURL;
            const alreadyOnFallback = fallbackUrl !== null &&
                attemptedUrl.toLowerCase() === fallbackUrl.toLowerCase();
            if (fallbackUrl !== null && !alreadyOnFallback) {
                console.warn(`Failed to load WASM from ${attemptedUrl} (${errorDetails.message}), trying fallback URL: ${fallbackUrl}`);
                // Clear wasmBinary so the retry actually fetches via locateFile
                // instead of re-using the same (failing) in-memory binary.
                RuntimeLoader.wasmBinary = null;
                RuntimeLoader.setWasmUrl(fallbackUrl);
                RuntimeLoader.loadUnthreaded();
            }
            else {
                // When alreadyOnFallback is true, wasmURL has already been overwritten
                // with the fallback URL, so we can no longer recover the original
                // primary URL here. The primary URL was logged in the earlier warning.
                const triedUrls = alreadyOnFallback
                    ? `the configured WASM URL or its fallback (${fallbackUrl})`
                    : attemptedUrl;
                const errorMessage = [
                    `Could not load Rive WASM file from ${triedUrls}.`,
                    "Possible reasons:",
                    "- Network connection is down",
                    "- WebAssembly is not supported in this environment",
                    "- The WASM file is corrupted or incompatible",
                    "\nError details:",
                    `- Type: ${errorDetails.type}`,
                    `- Message: ${errorDetails.message}`,
                    `- WebAssembly-specific error: ${errorDetails.wasmError}`,
                    "\nTo resolve, you may need to:",
                    "1. Check your network connection",
                    "2. Set a new WASM source via RuntimeLoader.setWasmUrl()",
                    "3. Call RuntimeLoader.awaitInstance() again",
                ].join("\n");
                console.error(errorMessage);
                RuntimeLoader.notifyError(new Error(errorMessage));
            }
        });
    }
    // Provides a runtime instance via a callback
    static getInstance(callback, onError) {
        // If it's not loading, start loading runtime
        if (!RuntimeLoader.isLoading) {
            RuntimeLoader.isLoading = true;
            RuntimeLoader.loadRuntime();
        }
        if (!RuntimeLoader.runtime) {
            RuntimeLoader.callBackQueue.push(callback);
            if (onError) {
                RuntimeLoader.errorCallbackQueue.push(onError);
            }
        }
        else {
            callback(RuntimeLoader.runtime);
        }
    }
    // Provides a runtime instance via a promise; rejects if WASM fails to load.
    static awaitInstance() {
        return new Promise((resolve, reject) => RuntimeLoader.getInstance(resolve, reject));
    }
    /**
     * @internal Resolves once the replay worker's device caps reach the page,
     * so scripts init against them. Null when there is nothing left to wait
     * for, which keeps every later instance's load synchronous.
     */
    static awaitReplayCaps() {
        if (RuntimeLoader.replayCapsArrived) {
            return null;
        }
        const pending = RuntimeLoader.runtime?.awaitReplayCaps?.();
        if (!pending) {
            return null;
        }
        // A worker that never answers must not hold every load back; its caps
        // then bind when the surface does, as before.
        const timeout = new Promise((resolve) => setTimeout(resolve, RuntimeLoader.replayCapsTimeoutMs));
        return Promise.race([pending, timeout]).then(() => {
            RuntimeLoader.replayCapsArrived = true;
        });
    }
    // Manually sets the wasm url
    static setWasmUrl(url) {
        RuntimeLoader.wasmURL = url;
    }
    // Gets the current wasm url
    static getWasmUrl() {
        return RuntimeLoader.wasmURL;
    }
    /**
     * Sets the URL used as a fallback when the primary WASM URL fails to load.
     * Pass `null` to disable the fallback entirely.
     *
     * Defaults to pulling from the jsdelivr CDN.
     */
    static setWasmFallbackUrl(url) {
        RuntimeLoader.wasmFallbackURL = url;
    }
    // Gets the current fallback wasm url (null means fallback is disabled)
    static getWasmFallbackUrl() {
        return RuntimeLoader.wasmFallbackURL;
    }
    /**
     * Sets the URL of the threaded build's wasm, which
     * `@rive-app/webgl2-threads` and `@rive-app/webgpu` load on a cross origin
     * isolated page. Pass
     * `null` to always load the build without threads. Other packages have no
     * threaded build and ignore it.
     *
     * Defaults to pulling from the unpkg CDN.
     */
    static setWasmThreadsUrl(url) {
        RuntimeLoader.wasmThreadsURL = url;
    }
    // Gets the threaded build's wasm url (null means threads are off)
    static getWasmThreadsUrl() {
        return RuntimeLoader.wasmThreadsURL;
    }
    /**
     * @experimental Why this page doesn't run the threaded build, or null when
     * it does. Before load, what the loader would do with the current settings;
     * after, what it did. Never loads or logs.
     */
    static threadsRefusal() {
        return RuntimeLoader.threadsOutcome === undefined
            ? RuntimeLoader.decideThreads()
            : RuntimeLoader.threadsOutcome;
    }
    /**
     * Sets how many parts a script's parallel call gets on a page that runs
     * the threaded build, the page's thread and one worker thread for each
     * other part. 1 turns parallel calls off, and null leaves the runtime's
     * default of one part per core, up to 8. Set it before the first file
     * loads.
     */
    static setParallelParts(parts) {
        RuntimeLoader.parallelParts = parts;
        RuntimeLoader.applyParallelParts();
    }
    // Gets the parts set with setParallelParts (null means the default)
    static getParallelParts() {
        return RuntimeLoader.parallelParts;
    }
    static applyParallelParts() {
        const scripting = RuntimeLoader.runtime?.riveScripting;
        if (scripting) {
            scripting.parallelParts = RuntimeLoader.parallelParts;
        }
    }
    /**
     * @experimental When the threaded build loads, instances with
     * `enableGPUCanvas` hand their canvas to one worker that replays every
     * instance's frames while the page records the next ones. Pass `false`
     * before the runtime loads to keep replay on the page's thread, or `true`
     * to use the worker; a single instance can opt out with
     * `useReplayWorker: false`. Pages where the browser cannot draw on a
     * transferred canvas stay on the page's thread regardless.
     *
     * True by default on `@rive-app/webgl2-threads`, false on
     * `@rive-app/webgpu`.
     */
    static setReplayWorker(enabled) {
        RuntimeLoader.replayWorker = enabled;
    }
    /**
     * @experimental `@rive-app/webgpu` only. Asks for a WebGPU device a WebXR
     * session can show, which `enterXR` needs. Has to be set before the runtime
     * loads, since the device is requested then. An instance or file made with
     * `xr: true` sets it, so call this only when the first one on the page is
     * made without it.
     */
    static setXRCompatible(enabled) {
        RuntimeLoader.xrCompatible = enabled;
    }
    // Gets whether a threaded runtime may replay on a worker
    static getReplayWorker() {
        return RuntimeLoader.replayWorker;
    }
    /**
     * @experimental Lets scripts in Rive files call `fetch()`. Pass `true` or
     * options to enable it for every file on the page, `false` to disable it.
     * Only `@rive-app/webgl2`, `@rive-app/webgl2-threads`, and
     * `@rive-app/webgpu` have it; elsewhere this warns once and does nothing.
     *
     * Enabling it lets any script in any file this page loads send what it
     * can read to the hosts it may reach. Limit them with `allowedHosts`.
     * Scripts can't fetch this page's own host unless `allowedHosts` names it.
     *
     * Each call replaces the previous options, and any option left out goes
     * back to its default (an omitted `allowedHosts` allows every host). To
     * change one option, spread the current ones:
     *
     * ```ts
     * RuntimeLoader.setScriptFetch({
     *   ...RuntimeLoader.getScriptFetch(),
     *   maxResponseBytes: 32 * 1024 * 1024,
     * });
     * ```
     *
     * Disabled by default.
     */
    static setScriptFetch(options) {
        if (options === true) {
            RuntimeLoader.scriptFetch = {};
        }
        else if (options && typeof options === "object") {
            let hosts = options.allowedHosts;
            // Anything else, such as a single host as a string, allows no host
            // rather than falling back to every host.
            if (hosts != null && !Array.isArray(hosts)) {
                console.warn("[Rive] allowedHosts must be an array of host names. Scripts may " +
                    "fetch from no host.");
                hosts = [];
            }
            if (hosts) {
                checkAllowedHosts(hosts);
            }
            if (options.proxyUrl) {
                checkProxyUrl(options.proxyUrl);
            }
            RuntimeLoader.scriptFetch = {
                ...options,
                allowedHosts: hosts?.slice(),
            };
        }
        else {
            RuntimeLoader.scriptFetch = null;
        }
        RuntimeLoader.applyScriptFetch();
    }
    // Gets the script fetch options (null means disabled)
    static getScriptFetch() {
        const options = RuntimeLoader.scriptFetch;
        return options
            ? { ...options, allowedHosts: options.allowedHosts?.slice() }
            : null;
    }
    static applyScriptFetch() {
        const runtime = RuntimeLoader.runtime;
        if (!runtime) {
            return;
        }
        const options = RuntimeLoader.scriptFetch;
        if (!runtime.configureScriptFetch) {
            if (options && !RuntimeLoader.warnedNoScriptFetch) {
                RuntimeLoader.warnedNoScriptFetch = true;
                console.warn("[Rive] Script fetch is only available in @rive-app/webgl2, " +
                    "@rive-app/webgl2-threads, and @rive-app/webgpu. " +
                    "Scripts' fetch() stays disabled.");
            }
            return;
        }
        runtime.configureScriptFetch(options && {
            proxyUrl: options.proxyUrl || null,
            allowedHosts: options.allowedHosts ?? null,
            maxResponseBytes: responseBytesOption(options.maxResponseBytes),
        });
    }
    /**
     * @experimental Lets scripts in Rive files use `rive/cloud`, which talks to
     * a Rive Cloud namespace as this browser's player, or turns it off with
     * `null`. Scripts get no other network access from this: that is
     * {@link RuntimeLoader.setScriptFetch}. Only scripts on the page's main
     * thread can reach Cloud, and only in `@rive-app/webgl2`,
     * `@rive-app/webgl2-threads`, or `@rive-app/webgpu`; elsewhere this warns
     * once and does nothing.
     *
     * The player is a device key made on first use and kept in this origin's
     * IndexedDB, so clearing the site's data makes a new player. The page's
     * origin must be on the namespace's `web.origins` list.
     *
     * Off by default.
     */
    static setCloud(options) {
        // The runtime checks both, as every host's does, and says why it refuses.
        RuntimeLoader.cloud = options ? cloudOptions(options) : null;
        RuntimeLoader.applyCloud();
    }
    /**
     * @internal Adds the endpoint a file's `cloud` option names, for that file
     * to own: the id to import it with, or 0 for the page's. Warns when the
     * runtime refuses it or has no Rive Cloud.
     */
    static addFileCloud(runtime, cloud) {
        if (!cloud) {
            return 0;
        }
        if (!runtime.addScriptCloud) {
            RuntimeLoader.warnNoCloud();
            return 0;
        }
        const added = runtime.addScriptCloud(cloudOptions(cloud));
        if (added.refused) {
            console.warn(`[Rive] cloud: ${added.refused}. This file's rive/cloud calls fail.`);
        }
        return added.id;
    }
    // Gets the Cloud options (null means off)
    static getCloud() {
        return RuntimeLoader.cloud && { ...RuntimeLoader.cloud };
    }
    static warnNoCloud() {
        if (!RuntimeLoader.warnedNoCloud) {
            RuntimeLoader.warnedNoCloud = true;
            console.warn("[Rive] Rive Cloud is only available in @rive-app/webgl2, " +
                "@rive-app/webgl2-threads, and @rive-app/webgpu. " +
                "Scripts' rive/cloud calls fail.");
        }
    }
    static applyCloud() {
        const runtime = RuntimeLoader.runtime;
        if (!runtime) {
            return;
        }
        if (!runtime.configureScriptCloud) {
            if (RuntimeLoader.cloud) {
                RuntimeLoader.warnNoCloud();
            }
            return;
        }
        const refused = runtime.configureScriptCloud(RuntimeLoader.cloud);
        if (refused) {
            console.warn(`[Rive] setCloud: ${refused}. Scripts' rive/cloud calls fail.`);
        }
    }
    // Manually sets the wasm binary or clears it with null
    static setWasmBinary(value) {
        if ((value instanceof ArrayBuffer) || value === null) {
            RuntimeLoader.wasmBinary = value;
            return;
        }
        console.error("setWasmBinary expects an ArrayBuffer or null");
    }
    // Gets the current wasm build as ArrayBuffer or null
    static getWasmBinary() {
        return RuntimeLoader.wasmBinary;
    }
}
// Flag to indicate that loading has started/completed
RuntimeLoader.isLoading = false;
// List of callbacks for the runtime that come in while loading
RuntimeLoader.callBackQueue = [];
// Path to the Wasm file; default path works for testing only;
// if embedded wasm is used then this is never used.
RuntimeLoader.wasmURL = `https://unpkg.com/${package_json__WEBPACK_IMPORTED_MODULE_2__.name}@${package_json__WEBPACK_IMPORTED_MODULE_2__.version}/rive.wasm`;
// Fallback WASM URL tried when the primary URL fails. Set to null to disable
// the fallback entirely. Defaults to pulling from the jsdelivr CDN, in the
// packages that ship one.
RuntimeLoader.wasmFallbackURL = package_json__WEBPACK_IMPORTED_MODULE_2__.files?.includes("rive_fallback.wasm")
    ? `https://cdn.jsdelivr.net/npm/${package_json__WEBPACK_IMPORTED_MODULE_2__.name}@${package_json__WEBPACK_IMPORTED_MODULE_2__.version}/rive_fallback.wasm`
    : null;
RuntimeLoader.wasmBinary = null;
// The threaded build's wasm, tried first on a page that can run it. Null
// in packages without one, or to stay on the build without threads.
RuntimeLoader.wasmThreadsURL = typeof (_rive_threads_mjs__WEBPACK_IMPORTED_MODULE_1___default()) === "function"
    ? `https://unpkg.com/${package_json__WEBPACK_IMPORTED_MODULE_2__.name}@${package_json__WEBPACK_IMPORTED_MODULE_2__.version}/rive_threads.wasm`
    : null;
RuntimeLoader.triedThreads = false;
// The parts a script's parallel call gets on the threaded build, or null
// for the runtime's default.
RuntimeLoader.parallelParts = null;
// Whether a threaded runtime replays deferred frames on a worker.
// @rive-app/webgpu replays on the page unless the page turns it on.
RuntimeLoader.replayWorker = !( true && false);
// Whether the WebGPU device is asked for as one a WebXR session can show.
RuntimeLoader.xrCompatible = false;
RuntimeLoader.replayCapsArrived = false;
RuntimeLoader.replayCapsTimeoutMs = 2000;
// Script fetch options, or null while disabled.
RuntimeLoader.scriptFetch = null;
RuntimeLoader.warnedNoScriptFetch = false;
// Where scripts' rive/cloud calls go, or null while they are off.
RuntimeLoader.cloud = null;
RuntimeLoader.warnedNoCloud = false;
// Error callbacks enqueued from .getInstance()
RuntimeLoader.errorCallbackQueue = [];
/**
 * When true, performance.mark / performance.measure entries are emitted for
 * WASM initialization.
 */
RuntimeLoader.enablePerfMarks = false;
// The languages text without one of its own shapes and falls back with,
// most preferred first. Null follows navigator.languages, including when
// the browser's change. See RiveFont.setSystemLanguages.
RuntimeLoader.systemLanguages = null;
RuntimeLoader.listeningForLanguageChange = false;


/***/ }),
/* 6 */
/***/ ((__unused_webpack___webpack_module__, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   "default": () => (__WEBPACK_DEFAULT_EXPORT__)
/* harmony export */ });
var Rive=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var moduleRtn;var H=moduleArg,ka=!!globalThis.window,ra=!!globalThis.WorkerGlobalScope;
function Aa(){let f=null,l=null;const q=(E,F,G)=>{const L=E?-1:1;let Q=0,T=0,V=new Map;const U=la=>{const oa=V;T=Q=0;V=new Map;oa.forEach(ya=>{try{ya(la)}catch(Ja){console.error(Ja)}});this.Eb();f&&f.Hc(E)};return{add:la=>{Q||=F(U);const oa=++T;V.set(oa,la);return L*oa},remove:la=>{V.delete(L*la);Q&&0==V.size&&(G(Q),Q=0)}}},y=q(!1,E=>requestAnimationFrame(E),E=>cancelAnimationFrame(E)),A=q(!0,E=>null.request(E),E=>null.cancel(E));this.requestAnimationFrame=function(E){return y.add(E)};this.cancelAnimationFrame=
function(E){(0>E?A:y).remove(E)};this.Cc=function(E){l&&(document.body.remove(l),l=null);E||(l=document.createElement("div"),l.style.backgroundColor="black",l.style.position="fixed",l.style.right=0,l.style.top=0,l.style.color="white",l.style.padding="4px",l.innerHTML="RIVE FPS",E=function(F){l.innerHTML="RIVE FPS "+F.toFixed(1)},document.body.appendChild(l));f=new function(){let F=[0,0],G=0;this.Hc=function(L){const Q=performance.now();G?(++F[L?1:0],L=Q-G,1E3<L&&(E(1E3*Math.max(F[0],F[1])/L),G=0)):
(G=Q,F=[0,0])}}};this.Eb=function(){}}function Ha(){console.assert(!0);const f=new Map;let l=-Infinity;this.push=function(q){q=q+255>>8;f.has(q)&&clearTimeout(f.get(q));f.set(q,setTimeout(function(){f.delete(q);0==f.length?l=-Infinity:q==l&&(l=Math.max(...f.keys()),console.assert(l<q))},1E3));l=Math.max(q,l);return l<<8}}function Ia(f){return function(){f();const l=H.riveScripting;if(l)for(const q of l.frameBoundary())console.warn(q)}}const La=new Map;
H.finishImageDecode=function(f,l){const q=La.get(f);q&&(La.delete(f),q(!!l))};const Na=H.onRuntimeInitialized;
H.onRuntimeInitialized=function(){function f(){H.onAssetChange&&H.onAssetChange()}Na&&Na();H.startFileScripts=function(G){const L=H.riveScripting;return G&&L&&G.startScripts?L.prepare().then(function(){G.startScripts();return G}):Promise.resolve(G)};let l=H.decodeAudio;H.decodeAudio=function(G,L,Q=null){G=l(G,Q??null);L(G)};let q=H.decodeFont;H.decodeFont=function(G,L,Q=null){G=q(G,Q??null);L(G)};const y=H.FileAsset.prototype.decode;H.FileAsset.prototype.decode=function(G,L){G=y.call(this,G,L??null);
f();return G};[["ImageAsset","setRenderImage"],["FontAsset","setFont"],["AudioAsset","setAudioSource"]].forEach(function([G,L]){if(H[G]){G=H[G].prototype;var Q=G[L];G[L]=function(T){Q.call(this,T);f()}}});let A=H.setFallbackFontCb;H.setFallbackFontCallback="function"===typeof A?function(G){A(G);f()}:function(){console.warn("Module.setFallbackFontCallback called, but text support is not enabled in this build.")};"function"!==typeof H.setSystemLanguages&&(H.setSystemLanguages=function(){});const E=
H.FileAssetLoader;H.ptrToAsset=G=>{let L=H.ptrToFileAsset(G);return L.isImage?H.ptrToImageAsset(G):L.isFont?H.ptrToFontAsset(G):L.isAudio?H.ptrToAudioAsset(G):L};H.CustomFileAssetLoader=E.extend("CustomFileAssetLoader",{__construct:function({loadContents:G}){this.__parent.__construct.call(this);this.fc=G},loadContents:function(G,L){G=H.ptrToAsset(G);return this.fc(G,L)}});H.CDNFileAssetLoader=E.extend("CDNFileAssetLoader",{__construct:function(G){this.__parent.__construct.call(this);this.ic=G??null},
loadContents:function(G){let L=H.ptrToAsset(G);G=L.cdnUuid;if(""===G)return!1;const Q=this.ic??null;(function(T,V){var U=new XMLHttpRequest;U.responseType="arraybuffer";U.onreadystatechange=function(){4==U.readyState&&200==U.status&&V(U)};U.open("GET",T,!0);U.send(null)})(L.cdnBaseUrl+"/"+G,T=>{L.decode(new Uint8Array(T.response),Q)});return!0}});H.FallbackFileAssetLoader=E.extend("FallbackFileAssetLoader",{__construct:function(){this.__parent.__construct.call(this);this.zb=[]},addLoader:function(G){this.zb.push(G)},
loadContents:function(G,L){for(let Q of this.zb)if(Q.loadContents(G,L))return!0;return!1}});let F=H.computeAlignment;H.computeAlignment=function(G,L,Q,T,V=1){return F.call(this,G,L,Q,T,V)}};
(function(){function f(t,a,e=null){const c=t.sc,m=t.ta,p=t.sa,v=t.Ga??{i:!1};let k=null;const b=()=>{const z=a().buffer;if(null===k||k.buffer!==z)k=new Uint8Array(z);return k},d=(z,w)=>{if(0>w||(z>>>0)+w>b().length)throw new RangeError("module range out of bounds");z=4096<w?t.gb(w):t.Pa(w);if(0===z)throw Error(`could not stage ${w} bytes for the host`);return z},g=(z,w)=>{const r=d(z,w);z>>>=0;t.Z().set(k.subarray(z,z+w),r);v.i&&(v.Ea+=w);return r},h=(z,w)=>{0!==z&&4096<w&&t.fa(z)},n=(z,w,r)=>{0!==
r&&(b().set(t.Z().subarray(z,z+r),w>>>0),v.i&&(v.Ca+=r))},C=(z,w)=>z>>>0<=w?z>>>0:0,I=(z,w)=>{const r=A(a().buffer,z),x=m();let u=0;try{u=g(z,r),w(u,r)}finally{h(u,r),p(x)}},O=z=>w=>I(w,(r,x)=>c.sf(z,r,x));return{env:{seed:()=>Date.now()*Math.random(),emscripten_get_now:()=>performance.now(),emscripten_date_now:()=>Date.now(),trace:(z,w,r,x,u,D,K)=>I(z,(R,Y)=>c.Ql(R,Y,w,r,x,u,D,K)),"console.caller":()=>{},"console.log":O(0),"console.debug":O(0),"console.info":O(0),"console.warn":O(0),"console.error":O(0),
"console.time":O(1),"console.timeLog":O(2),"console.timeEnd":O(3)},rive_rt_v1:(null===e||"rive_rt_v1"===e)&&{log:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.Gk(z,u,r)}finally{h(u,r),p(x)}},mark_needs_update:c.Hk,budget_exceeded:c.Ak,error:(z,w)=>{const r=m();let x=0;try{x=g(z,w),c.Ek(x,w)}finally{h(x,w),p(r)}},now:()=>performance.now(),date_now:()=>Date.now(),random:()=>crypto.getRandomValues(new Uint32Array(1))[0],features:()=>63,debug_enter:c.Bk,debug_line:c.Dk,debug_leave:c.Ck,utc_offset:c.Ik,
is_dst:c.Fk,zone_name:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r);const D=c.Jk(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},arg:(z,w,r,x)=>{const u=m();let D=0,K=0;try{D=g(z,w);K=g(r,x);const R=c.zk(D,w,K,x);n(K,r,x);return R}finally{h(K,x),h(D,w),p(u)}},release_pages:()=>{}},rive_data_v1:(null===e||"rive_data_v1"===e)&&{view_model:c.vg,root_view_model:c.pg,global_view_model:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Uf(z,u,r)}finally{h(u,r),p(x)}},global_view_model_names:(z,w,r)=>{const x=
m();let u=0;try{u=g(w,r);const D=c.Vf(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},context:c.Hf,context_parent:c.Kf,context_view_model:c.Mf,context_release:c.Lf,context_equal:c.If,context_identity:c.Jf,has_view_model:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.Wf(x,w)}finally{h(x,w),p(r)}},new_view_model:(z,w,r,x)=>{const u=m();let D=0,K=0;try{return D=g(z,w),K=g(r,x),c.jg(D,w,K,x)}finally{h(K,x),h(D,w),p(u)}},vmi_release:c.Lg,vmi_number:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Jg(z,
u,r)}finally{h(u,r),p(x)}},vmi_boolean:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Ag(z,u,r)}finally{h(u,r),p(x)}},vmi_string:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Mg(z,u,r)}finally{h(u,r),p(x)}},vmi_trigger:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Og(z,u,r)}finally{h(u,r),p(x)}},vmi_color:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Bg(z,u,r)}finally{h(u,r),p(x)}},vmi_view_model:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Pg(z,u,r)}finally{h(u,r),p(x)}},
vmi_property:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{K=g(w,r);R=g(x,4*u);const Y=c.Kg(z,K,r,R,u);n(R,x,4*u);return Y}finally{h(R,4*u),h(K,r),p(D)}},vmi_instance:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Hg(z,u,r)}finally{h(u,r),p(x)}},vmi_symbol_index:c.Ng,vmi_equal:c.Dg,vmi_identity:c.Fg,view_model_get:c.wg,vmi_list:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Ig(z,u,r)}finally{h(u,r),p(x)}},vmi_enum:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Cg(z,u,r)}finally{h(u,r),
p(x)}},vmi_image:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Gg(z,u,r)}finally{h(u,r),p(x)}},vmi_font:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Eg(z,u,r)}finally{h(u,r),p(x)}},vmi_blob:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.zg(z,u,r)}finally{h(u,r),p(x)}},vmi_artboard:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.yg(z,u,r)}finally{h(u,r),p(x)}},image_get:c.Xf,image_set:c.Yf,font_get:c.Rf,font_set:c.Tf,font_release:c.Sf,blob_present:c.zf,blob_get:(z,w,r)=>{const x=
m();let u=0;try{u=g(w,r);const D=c.xf(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},blob_read:(z,w,r,x)=>{const u=m();let D=0;try{D=d(r,x);const K=c.Af(z,w,D,x);n(D,r,C(K,x));return K}finally{h(D,x),p(u)}},blob_name:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r);const D=c.yf(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},blob_set:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.Cf(z,u,r)}finally{h(u,r),p(x)}},blob_clear:c.wf,blob_seen:c.Bf,blob_changed:c.vf,artboard_get:c.tf,artboard_set:c.uf,enum_get:(z,
w,r)=>{const x=m();let u=0;try{u=g(w,r);const D=c.Of(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},enum_set:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.Pf(z,u,r)}finally{h(u,r),p(x)}},enum_values:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r);const D=c.Qf(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},prop_release:c.og,prop_equal:c.mg,prop_identity:c.ng,trigger_fire:c.tg,list_length:c.bg,list_push:c.dg,list_pop:c.cg,list_shift:c.hg,list_clear:c.Zf,list_swap:c.ig,list_insert:c.ag,list_remove:c.eg,list_remove_at:c.gg,
list_remove_all_of:c.fg,list_get:c.$f,view_model_set:c.xg,color_get:c.Ff,color_set:c.Gf,number_get:c.kg,number_set:c.lg,boolean_get:c.Df,boolean_set:c.Ef,string_get:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r);const D=c.rg(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},string_changed:c.qg,string_set:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.sg(z,u,r)}finally{h(u,r),p(x)}},watch:c.Qg,unwatch:c.ug,convert_result:(z,w,r,x,u,D)=>{const K=m();let R=0;try{R=g(u,D),c.Nf(z,w,r,x,R,D)}finally{h(R,D),p(K)}}},
rive_artboard_v1:(null===e||"rive_artboard_v1"===e)&&{release:c.ie,advance:c.md,update:c.oe,draw:c.vd,xr_draw:c.qe,xr_session_changed:c.re,instance:c.Id,data:c.ud,width:c.pe,height:c.Fd,set_width:c.me,set_height:c.le,frame_origin:c.Cd,set_frame_origin:c.ke,bounds:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.sd(z,u,r),n(u,w,4*r)}finally{h(u,4*r),p(x)}},pointer_event:c.ge,scroll_event:c.je,gamepad_event:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Dd(z,u,r)}finally{h(u,r),p(x)}},keyboard_event:c.Jd,
text_event:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.ne(z,u,r)}finally{h(u,r),p(x)}},lane:c.Kd,global_view_model:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Ed(z,u,r)}finally{h(u,r),p(x)}},animation:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.nd(z,u,r)}finally{h(u,r),p(x)}},animation_release:c.qd,animation_duration:c.pd,animation_advance:c.od,animation_set_time:c.rd,add_to_path:c.ld,node:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Ld(z,u,r)}finally{h(u,r),p(x)}},
node_release:c.Yd,node_transform:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.de(z,u,r),n(u,w,4*r)}finally{h(u,4*r),p(x)}},node_set:c.$d,node_world_transform:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.fe(z,u,r),n(u,w,4*r)}finally{h(u,4*r),p(x)}},node_set_world_transform:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.ae(z,u,r)}finally{h(u,4*r),p(x)}},node_decompose:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.Pd(z,u,r)}finally{h(u,4*r),p(x)}},node_path_verbs:(z,w,r)=>{const x=m();let u=0;try{u=
g(w,r);const D=c.Wd(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},node_path_points:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Vd(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},node_paint:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Td(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},node_children:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Od(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},node_parent:c.Ud,property_key:(z,w,r)=>{const x=m();let u=0;try{return u=
g(w,r),c.he(z,u,r)}finally{h(u,r),p(x)}},draw_visit:c.xd,draw_modulated:c.wd,drawable_draw:c.yd,drawable_value:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x);const K=c.Bd(z,w,D,x);n(D,r,4*x);return K}finally{h(D,4*x),p(u)}},drawable_string:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x);const K=c.Ad(z,w,D,x);n(D,r,x);return K}finally{h(D,x),p(u)}},drawable_properties:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r);const D=c.zd(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},node_ref:c.Xd,node_live:c.Rd,host_artboard:c.Gd,
host_node:c.Hd,node_name:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.Sd(z,u,r);n(u,w,C(D,r));return D}finally{h(u,r),p(x)}},node_find:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Qd(z,u,r)}finally{h(u,r),p(x)}},node_artboard_metrics:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.Md(z,u,r),n(u,w,4*r)}finally{h(u,4*r),p(x)}},node_bounds:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x),c.Nd(z,w,D,x),n(D,r,4*x)}finally{h(D,4*x),p(u)}},context_property_key:(z,w,r)=>{const x=m();let u=0;try{return u=
g(w,r),c.td(z,u,r)}finally{h(u,r),p(x)}},node_script:c.Zd,node_value:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x);const K=c.ee(z,w,D,x);n(D,r,4*x);return K}finally{h(D,4*x),p(u)}},node_string:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x);const K=c.ce(z,w,D,x);n(D,r,x);return K}finally{h(D,x),p(u)}},node_shape_paint:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x);const K=c.be(z,w,D,x);n(D,r,4*x);return K}finally{h(D,4*x),p(u)}}},rive_audio_v1:(null===e||"rive_audio_v1"===e)&&{source:(z,w,r)=>{const x=
m();let u=0;try{return u=g(w,r),c.Me(z,u,r)}finally{h(u,r),p(x)}},source_release:c.Pe,source_duration:c.Oe,source_sample_rate:c.Qe,source_channels:c.Ne,source_to_blob:c.Re,stream:c.Se,stream_ring:c.We,stream_seeks:c.Ze,stream_channels:c.Te,stream_sample_rate:c.Xe,stream_seek_frame:c.Ye,stream_set_loop:c.$e,stream_ended:c.Ue,stream_release:c.Ve,play:c.se,play_at_time:c.ue,play_in_time:c.we,play_at_frame:c.te,play_in_frame:c.ve,time:c.af,time_frame:c.bf,sample_rate:c.ze,processor_sample_rate:c.ye,processor_channels:c.xe,
sound_release:c.De,sound_play:c.Ce,sound_pause:c.Be,sound_resume:c.Ee,sound_stop:c.Ie,sound_seek:c.Fe,sound_seek_frame:c.Ge,sound_completed:c.Ae,sound_time:c.Je,sound_time_frame:c.Ke,sound_volume:c.Le,sound_set_volume:c.He},rive_path_v1:(null===e||"rive_path_v1"===e)&&{"new":c.jk,update:(z,w,r,x,u,D)=>{const K=m();let R=0,Y=0;try{R=g(w,r),Y=g(x,4*u),c.mk(z,R,r,Y,u,D)}finally{h(Y,4*u),h(R,r),p(K)}},release:c.lk,add:c.hk,verbs:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r);const D=c.nk(z,u,r);n(u,w,r);
return D}finally{h(u,r),p(x)}},points:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.kk(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},effect_result:(z,w,r,x)=>{const u=m();let D=0,K=0;try{D=g(z,w),K=g(r,4*x),c.ik(D,w,K,x)}finally{h(K,4*x),h(D,w),p(u)}}},rive_measure_v1:(null===e||"rive_measure_v1"===e)&&{path_new:(z,w,r,x)=>{const u=m();let D=0,K=0;try{return D=g(z,w),K=g(r,4*x),c.Gj(D,w,K,x)}finally{h(K,4*x),h(D,w),p(u)}},contours_new:(z,w,r,x)=>{const u=m();let D=0,K=0;try{return D=
g(z,w),K=g(r,4*x),c.Bj(D,w,K,x)}finally{h(K,4*x),h(D,w),p(u)}},contour_next:c.Aj,length:c.Fj,is_closed:c.Ej,pos_tan:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x),c.Hj(z,w,D,x),n(D,r,4*x)}finally{h(D,4*x),p(u)}},warp:(z,w,r,x,u)=>{const D=m();let K=0;try{K=g(x,4*u),c.Jj(z,w,r,K,u),n(K,x,4*u)}finally{h(K,4*u),p(D)}},extract:c.Cj,extract_read:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{K=g(w,r);R=g(x,4*u);const Y=c.Dj(z,K,r,R,u);n(K,w,r);n(R,x,4*u);return Y}finally{h(R,4*u),h(K,r),p(D)}},release:c.Ij},
rive_paint_v1:(null===e||"rive_paint_v1"===e)&&{"new":c.$j,release:c.ak,style:c.dk,color:c.Xj,thickness:c.ek,join:c.Zj,cap:c.Wj,blend_mode:c.Vj,feather:c.Yj,shader:c.bk,shader_transform:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.ck(z,u,r)}finally{h(u,4*r),p(x)}}},rive_canvas_v1:(null===e||"rive_canvas_v1"===e)&&{"new":c.nf,release:c.pf,width:c.rf,height:c.lf,resize:c.qf,image:c.mf,begin_frame:c.jf,end_frame:c.kf},rive_gpu_v1:(null===e||"rive_gpu_v1"===e)&&{features:(z,w)=>{const r=m();let x=0;
try{x=g(z,4*w);const u=c.ti(x,w);n(x,z,4*w);return u}finally{h(x,4*w),p(r)}},canvas_new:c.ki,canvas_release:c.li,canvas_color_view:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.hi(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},canvas_image:c.ii,canvas_resize:(z,w,r,x,u)=>{const D=m();let K=0;try{K=g(x,4*u);const R=c.mi(z,w,r,K,u);n(K,x,4*u);return R}finally{h(K,4*u),p(D)}},target_view:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Wi(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),
p(x)}},pass_begin:(z,w,r,x)=>{const u=m();let D=0,K=0;try{return D=g(z,w),K=g(r,x),c.xi(D,w,K,x)}finally{h(K,x),h(D,w),p(u)}},pass_set_pipeline:c.Gi,pass_set_vertex_buffer:c.Ji,pass_set_index_buffer:c.Fi,pass_set_bind_group:(z,w,r,x,u)=>{const D=m();let K=0;try{K=g(x,u),c.Di(z,w,r,K,u)}finally{h(K,u),p(D)}},pass_set_viewport:c.Ki,pass_set_scissor:c.Hi,pass_set_stencil_reference:c.Ii,pass_set_blend_color:c.Ei,pass_draw:c.yi,pass_draw_indexed:c.zi,pass_finish:c.Bi,pass_release:c.Ci,image_view:c.ui,
buffer_new:(z,w,r,x,u)=>{const D=m();let K=0;try{return K=g(x,u),c.bi(z,w,r,K,u)}finally{h(K,u),p(D)}},buffer_update:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x),c.fi(z,w,D,x)}finally{h(D,x),p(u)}},buffer_update_blob:c.gi,buffer_new_blob:c.ci,buffer_release:c.ei,texture_new:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.Zi(x,w)}finally{h(x,w),p(r)}},texture_upload:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{K=g(w,r),R=g(x,u),c.aj(z,K,r,R,u)}finally{h(R,u),h(K,r),p(D)}},texture_release:c.$i,sampler_new:(z,
w)=>{const r=m();let x=0;try{return x=g(z,w),c.Ni(x,w)}finally{h(x,w),p(r)}},sampler_release:c.Oi,texture_view_new:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.bj(z,u,r)}finally{h(u,r),p(x)}},texture_view_release:c.cj,shader_target:c.Vi,shader_asset_bytes:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{K=g(w,r);R=g(x,u);const Y=c.Pi(z,K,r,R,u);n(R,x,u);return Y}finally{h(R,u),h(K,r),p(D)}},shader_asset_id:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Qi(z,u,r)}finally{h(u,r),p(x)}},shader_asset_version:(z,
w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Ri(z,u,r)}finally{h(u,r),p(x)}},shader_module_from_asset:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(w,r),c.Si(z,D,r,x)}finally{h(D,r),p(u)}},shader_module_from_rstb:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(z,w),c.Ti(D,w,r,x)}finally{h(D,w),p(u)}},shader_module_release:c.Ui,bind_group_layout_new:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Wh(z,u,r)}finally{h(u,r),p(x)}},bind_group_layout_release:c.Xh,bind_group_layout_from_shader:(z,
w,r,x)=>{const u=m();let D=0;try{return D=g(r,4*x),c.Uh(z,w,D,x)}finally{h(D,4*x),p(u)}},bind_group_layout_from_shaders:(z,w,r,x,u)=>{const D=m();let K=0;try{return K=g(x,4*u),c.Vh(z,w,r,K,u)}finally{h(K,4*u),p(D)}},bind_group_layout_from_entries:(z,w,r,x,u,D,K)=>{const R=m();let Y=0,ua=0;try{return Y=g(w,r),ua=g(u,D),c.Th(z,Y,r,x,ua,D,K)}finally{h(ua,D),h(Y,r),p(R)}},bind_group_new:(z,w,r,x,u,D,K)=>{const R=m();let Y=0,ua=0,Ka=0;try{return Y=g(w,r),ua=g(x,u),Ka=g(D,K),c.Yh(z,Y,r,ua,u,Ka,K)}finally{h(Ka,
K),h(ua,u),h(Y,r),p(R)}},bind_group_release:c.$h,pipeline_new:(z,w,r,x)=>{const u=m();let D=0,K=0;try{return D=g(z,w),K=g(r,x),c.Li(D,w,K,x)}finally{h(K,x),h(D,w),p(u)}},pipeline_release:c.Mi,bind_group_layout_from_compute_entry:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(w,r),c.Sh(z,D,r,x)}finally{h(D,r),p(u)}},bind_group_new_v2:(z,w,r,x)=>{const u=m();let D=0,K=0;try{return D=g(z,w),K=g(r,x),c.Zh(D,w,K,x)}finally{h(K,x),h(D,w),p(u)}},compute_pipeline_new:(z,w,r,x,u,D,K)=>{const R=m();let Y=0,
ua=0,Ka=0;try{return Y=g(w,r),ua=g(x,4*u),Ka=g(D,K),c.si(z,Y,r,ua,u,Ka,K)}finally{h(Ka,K),h(ua,4*u),h(Y,r),p(R)}},compute_pass_begin:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.ni(x,w)}finally{h(x,w),p(r)}},compute_pass_set_pipeline:c.ri,compute_pass_dispatch:c.oi,pass_draw_indirect:c.Ai,compute_pass_dispatch_indirect:c.pi,texture_copy:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x),c.Xi(z,w,D,x)}finally{h(D,x),p(u)}},texture_copy_to_buffer:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x),c.Yi(z,w,
D,x)}finally{h(D,x),p(u)}},buffer_copy:c.ai,buffer_read:c.di,lost:c.vi,lost_message:(z,w)=>{const r=m();let x=0;try{x=g(z,w);const u=c.wi(x,w);n(x,z,w);return u}finally{h(x,w),p(r)}}},rive_mat4_v1:(null===e||"rive_mat4_v1"===e)&&{multiply:(z,w,r,x,u,D)=>{const K=m();let R=0,Y=0,ua=0;try{R=g(z,w),Y=g(r,x),ua=g(u,D),c.zj(R,w,Y,x,ua,D),n(R,z,w)}finally{h(ua,D),h(Y,x),h(R,w),p(K)}},invert:(z,w,r,x)=>{const u=m();let D=0,K=0;try{D=g(z,w);K=g(r,x);const R=c.yj(D,w,K,x);n(D,z,w);return R}finally{h(K,x),
h(D,w),p(u)}}},rive_buffer_v1:(null===e||"rive_buffer_v1"===e)&&{"new":c.ff,update:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.hf(z,u,r)}finally{h(u,r),p(x)}},release:c.gf},rive_mesh_instances_v1:(null===e||"rive_mesh_instances_v1"===e)&&{"new":c.Kj,resize:c.Mj,update:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x),c.Nj(z,w,D,x)}finally{h(D,x),p(u)}},release:c.Lj},rive_blob_v1:(null===e||"rive_blob_v1"===e)&&{asset_bytes:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{K=g(w,r);R=g(x,u);const Y=c.cf(z,K,r,
R,u);n(R,x,u);return Y}finally{h(R,u),h(K,r),p(D)}},asset_read:(z,w,r,x,u,D)=>{const K=m();let R=0,Y=0;try{R=g(w,r);Y=d(u,D);const ua=c.df(z,R,r,x,Y,D);n(Y,u,C(ua,D));return ua}finally{h(Y,D),h(R,r),p(K)}},asset_version:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.ef(z,u,r)}finally{h(u,r),p(x)}}},rive_image_v1:(null===e||"rive_image_v1"===e)&&{from_asset:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.fj(z,u,r)}finally{h(u,r),p(x)}},width:c.kj,height:c.hj,release:c.jj,decode:(z,w,r)=>{const x=
m();let u=0;try{return u=g(z,w),c.dj(u,w,r)}finally{h(u,w),p(x)}},decode_cancel:c.ej,load:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.ij(x,w)}finally{h(x,w),p(r)}},from_pixels:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(r,x),c.gj(z,w,D,x)}finally{h(D,x),p(u)}}},rive_font_v1:(null===e||"rive_font_v1"===e)&&{from_asset:(z,w,r)=>{const x=m();let u=0;try{return u=g(w,r),c.Jh(z,u,r)}finally{h(u,r),p(x)}},decode:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.Hh(x,w)}finally{h(x,w),p(r)}},release:c.Ph,
metrics:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.Oh(z,u,r),n(u,w,4*r)}finally{h(u,4*r),p(x)}},weight:c.Qh,is_italic:c.Nh,axis_count:c.Fh,axis:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x),c.Eh(z,w,D,x),n(D,r,4*x)}finally{h(D,4*x),p(u)}},axis_value:c.Gh,features:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Ih(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},has_glyph:c.Mh,with_options:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{return K=g(w,4*r),R=g(x,4*u),c.Rh(z,K,r,R,u)}finally{h(R,
4*u),h(K,4*r),p(D)}},glyph_verbs:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x);const K=c.Lh(z,w,D,x);n(D,r,x);return K}finally{h(D,x),p(u)}},glyph_points:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x);const K=c.Kh(z,w,D,x);n(D,r,4*x);return K}finally{h(D,4*x),p(u)}}},rive_text_v1:(null===e||"rive_text_v1"===e)&&{"new":c.Ll,release:c.Ml,append:(z,w,r,x,u,D,K,R,Y)=>{const ua=m();let Ka=0;try{Ka=g(w,r),c.Al(z,Ka,r,x,u,D,K,R,Y)}finally{h(Ka,r),p(ua)}},set_marks:c.Pl,clear:c.Dl,layout:(z,w,r)=>{const x=
m();let u=0;try{u=g(w,r),c.Il(z,u,r)}finally{h(u,r),p(x)}},draw:c.El,draw_lines:c.Fl,bounds:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r),c.Bl(z,u,r),n(u,w,4*r)}finally{h(u,4*r),p(x)}},length:c.Jl,lines:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Kl(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},runs:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Nl(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},glyphs:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Gl(z,u,r);n(u,
w,4*r);return D}finally{h(u,4*r),p(x)}},hit_test:c.Hl,caret:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x);const K=c.Cl(z,w,D,x);n(D,r,4*x);return K}finally{h(D,4*x),p(u)}},selection_rects:(z,w,r,x,u)=>{const D=m();let K=0;try{K=g(x,4*u);const R=c.Ol(z,w,r,K,u);n(K,x,4*u);return R}finally{h(K,4*u),p(D)}}},rive_shader_v1:(null===e||"rive_shader_v1"===e)&&{linear:c.Kk,radial:c.Lk,release:c.Mk},rive_test_v1:(null===e||"rive_test_v1"===e)&&{blob:(z,w,r,x)=>{const u=m();let D=0,K=0;try{D=g(z,w);K=g(r,
x);const R=c.zl(D,w,K,x);n(K,r,x);return R}finally{h(K,x),h(D,w),p(u)}}},rive_transition_v1:(null===e||"rive_transition_v1"===e)&&{child_draw:c.Sl,child_width:c.Ul,child_height:c.Tl,child_artboard:c.Rl},rive_renderer_v1:(null===e||"rive_renderer_v1"===e)&&{save:c.xk,restore:c.wk,transform:c.yk,draw_path:c.tk,clip_path:c.pk,modulate_opacity:c.vk,modulate_color:c.uk,draw_image:c.qk,draw_image_mesh:c.rk,draw_image_mesh_instanced:c.sk},rive_net_v1:(null===e||"rive_net_v1"===e)&&{fetch:(z,w,r)=>{const x=
m();let u=0;try{return u=g(z,w),c.Tj(u,w,r)}finally{h(u,w),p(x)}},fetch_cancel:c.Uj,body_read:c.Qj,body_take:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.Rj(z,u,r);n(u,w,C(D,r));return D}finally{h(u,r),p(x)}},body_blob:c.Oj,body_unwait:c.Sj,body_cancel:c.Pj},rive_socket_v1:(null===e||"rive_socket_v1"===e)&&{open:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.vl(x,w)}finally{h(x,w),p(r)}},state:c.xl,close_code:c.sl,buffered:c.ql,send:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.wl(z,u,r)}finally{h(u,
r),p(x)}},next_length:c.ul,take:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.yl(z,u,r);n(u,w,C(D,r));return D}finally{h(u,r),p(x)}},close:c.rl,hold:c.tl},rive_datagram_v1:(null===e||"rive_datagram_v1"===e)&&{has:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.Tg(x,w)}finally{h(x,w),p(r)}},open:(z,w,r,x)=>{const u=m();let D=0,K=0;try{return D=g(z,w),K=g(r,x),c.Wg(D,w,K,x)}finally{h(K,x),h(D,w),p(u)}},state:c.Zg,close_code:c.Sg,send:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.Xg(z,u,r)}finally{h(u,
r),p(x)}},next_length:c.Ug,take:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.$g(z,u,r);n(u,w,C(D,r));return D}finally{h(u,r),p(x)}},signal:(z,w,r)=>{const x=m();let u=0;try{u=g(w,r),c.Yg(z,u,r)}finally{h(u,r),p(x)}},next_signal_length:c.Vg,take_signal:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.ah(z,u,r);n(u,w,C(D,r));return D}finally{h(u,r),p(x)}},close:c.Rg},rive_file_v1:(null===e||"rive_file_v1"===e)&&{decode:(z,w,r,x)=>{const u=m();let D=0,K=0;try{D=g(z,w);K=g(r,4*x);const R=
c.mh(D,w,K,x);n(K,r,4*x);return R}finally{h(K,4*x),h(D,w),p(u)}},decode_blob:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.oh(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},release:c.Dh,artboard_count:c.eh,artboard_name:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,x);const K=c.fh(z,w,D,x);n(D,r,x);return K}finally{h(D,x),p(u)}},bindable:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(w,r),c.gh(z,D,r,x)}finally{h(D,r),p(u)}},bindable_release:c.lh,bindable_name:(z,w,r)=>{const x=m();let u=
0;try{u=g(w,r);const D=c.kh(z,u,r);n(u,w,r);return D}finally{h(u,r),p(x)}},bindable_data:c.hh,host_bindable:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(w,r),c.rh(z,D,r,x)}finally{h(D,r),p(u)}},bindable_equal:c.ih,bindable_identity:c.jh,artboard:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(w,r),c.dh(z,D,r,x)}finally{h(D,r),p(u)}},decode_apart:(z,w,r,x,u,D)=>{const K=m();let R=0,Y=0;try{R=g(z,w);Y=g(u,4*D);const ua=c.nh(R,w,r,x,Y,D);n(Y,u,4*D);return ua}finally{h(Y,4*D),h(R,w),p(K)}},decode_blob_apart:(z,
w,r,x,u)=>{const D=m();let K=0;try{K=g(x,4*u);const R=c.ph(z,w,r,K,u);n(K,x,4*u);return R}finally{h(K,4*u),p(D)}},loaded:c.Ch,isolation:c.sh,grant_xr:c.qh,lane:c.th,lane_isolation:c.wh,lane_stoppable:c.Bh,lane_busy_ms:c.uh,lane_frames:c.vh,lane_stop_after_ms:c.Ah,lane_set_stop_after_ms:c.zh,lane_patience_ms:c.xh,lane_set_patience_ms:c.yh},rive_lanes_v1:(null===e||"rive_lanes_v1"===e)&&{start:(z,w,r,x,u,D)=>{const K=m();let R=0,Y=0;try{return R=g(r,x),Y=g(u,4*D),c.sj(z,w,R,x,Y,D)}finally{h(Y,4*D),
h(R,x),p(K)}},state:c.tj,failed:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.pj(z,u,r);n(u,w,C(D,r));return D}finally{h(u,r),p(x)}},stop:c.uj,release:c.qj,result:c.rj,watch:c.xj,wait:c.vj,cancel_wait:c.oj,wait_within:c.wj},rive_jobs_v1:(null===e||"rive_jobs_v1"===e)&&{threads:c.nj,join:c.lj,join_any:(z,w,r)=>{const x=m();let u=0;try{return u=g(z,4*w),c.mj(u,w,r)}finally{h(u,4*w),p(x)}}},rive_parallel_v1:(null===e||"rive_parallel_v1"===e)&&{size:c.gk,run:c.fk,waiting:()=>{}},rive_shared_v1:(null===
e||"rive_shared_v1"===e)&&{region_create:c.Vk,region_size:c.Zk,region_lock:c.Wk,region_unlock:c.$k,region_read:(z,w,r,x)=>{const u=m();let D=0;try{D=d(r,x);const K=c.Yk(z,w,D,x);n(D,r,0!==K?x:0);return K}finally{h(D,x),p(u)}},region_write:(z,w,r,x)=>{const u=m();let D=0;try{return D=g(r,x),c.al(z,w,D,x)}finally{h(D,x),p(u)}},region_poisoned:c.Xk,atomic_load:c.Pk,atomic_store:c.Qk,atomic_add:c.Nk,atomic_cas:c.Ok,ring_create:c.dl,ring_write:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{return K=g(w,r),
R=g(x,4*u),c.il(z,K,r,R,u)}finally{h(R,4*u),h(K,r),p(D)}},ring_read:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.fl(z,u,r);n(u,w,C(D-1,r));return D}finally{h(u,r),p(x)}},ring_drop:c.el,ring_used:c.hl,ring_signal:c.gl,snapshot_create:c.ml,snapshot_publish:(z,w,r,x,u)=>{const D=m();let K=0,R=0;try{return K=g(w,r),R=g(x,4*u),c.nl(z,K,r,R,u)}finally{h(R,4*u),h(K,r),p(D)}},snapshot_read:(z,w,r)=>{const x=m();let u=0;try{u=d(w,r);const D=c.ol(z,u,r);n(u,w,C(D-1,r));return D}finally{h(u,r),p(x)}},
snapshot_seq:c.pl,read_done:c.Uk,signal_create:c.jl,signal_notify:c.kl,signal_seq:c.ll,blob_create:(z,w)=>{const r=m();let x=0;try{return x=g(z,w),c.Rk(x,w)}finally{h(x,w),p(r)}},blob_size:c.Tk,blob_read:(z,w,r,x)=>{const u=m();let D=0;try{D=d(r,x);const K=c.Sk(z,w,D,x);n(D,r,C(K,x));return K}finally{h(D,x),p(u)}},retain:c.cl,release:c.bl},rive_editor_v1:(null===e||"rive_editor_v1"===e)&&{input_bytes:(z,w,r,x,u,D,K)=>{const R=m();let Y=0,ua=0,Ka=0;try{Y=g(z,w);ua=g(r,x);Ka=d(D,K);const hb=c.bh(Y,
w,ua,x,u,Ka,K);n(Ka,D,C(hb,K));return hb}finally{h(Ka,K),h(ua,x),h(Y,w),p(R)}}},rive_xr_v1:(null===e||"rive_xr_v1"===e)&&{views:(z,w)=>{const r=m();let x=0;try{x=g(z,4*w);const u=c.Am(x,w);n(x,z,4*w);return u}finally{h(x,4*w),p(r)}},view:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.xm(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},input:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.am(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},vibrate:c.wm,input_joints:(z,w,r)=>{const x=
m();let u=0;try{u=g(w,4*r);const D=c.bm(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},display_time:c.Yl,view_target:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x);const K=c.zm(z,w,D,x);n(D,r,4*x);return K}finally{h(D,4*x),p(u)}},view_depth:(z,w,r,x)=>{const u=m();let D=0;try{D=g(r,4*x);const K=c.ym(z,w,D,x);n(D,r,4*x);return K}finally{h(D,4*x),p(u)}},set_clip:c.vm,near:c.cm,far:c.Zl,prefer_blend_mode:c.lm,prefer_space:c.om,refresh_rate:c.qm,refresh_rates:(z,w)=>{const r=m();let x=0;try{x=g(z,
4*w);const u=c.rm(x,w);n(x,z,4*w);return u}finally{h(x,4*w),p(r)}},prefer_refresh_rate:c.nm,foveation:c.$l,prefer_foveation:c.mm,request_room:c.sm,request_room_setup:c.tm,room:(z,w)=>{const r=m();let x=0;try{x=g(z,4*w);const u=c.um(x,w);n(x,z,4*w);return u}finally{h(x,4*w),p(r)}},plane:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.jm(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},plane_outline:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.km(z,u,r);n(u,w,4*r);return D}finally{h(u,
4*r),p(x)}},raycast_planes:(z,w,r,x)=>{const u=m();let D=0,K=0;try{D=g(z,4*w);K=g(r,4*x);const R=c.pm(D,w,K,x);n(K,r,4*x);return R}finally{h(K,4*x),h(D,4*w),p(u)}},anchor_new:(z,w)=>{const r=m();let x=0;try{return x=g(z,4*w),c.Wl(x,w)}finally{h(x,4*w),p(r)}},anchor:(z,w,r)=>{const x=m();let u=0;try{u=g(w,4*r);const D=c.Vl(z,u,r);n(u,w,4*r);return D}finally{h(u,4*r),p(x)}},anchor_release:c.Xl,panel:(z,w)=>{const r=m();let x=0;try{x=g(z,4*w);const u=c.dm(x,w);n(x,z,4*w);return u}finally{h(x,4*w),p(r)}},
panel_show:c.im,panel_follow_head:c.fm,panel_cursor:c.em,panel_place:c.gm,panel_resize:c.hm}}}function l(t,a,e=null){const c=a.Ga??{i:!1},m=()=>{const k=Error(a.j);a.j=null;throw k;},p=()=>{throw Error("librive faulted in a nested script call");},v=()=>{throw Error("script VM was released");};return{Gk:(null===e||"rive_rt_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(0)),Hk:(null===e||"rive_rt_v1"===e)&&(k=>b=>{0===a.g&&
v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(1)),Ak:(null===e||"rive_rt_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(2)),Ek:(null===e||"rive_rt_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(3)),Bk:(null===e||"rive_rt_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==
a.j&&m()})(t(4)),Dk:(null===e||"rive_rt_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(5)),Ck:(null===e||"rive_rt_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{k(a.g)}catch(d){var b=d;a.h=!0;throw b;}a.h&&p();null!==a.j&&m()})(t(6)),Ik:(null===e||"rive_rt_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(7)),Fk:(null===e||"rive_rt_v1"===
e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(8)),Jk:(null===e||"rive_rt_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(9)),zk:(null===e||"rive_rt_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(10)),vg:(null===e||"rive_data_v1"===e)&&
(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(11)),pg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(12)),Uf:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(13)),Vf:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>
{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(14)),Hf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(15)),Kf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(16)),Mf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&
c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(17)),Lf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(18)),If:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(19)),Jf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=
g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(20)),Wf:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(21)),jg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(22)),Lg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,
b;}a.h&&p();null!==a.j&&m()})(t(23)),Jg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(24)),Ag:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(25)),Mg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,
b;}a.h&&p();null!==a.j&&m();return h})(t(26)),Og:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(27)),Bg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(28)),Pg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=
n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(29)),Kg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(30)),Hg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(31)),Ng:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=
g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(32)),Dg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(33)),Fg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(34)),wg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&
p();null!==a.j&&m();return d})(t(35)),Ig:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(36)),Cg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(37)),Gg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,
b;}a.h&&p();null!==a.j&&m();return h})(t(38)),Eg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(39)),zg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(40)),yg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=
n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(41)),Xf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(42)),Yf:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(43)),Rf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&
m();return d})(t(44)),Tf:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(45)),Sf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(46)),zf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(47)),xf:(null===e||"rive_data_v1"===
e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(48)),Af:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(49)),yf:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(50)),Cf:(null===e||"rive_data_v1"===
e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(51)),wf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(52)),Bf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(53)),vf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=
g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(54)),tf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(55)),uf:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(56)),Of:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==
a.j&&m();return h})(t(57)),Pf:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(58)),Qf:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(59)),og:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(60)),mg:(null===
e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(61)),ng:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(62)),tg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(63)),bg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===
a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(64)),dg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(65)),cg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(66)),hg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=
k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(67)),Zf:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(68)),ig:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(69)),ag:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&
p();null!==a.j&&m()})(t(70)),eg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(71)),gg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(72)),fg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(73)),$f:(null===e||"rive_data_v1"===
e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(74)),xg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(75)),Ff:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(76)),Gf:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();
c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(77)),kg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(78)),lg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(79)),Df:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=
g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(80)),Ef:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(81)),rg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(82)),qg:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==
a.j&&m();return d})(t(83)),sg:(null===e||"rive_data_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(84)),Qg:(null===e||"rive_data_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(85)),ug:(null===e||"rive_data_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(86)),Nf:(null===e||"rive_data_v1"===
e)&&(k=>(b,d,g,h,n,C)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(87)),ie:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(88)),md:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(89)),oe:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===
a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(90)),vd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(91)),qe:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(92)),re:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=
!0,b;}a.h&&p();null!==a.j&&m()})(t(93)),Id:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(94)),ud:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(95)),pe:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();
null!==a.j&&m();return d})(t(96)),Fd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(97)),me:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(98)),le:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(99)),
Cd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(100)),ke:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(101)),sd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(102)),ge:(null===e||"rive_artboard_v1"===
e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(103)),je:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h,n,C,I,O,z)=>{0===a.g&&v();c.i&&c.l++;let w;try{w=k(a.g,b,d,g,h,n,C,I,O,z)}catch(r){throw b=r,a.h=!0,b;}a.h&&p();null!==a.j&&m();return w})(t(104)),Dd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();
return h})(t(105)),Jd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(106)),ne:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(107)),Kd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&
p();null!==a.j&&m();return d})(t(108)),Ed:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(109)),nd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(110)),qd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;
}a.h&&p();null!==a.j&&m()})(t(111)),pd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(112)),od:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(113)),rd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();
null!==a.j&&m()})(t(114)),ld:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h,n,C,I,O)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I,O)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(115)),Ld:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(116)),Yd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();
null!==a.j&&m()})(t(117)),de:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(118)),$d:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(119)),fe:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(120)),
ae:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(121)),Pd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(122)),Wd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(123)),Vd:(null===
e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(124)),Td:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(125)),Od:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(126)),
Ud:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(127)),he:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(128)),xd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(129)),wd:(null===
e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(130)),yd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(131)),Bd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(132)),Ad:(null===e||"rive_artboard_v1"===
e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(133)),zd:(null===e||"rive_artboard_v1"===e)&&(k=>void 0===k?q("rive_artboard_v1","drawable_properties"):(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(134)),Xd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,
b;}a.h&&p();null!==a.j&&m();return h})(t(135)),Rd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(136)),Gd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(137)),Hd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&
p();null!==a.j&&m();return d})(t(138)),Sd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(139)),Qd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(140)),Md:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,
a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(141)),Nd:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(142)),td:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(143)),Zd:(null===e||"rive_artboard_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;
}a.h&&p();null!==a.j&&m();return d})(t(144)),ee:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(145)),ce:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(146)),be:(null===e||"rive_artboard_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,
d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(147)),Me:(null===e||"rive_audio_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(148)),Pe:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(149)),Oe:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=
g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(150)),Qe:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(151)),Ne:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(152)),Re:(null===e||"rive_audio_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=
!0,b;}a.h&&p();null!==a.j&&m();return h})(t(153)),Se:(null===e||"rive_audio_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(154)),We:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(155)),Ze:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=
!0,b;}a.h&&p();null!==a.j&&m();return d})(t(156)),Te:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(157)),Xe:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(158)),Ye:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&
p();null!==a.j&&m();return g})(t(159)),$e:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(160)),Ue:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(161)),Ve:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(162)),se:(null===
e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(163)),ue:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(164)),we:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(165)),te:(null===e||
"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(166)),ve:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(167)),af:(null===e||"rive_audio_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(168)),bf:(null===e||"rive_audio_v1"===
e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(169)),ze:(null===e||"rive_audio_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(170)),ye:(null===e||"rive_audio_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(171)),xe:(null===e||"rive_audio_v1"===e)&&(k=>()=>{0===a.g&&v();
c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(172)),De:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(173)),Ce:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(174)),Be:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&
p();null!==a.j&&m()})(t(175)),Ee:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(176)),Ie:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(177)),Fe:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(178)),Ge:(null===
e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(179)),Ae:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(180)),Je:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(181)),Ke:(null===e||"rive_audio_v1"===
e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(182)),Le:(null===e||"rive_audio_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(183)),He:(null===e||"rive_audio_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(184)),jk:(null===e||"rive_path_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&
c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(185)),mk:(null===e||"rive_path_v1"===e)&&(k=>(b,d,g,h,n,C)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(186)),lk:(null===e||"rive_path_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(187)),hk:(null===e||"rive_path_v1"===e)&&(k=>(b,d,g,h,n,C,I,O)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,
d,g,h,n,C,I,O)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(188)),nk:(null===e||"rive_path_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(189)),kk:(null===e||"rive_path_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(190)),ik:(null===e||"rive_path_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,
b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(191)),Gj:(null===e||"rive_measure_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(192)),Bj:(null===e||"rive_measure_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(193)),Aj:(null===e||"rive_measure_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;
try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(194)),Fj:(null===e||"rive_measure_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(195)),Ej:(null===e||"rive_measure_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(196)),Hj:(null===e||"rive_measure_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,
b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(197)),Jj:(null===e||"rive_measure_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(198)),Cj:(null===e||"rive_measure_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(199)),Dj:(null===e||"rive_measure_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;
try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(200)),Ij:(null===e||"rive_measure_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(201)),$j:(null===e||"rive_paint_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(202)),ak:(null===e||"rive_paint_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,
a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(203)),dk:(null===e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(204)),Xj:(null===e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(205)),ek:(null===e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(206)),Zj:(null===
e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(207)),Wj:(null===e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(208)),Vj:(null===e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(209)),Yj:(null===e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();
c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(210)),bk:(null===e||"rive_paint_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(211)),ck:(null===e||"rive_paint_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(212)),nf:(null===e||"rive_canvas_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=
h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(213)),pf:(null===e||"rive_canvas_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(214)),rf:(null===e||"rive_canvas_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(215)),lf:(null===e||"rive_canvas_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&
m();return d})(t(216)),qf:(null===e||"rive_canvas_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(217)),mf:(null===e||"rive_canvas_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(218)),jf:(null===e||"rive_canvas_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&
m();return g})(t(219)),kf:(null===e||"rive_canvas_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(220)),ti:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(221)),ki:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(222)),
li:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(223)),hi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(224)),ii:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(225)),mi:(null===e||"rive_gpu_v1"===
e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(226)),Wi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(227)),xi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(228)),Gi:(null===
e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(229)),Ji:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(230)),Fi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(231)),Di:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>
{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(232)),Ki:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I)}catch(O){throw b=O,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(233)),Hi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(234)),Ii:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&
c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(235)),Ei:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(236)),yi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(237)),zi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n,C)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,
h,n,C)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(238)),Bi:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(239)),Ci:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(240)),ui:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&
m();return h})(t(241)),bi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(242)),fi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(243)),gi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&
m()})(t(244)),ci:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(245)),ei:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(246)),Zi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(247)),
aj:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(248)),$i:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(249)),Ni:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(250)),Oi:(null===e||"rive_gpu_v1"===e)&&
(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(251)),bj:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(252)),cj:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(253)),Vi:(null===e||"rive_gpu_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=
d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(254)),Pi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(255)),Qi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(256)),Ri:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=
n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(257)),Si:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(258)),Ti:(null===e||"rive_gpu_v1"===e)&&(k=>void 0===k?q("rive_gpu_v1","shader_module_from_rstb"):(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(259)),Ui:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===
a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(260)),Wh:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(261)),Xh:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(262)),Uh:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,
b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(263)),Vh:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(264)),Th:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>{0===a.g&&v();c.i&&c.l++;let O;try{O=k(a.g,b,d,g,h,n,C,I)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m();return O})(t(265)),Yh:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>
{0===a.g&&v();c.i&&c.l++;let O;try{O=k(a.g,b,d,g,h,n,C,I)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m();return O})(t(266)),$h:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(267)),Li:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(268)),Mi:(null===e||"rive_gpu_v1"===e)&&(k=>b=>{0===a.g&&v();
c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(269)),Sh:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(270)),Zh:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(271)),si:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>{0===a.g&&
v();c.i&&c.l++;let O;try{O=k(a.g,b,d,g,h,n,C,I)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m();return O})(t(272)),ni:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(273)),ri:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(274)),oi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&
c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(275)),Ai:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(276)),pi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(277)),Xi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=
n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(278)),Yi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(279)),ai:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(280)),di:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==
a.j&&m();return h})(t(281)),vi:(null===e||"rive_gpu_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(282)),wi:(null===e||"rive_gpu_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(283)),zj:(null===e||"rive_mat4_v1"===e)&&(k=>(b,d,g,h,n,C)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&
m()})(t(284)),yj:(null===e||"rive_mat4_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(285)),ff:(null===e||"rive_buffer_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(286)),hf:(null===e||"rive_buffer_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&
m()})(t(287)),gf:(null===e||"rive_buffer_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(288)),Kj:(null===e||"rive_mesh_instances_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(289)),Mj:(null===e||"rive_mesh_instances_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(290)),Nj:(null===
e||"rive_mesh_instances_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(291)),Lj:(null===e||"rive_mesh_instances_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(292)),cf:(null===e||"rive_blob_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(293)),df:(null===
e||"rive_blob_v1"===e)&&(k=>(b,d,g,h,n,C)=>{0===a.g&&v();c.i&&c.l++;let I;try{I=k(a.g,b,d,g,h,n,C)}catch(O){throw b=O,a.h=!0,b;}a.h&&p();null!==a.j&&m();return I})(t(294)),ef:(null===e||"rive_blob_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(295)),fj:(null===e||"rive_image_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(296)),
kj:(null===e||"rive_image_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(297)),hj:(null===e||"rive_image_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(298)),jj:(null===e||"rive_image_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(299)),dj:(null===e||"rive_image_v1"===
e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(300)),ej:(null===e||"rive_image_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(301)),ij:(null===e||"rive_image_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(302)),gj:(null===e||"rive_image_v1"===e)&&(k=>(b,d,g,h)=>
{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(303)),Jh:(null===e||"rive_font_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(304)),Hh:(null===e||"rive_font_v1"===e)&&(k=>void 0===k?q("rive_font_v1","decode"):(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(305)),
Ph:(null===e||"rive_font_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(306)),Oh:(null===e||"rive_font_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(307)),Qh:(null===e||"rive_font_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(308)),Nh:(null===e||"rive_font_v1"===e)&&(k=>b=>
{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(309)),Fh:(null===e||"rive_font_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(310)),Eh:(null===e||"rive_font_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(311)),Gh:(null===e||"rive_font_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&
c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(312)),Ih:(null===e||"rive_font_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(313)),Mh:(null===e||"rive_font_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(314)),Rh:(null===e||"rive_font_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&
v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(315)),Lh:(null===e||"rive_font_v1"===e)&&(k=>void 0===k?q("rive_font_v1","glyph_verbs"):(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(316)),Kh:(null===e||"rive_font_v1"===e)&&(k=>void 0===k?q("rive_font_v1","glyph_points"):(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=
!0,b;}a.h&&p();null!==a.j&&m();return n})(t(317)),Ll:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","new"):()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(318)),Ml:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","release"):b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(319)),Al:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","append"):
(b,d,g,h,n,C,I,O,z)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I,O,z)}catch(w){throw b=w,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(320)),Pl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","set_marks"):(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(321)),Dl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","clear"):b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&
m()})(t(322)),Il:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","layout"):(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(323)),El:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","draw"):(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(324)),Fl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","draw_lines"):(b,d,g,h,n)=>{0===a.g&&v();
c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(325)),Bl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","bounds"):(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(326)),Jl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","length"):b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(327)),Kl:(null===e||
"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","lines"):(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(328)),Nl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","runs"):(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(329)),Gl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","glyphs"):(b,d,g)=>{0===a.g&&v();
c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(330)),Hl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","hit_test"):(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(331)),Cl:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","caret"):(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==
a.j&&m();return n})(t(332)),Ol:(null===e||"rive_text_v1"===e)&&(k=>void 0===k?q("rive_text_v1","selection_rects"):(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(333)),Kk:(null===e||"rive_shader_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>{0===a.g&&v();c.i&&c.l++;let O;try{O=k(a.g,b,d,g,h,n,C,I)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m();return O})(t(334)),Lk:(null===e||"rive_shader_v1"===e)&&(k=>(b,d,g,h,n,C)=>{0===
a.g&&v();c.i&&c.l++;let I;try{I=k(a.g,b,d,g,h,n,C)}catch(O){throw b=O,a.h=!0,b;}a.h&&p();null!==a.j&&m();return I})(t(335)),Mk:(null===e||"rive_shader_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(336)),zl:(null===e||"rive_test_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(337)),Sl:(null===e||"rive_transition_v1"===e)&&(k=>(b,d)=>{0===
a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(338)),Ul:(null===e||"rive_transition_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(339)),Tl:(null===e||"rive_transition_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(340)),Rl:(null===e||"rive_transition_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;
let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(341)),xk:(null===e||"rive_renderer_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(342)),wk:(null===e||"rive_renderer_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(343)),yk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I)}catch(O){throw b=
O,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(344)),tk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(345)),pk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(346)),vk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(347)),
uk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(348)),qk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(349)),rk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d,g,h,n,C,I,O)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I,O)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(350)),
sk:(null===e||"rive_renderer_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I)}catch(O){throw b=O,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(351)),Tj:(null===e||"rive_net_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(352)),Uj:(null===e||"rive_net_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(353)),Qj:(null===e||
"rive_net_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(354)),Rj:(null===e||"rive_net_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(355)),Oj:(null===e||"rive_net_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(356)),Sj:(null===e||"rive_net_v1"===
e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(357)),Pj:(null===e||"rive_net_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(358)),vl:(null===e||"rive_socket_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(359)),xl:(null===e||"rive_socket_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=
k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(360)),sl:(null===e||"rive_socket_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(361)),ql:(null===e||"rive_socket_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(362)),wl:(null===e||"rive_socket_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=
h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(363)),ul:(null===e||"rive_socket_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(364)),yl:(null===e||"rive_socket_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(365)),rl:(null===e||"rive_socket_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&
p();null!==a.j&&m()})(t(366)),tl:(null===e||"rive_socket_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(367)),Tg:(null===e||"rive_datagram_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(368)),Wg:(null===e||"rive_datagram_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&
m();return n})(t(369)),Zg:(null===e||"rive_datagram_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(370)),Sg:(null===e||"rive_datagram_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(371)),Xg:(null===e||"rive_datagram_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(372)),
Ug:(null===e||"rive_datagram_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(373)),$g:(null===e||"rive_datagram_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(374)),Yg:(null===e||"rive_datagram_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(375)),Vg:(null===
e||"rive_datagram_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(376)),ah:(null===e||"rive_datagram_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(377)),Rg:(null===e||"rive_datagram_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(378)),mh:(null===e||"rive_file_v1"===
e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(379)),oh:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(380)),Dh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(381)),eh:(null===e||"rive_file_v1"===e)&&(k=>b=>
{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(382)),fh:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(383)),gh:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(384)),lh:(null===e||"rive_file_v1"===e)&&
(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(385)),kh:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(386)),hh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(387)),rh:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&
v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(388)),ih:(null===e||"rive_file_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(389)),jh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(390)),dh:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&
v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(391)),nh:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g,h,n,C)=>{0===a.g&&v();c.i&&c.l++;let I;try{I=k(a.g,b,d,g,h,n,C)}catch(O){throw b=O,a.h=!0,b;}a.h&&p();null!==a.j&&m();return I})(t(392)),ph:(null===e||"rive_file_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(393)),Ch:(null===e||"rive_file_v1"===
e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(394)),sh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(395)),qh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(396)),th:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;
let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(397)),wh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(398)),Bh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(399)),uh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,
b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(400)),vh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(401)),Ah:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(402)),zh:(null===e||"rive_file_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=
g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(403)),xh:(null===e||"rive_file_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(404)),yh:(null===e||"rive_file_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(405)),sj:(null===e||"rive_lanes_v1"===e)&&(k=>(b,d,g,h,n,C)=>{0===a.g&&v();c.i&&c.l++;let I;try{I=k(a.g,b,d,g,h,n,C)}catch(O){throw b=O,a.h=!0,b;}a.h&&
p();null!==a.j&&m();return I})(t(406)),tj:(null===e||"rive_lanes_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(407)),pj:(null===e||"rive_lanes_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(408)),uj:(null===e||"rive_lanes_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&
m()})(t(409)),qj:(null===e||"rive_lanes_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(410)),rj:(null===e||"rive_lanes_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(411)),xj:(null===e||"rive_lanes_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(412)),vj:(null===
e||"rive_lanes_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(413)),oj:(null===e||"rive_lanes_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(414)),wj:(null===e||"rive_lanes_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(415)),nj:(null===e||"rive_jobs_v1"===
e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(416)),lj:(null===e||"rive_jobs_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(417)),mj:(null===e||"rive_jobs_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(418)),gk:(null===e||"rive_parallel_v1"===e)&&
(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(419)),fk:(null===e||"rive_parallel_v1"===e)&&(k=>void 0===k?q("rive_parallel_v1","run"):b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(420)),Vk:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(421)),Zk:(null===
e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(422)),Wk:(null===e||"rive_shared_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(423)),$k:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(424)),Yk:(null===e||"rive_shared_v1"===e)&&
(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(425)),al:(null===e||"rive_shared_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(426)),Xk:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(427)),Pk:(null===e||"rive_shared_v1"===
e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(428)),Qk:(null===e||"rive_shared_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(429)),Nk:(null===e||"rive_shared_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(430)),Ok:(null===e||"rive_shared_v1"===
e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(431)),dl:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(432)),il:(null===e||"rive_shared_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(433)),fl:(null===e||
"rive_shared_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(434)),el:(null===e||"rive_shared_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(435)),hl:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(436)),gl:(null===
e||"rive_shared_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(437)),ml:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(438)),nl:(null===e||"rive_shared_v1"===e)&&(k=>(b,d,g,h,n)=>{0===a.g&&v();c.i&&c.l++;let C;try{C=k(a.g,b,d,g,h,n)}catch(I){throw b=I,a.h=!0,b;}a.h&&p();null!==a.j&&m();return C})(t(439)),
ol:(null===e||"rive_shared_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(440)),pl:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(441)),Uk:(null===e||"rive_shared_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{k(a.g)}catch(d){var b=d;a.h=!0;throw b;}a.h&&p();null!==a.j&&m()})(t(442)),jl:(null===e||"rive_shared_v1"===
e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(443)),kl:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(444)),ll:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(445)),Rk:(null===e||"rive_shared_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&
c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(446)),Tk:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(447)),Sk:(null===e||"rive_shared_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(448)),cl:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&
c.l++;let d;try{d=k(a.g,b)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m();return d})(t(449)),bl:(null===e||"rive_shared_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(450)),bh:(null===e||"rive_editor_v1"===e)&&(k=>void 0===k?q("rive_editor_v1","input_bytes"):(b,d,g,h,n,C,I)=>{0===a.g&&v();c.i&&c.l++;let O;try{O=k(a.g,b,d,g,h,n,C,I)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m();return O})(t(451)),Am:(null===e||"rive_xr_v1"===
e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(452)),xm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(453)),am:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(454)),wm:(null===e||"rive_xr_v1"===
e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(455)),bm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(456)),Yl:(null===e||"rive_xr_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(457)),zm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g,h)=>{0===
a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(458)),ym:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(459)),vm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(460)),cm:(null===e||"rive_xr_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&
c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(461)),Zl:(null===e||"rive_xr_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(462)),lm:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(463)),om:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&
p();null!==a.j&&m()})(t(464)),qm:(null===e||"rive_xr_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(465)),rm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(466)),nm:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(467)),$l:(null===
e||"rive_xr_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{var b=k(a.g)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m();return b})(t(468)),mm:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(469)),sm:(null===e||"rive_xr_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{k(a.g)}catch(d){var b=d;a.h=!0;throw b;}a.h&&p();null!==a.j&&m()})(t(470)),tm:(null===e||"rive_xr_v1"===e)&&(k=>()=>{0===a.g&&v();c.i&&c.l++;try{k(a.g)}catch(d){var b=
d;a.h=!0;throw b;}a.h&&p();null!==a.j&&m()})(t(471)),um:(null===e||"rive_xr_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(472)),jm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(473)),km:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=n,
a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(474)),pm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g,h)=>{0===a.g&&v();c.i&&c.l++;let n;try{n=k(a.g,b,d,g,h)}catch(C){throw b=C,a.h=!0,b;}a.h&&p();null!==a.j&&m();return n})(t(475)),Wl:(null===e||"rive_xr_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(476)),Vl:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;let h;try{h=k(a.g,b,d,g)}catch(n){throw b=
n,a.h=!0,b;}a.h&&p();null!==a.j&&m();return h})(t(477)),Xl:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(478)),dm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d)=>{0===a.g&&v();c.i&&c.l++;let g;try{g=k(a.g,b,d)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m();return g})(t(479)),im:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(480)),
fm:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(481)),em:(null===e||"rive_xr_v1"===e)&&(k=>b=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b)}catch(d){throw b=d,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(482)),gm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d,g,h,n,C,I)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I)}catch(O){throw b=O,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(483)),hm:(null===e||"rive_xr_v1"===e)&&(k=>(b,d)=>{0===
a.g&&v();c.i&&c.l++;try{k(a.g,b,d)}catch(g){throw b=g,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(484)),sf:(null===e||"env"===e)&&(k=>(b,d,g)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g)}catch(h){throw b=h,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(485)),Ql:(null===e||"env"===e)&&(k=>(b,d,g,h,n,C,I,O)=>{0===a.g&&v();c.i&&c.l++;try{k(a.g,b,d,g,h,n,C,I,O)}catch(z){throw b=z,a.h=!0,b;}a.h&&p();null!==a.j&&m()})(t(486))}}function q(t,a){return()=>{throw Error("failed to call unlinked import function "+t+"."+a);
}}function y(t,a,e){if(a+e>t.byteLength)throw Error("out of bounds memory access");}function A(t,a){a>>>=0;if(4>a)return 0;y(t,a,0);const e=(new DataView(t)).getUint32(a-4,!0);y(t,a,e);return e}function E(t,a,e){a>>>=0;e>>>=0;y(t,a,e);if("undefined"!==typeof TextDecoder)return(new TextDecoder("utf-16le",{ignoreBOM:!0})).decode(new Uint8Array(t,a,e));t=0===a%2?new Uint16Array(t,a,e>>1):new Uint16Array(t.slice(a,a+e-e%2));a="";for(e=0;e<t.length;e+=4096)a+=String.fromCharCode.apply(null,t.subarray(e,
e+4096));return a}function F(t,a,e){let c=Ob.get(e);void 0===c&&(c=new Map,Ob.set(e,c));e=c.get(a);if(void 0===e){for(let m=0;32>m&&void 0===e;m++){const p=a+16+4*m>>>2;0===Atomics.compareExchange(t,p,0,1)&&(e={ja:p,mb:2+m})}e??={ja:-1,mb:34+Atomics.add(t,a+144>>>2,1)};c.set(a,e)}return e}function G(t,a,e,c,m=null,p=()=>{},v=0){a>>>=0;const k=e%4294967296,b=Math.floor(e/4294967296);let d=null,g=null,h=null,n=null,C=null,I=null;const O=()=>{const M=t();M!==d&&(d=M,g=new Uint8Array(d),h=new Int32Array(d),
n=new Uint32Array(d))};O();const z=F(h,a,v);null!==m&&Atomics.store(m,2,z.mb);const w=(M,ba)=>{const aa=c().buffer;aa!==C&&(C=aa,I=new Uint8Array(aa));return M+ba<=I.length?I:null},r=(M,ba,aa,ha,sa)=>{for(let ma=0;ma<sa;ma++)M[ba+ma]=aa[ha+ma]},x=M=>{for(null!==m&&Atomics.store(m,3,M);0!==Atomics.compareExchange(h,M>>>2,0,z.mb);)if(null!==m&&0!==Atomics.load(m,5))throw Atomics.store(m,3,0),R(),Error("processor output ended");},u=M=>{Atomics.store(h,M>>>2,0);null!==m&&Atomics.store(m,3,0)};let D=0;
const K=(M,ba)=>{O();M>>>=0;if(0===(M&2147483648))return 0;var aa=(M&2147483647)>>>12,ha=Atomics.load(n,a+148+4*(aa>>>10)>>>2);if(0===ha)return 0;aa=ha+24*(aa&1023);ha=aa>>>2;if(0<=z.ja){if(Atomics.store(n,z.ja,aa),ha=Atomics.load(n,ha),0===(ha&4096)||0!==((ha^M)&4095))return Atomics.store(n,z.ja,1),0}else for(;;){const sa=Atomics.load(n,ha);if(0===(sa&4096)||0!==((sa^M)&4095))return 0;if(Atomics.compareExchange(n,ha,sa,sa+8192)===sa)break}D=aa;M=Atomics.load(n,aa+4>>>2);return n[M>>>2]!==ba||n[aa+
16>>>2]!==k||n[aa+20>>>2]!==b?(R(),0):M},R=()=>{0!==D&&(0<=z.ja?Atomics.store(n,z.ja,1):Atomics.sub(n,D+0>>>2,8192),D=0)},Y=M=>{M=K(M,3);if(0!==M){4294967295===Atomics.add(n,M+24>>>2,1)&&Atomics.add(n,M+28>>>2,1);x(M+4);try{const ba=n[M+16>>>2],aa=n[M+32>>>2]>>>2;for(let ha=0;ha<ba;ha++){const sa=n[aa+ha]+0>>>2;Atomics.add(h,sa,1);Atomics.notify(h,sa)}}finally{u(M+4),R()}}},ua=(M,ba,aa,ha,sa)=>{const ma=Math.min(sa,n[M+8>>>2]-ba);r(g,M+32+ba,aa,ha,ma);r(g,M+32,aa,ha+ma,sa-ma)},Ka=(M,ba,aa,ha,sa)=>
{var ma=n[M+8>>>2];ba%=ma;ma=Math.min(sa,ma-ba);r(aa,ha,g,M+32+ba,ma);r(aa,ha+ma,g,M+32,sa-ma)},hb=new Uint8Array(4),Bb=new Uint32Array(hb.buffer),mb=()=>{p("a processor cannot pass shared objects through rings or snapshots, as the audio thread may not hold or give them back; pass them in Audio.start's argument");return 0},lc=(M,ba,aa,ha)=>{M=K(M,1);if(0===M)return 0;let sa=0,ma=0;x(M+4);try{const Ra=n[M+20>>>2];if(0===Ra)return 0;const Oa=n[M+16>>>2];Ka(M,Oa,hb,0,4);ma=Bb[0];if(0!==(ma&2147483648))return mb();
if(null===ba){if(ma<=ha)return 0}else{if(0===aa||ma>ha)return ma+1;Ka(M,Oa+4,ba,aa,ma)}n[M+16>>>2]=(Oa+4+ma)%n[M+8>>>2];n[M+20>>>2]=Ra-4-ma;sa=n[M+28>>>2]}finally{u(M+4),R()}Y(sa);return ma+1},vb=(M,ba,aa)=>{M=K(M,0);if(0===M)return-1;try{ba>>>=0;var ha=0!==(ba&3)||ba+4>n[M+8>>>2]?-1:M+32+ba>>>2;return 0>ha?-1:aa(ha)>>>0}finally{R()}};return{region_create:()=>0,region_size:M=>{M=K(M,0);if(0===M)return 0;M=n[M+8>>>2];R();return M},region_lock:()=>0,region_unlock:()=>{},region_read:()=>0,region_write:()=>
0,region_poisoned:M=>{M=K(M,0);if(0===M)return 0;M=0!==n[M+16>>>2]?1:0;R();return M},atomic_load:(M,ba)=>vb(M,ba,aa=>Atomics.load(h,aa)),atomic_store:(M,ba,aa)=>vb(M,ba,ha=>{Atomics.store(h,ha,aa|0);return 0}),atomic_add:(M,ba,aa)=>vb(M,ba,ha=>Atomics.add(h,ha,aa|0)),atomic_cas:(M,ba,aa,ha)=>vb(M,ba,sa=>Atomics.compareExchange(h,sa,aa|0,ha|0)),ring_create:()=>0,ring_write:(M,ba,aa,ha,sa)=>{ba>>>=0;aa>>>=0;ha=w(ba,aa);M=null!==ha?K(M,1):0;if(0===M)return 0;if(0!==sa)return R(),mb();sa=0;x(M+4);try{const ma=
n[M+8>>>2];if(4+aa>ma)return 2;const Ra=n[M+20>>>2];if(Ra+4+aa>ma)return 0;const Oa=n[M+16>>>2];Bb[0]=aa;ua(M,(Oa+Ra)%ma,hb,0,4);ua(M,(Oa+Ra+4)%ma,ha,ba,aa);n[M+20>>>2]=Ra+4+aa;sa=n[M+24>>>2]}finally{u(M+4),R()}Y(sa);return 1},ring_read:(M,ba,aa)=>{ba>>>=0;aa>>>=0;const ha=w(ba,aa);return null!==ha?lc(M,ha,ba,aa):0},ring_drop:(M,ba)=>lc(M,null,0,ba>>>0),ring_used:M=>{M=K(M,1);if(0===M)return 0;x(M+4);const ba=n[M+20>>>2];u(M+4);R();return ba},ring_signal:(M,ba)=>{M=K(M,1);if(0===M)return 0;ba=n[M+
(0!==ba?28:24)>>>2];R();return ba},snapshot_create:()=>0,snapshot_publish:(M,ba,aa,ha,sa)=>{ba>>>=0;aa>>>=0;ha=w(ba,aa);M=null!==ha?K(M,2):0;if(0===M)return 0;try{const Ra=n[M+8>>>2];if(0!==sa)return mb();if(aa>Ra)return 0;x(M+4);try{sa=M+16>>>2;var ma=Atomics.load(n,sa);const Oa=M+40>>>2;if(0!==((0!==ma?Atomics.load(n,Oa+ma-1):0)&2147483648))return mb();ma%=2;const ib=(M+32>>>2)+ma,nb=Atomics.load(n,ib)|1;Atomics.store(n,ib,nb);Atomics.load(n,ib);r(g,M+48+ma*Ra,ha,ba,aa);Atomics.store(n,Oa+ma,aa);
Atomics.store(n,ib,nb+1);Atomics.store(n,sa,ma+1);4294967295===Atomics.add(n,M+24>>>2,1)&&Atomics.add(n,M+28>>>2,1)}finally{u(M+4)}return 1}finally{R()}},snapshot_read:(M,ba,aa)=>{ba>>>=0;aa>>>=0;const ha=w(ba,aa);M=null!==ha?K(M,2):0;if(0===M)return 0;try{for(;;){const ma=Atomics.load(n,M+16>>>2);if(0===ma)return 0;var sa=ma-1;const Ra=(M+32>>>2)+sa,Oa=Atomics.load(n,Ra);if(0!==(Oa&1))continue;const ib=Atomics.load(n,(M+40>>>2)+sa),nb=n[M+8>>>2];sa=M+48+sa*nb;const mc=0!==(ib&2147483648),Pb=Math.min(ib,
nb);!mc&&0!==ba&&Pb<=aa&&r(ha,ba,g,sa,Pb);if(Atomics.compareExchange(n,Ra,Oa,Oa)===Oa)return mc?mb():Pb+1}}finally{R()}},snapshot_seq:M=>{M=K(M,2);if(0===M)return 0;M=4294967296*Atomics.load(n,M+28>>>2)+Atomics.load(n,M+24>>>2);R();return M},signal_create:()=>0,signal_notify:M=>Y(M),signal_seq:M=>{M=K(M,3);if(0===M)return 0;M=4294967296*Atomics.load(n,M+28>>>2)+Atomics.load(n,M+24>>>2);R();return M},blob_create:()=>0,blob_size:M=>{M=K(M,4);if(0===M)return 0;M=n[M+8>>>2];R();return M},blob_read:(M,
ba,aa,ha)=>{ba>>>=0;aa>>>=0;ha>>>=0;const sa=w(aa,ha);M=null!==sa?K(M,4):0;if(0===M)return 0;const ma=n[M+8>>>2];ha=ba<ma?Math.min(ha,ma-ba):0;r(sa,aa,g,M+16+ba,ha);R();return ha},retain:()=>0,release:()=>{}}}function L(t,a,e){const c=Atomics.load(e,2);2>c||(t=new Int32Array(t()),e=Atomics.load(e,3),0!==e&&Atomics.compareExchange(t,e>>>2,c,0),34>c&&Atomics.store(t,((a>>>0)+16>>>2)+c-2,0))}function Q(t){return String(t?.message??t)}function T(t,a,e=new Map){const c=v=>{const k=t().buffer;return E(k,
v,A(k,v))},m={};for(var p of Cb)m[p]=v=>a(c(v));p=v=>k=>{k=c(k);const b=e.get(k);void 0===b?a(`Timer '${k}' does not exist`):(v&&e.delete(k),a(`${k}: ${(ab()-b).toFixed(3)}ms`))};m["console.caller"]=()=>{};m["console.time"]=v=>e.set(c(v),ab());m["console.timeLog"]=p(!1);m["console.timeEnd"]=p(!0);return m}function V(t){let a=null,e=null;const c=p=>e??Q(p),m={env:T(()=>a,t.log,t.Ra),rive_shared_v1:t.kb(()=>a),rive_rt_v1:{now:t.now??ab},rive_lane_v1:{error:(p,v)=>{e=E(a.buffer,p,v);t.Zc?.(e)},fuel_check:t.$a??
Ic}};void 0!==t.hb&&(m[t.hb]=t.Fb(()=>a));try{const p=(new WebAssembly.Instance(t.module,m)).exports;a=p.memory;return{exports:p,memory:a,Za:c}}catch(p){return{error:e??Q(p)}}}function U(t,a,e=!1){try{const c=t.exports;c[e?"__riveLaneReset":"__riveLiftedStart"]?.();const m=a.input,p=c.__rive_lane_alloc(m.length)>>>0;(new Uint8Array(t.memory.buffer,p,m.length)).set(m);const v=c[a.prefix+a.Ya](p,m.length,...(a.kc??[]));a.fa&&c.__rive_lane_free(p);return{result:v}}catch(c){return{error:t.Za(c)}}}function la(t){const a=
V(t);t=void 0===a.error?U(a,t):a;return void 0===t.error?{...a,result:t.result}:t}function oa(t,a,e,c,m,p){let v=null;const k=I=>{v??=I};var b=ab()+1E3,d="processor init overran its budget";const g=la({module:t,kb:I=>m(I,k),log:p,$a:()=>{if(ab()>b)throw d;},prefix:Qb.processor,Ya:a,input:e,kc:[c.sampleRate,c.Wc,c.channels],fa:!0});if(void 0!==g.error||null!==v)return{error:g.error??v};b=Infinity;d="processor overran its block budget";const h=g.exports,n=g.memory;let C=null;return{qa:{kd(I,O,z,w=0){0<
w&&(b=ab()+w);try{const r=h.__rive_processor_process(I,O)>>>0;if(null!==v)return v;const x=I*c.channels;if(null===C||C.buffer!==n.buffer||C.byteOffset!==r||C.length!==x)C=new Float32Array(n.buffer,r,x);z(C);h.__riveFrameMinor?.();return null}catch(r){return g.Za(r)}finally{b=Infinity}}}}}function ya(t,a){a=performance.now()+a;for(let e=1;;e++){if(t())return!0;if(0===(e&63)&&performance.now()>=a)return!1}}function Ja(){const t=new MessageChannel;return new Promise(a=>{t.port1.onmessage=()=>{t.port1.close();
a()};t.port2.postMessage(0)})}function da(t,a,e,c){const m={},p={rive_rt_v1:{now:()=>{if(null!==e.view&&0!==Atomics.load(e.view,e.stop))throw Error("stopped by another part");return performance.now()+c},budget_exceeded:v=>{e.Ba=v;throw Error("execution exceeded timeout");},error:(v,k)=>{e.ca=[v,k]},debug_enter:()=>{},debug_line:()=>0,debug_leave:()=>{}},rive_parallel_v1:{waiting:()=>{}}};for(const v of WebAssembly.Module.imports(t)){let k,b;t=(k=m)[b=v.module]??(k[b]={});"memory"===v.kind?t[v.name]=
a:"function"===v.kind&&(t[v.name]=p[v.module]?.[v.name]??(()=>{throw Error(`parallel code called the host through ${v.module}.${v.name}`);}))}return m}function W(){function t(v,k,b){-1===Atomics.compareExchange(m,48,-1,v)&&(v=k.state,null!==v.ca?(m[49]=2,m[50]=v.ca[0],m[51]=v.ca[1]):0<=v.Ba?(m[49]=3,m[52]=v.Ba):(m[49]=1,b=(new TextEncoder).encode(String(b?.message??b)).subarray(0,512),(new Uint8Array(m.buffer,4544,b.length)).set(b),m[53]=b.length),Atomics.store(k.view,k.state.stop,1))}function a(v){var k=
128+16*p;if(Atomics.compareExchange(m,k+1,v,0)!==v)return!1;v=m[k+2];k=m[32];const b=c.get(m[33]);if(void 0===b)return!0;var d=b.memory.buffer;b.buffer!==d&&(b.buffer=d,b.view=new Int32Array(d));d=b.view;var g=m[34]>>>0;const h=b.state;h.ca=null;h.Ba=-1;h.view=d;h.stop=g+640>>>2;var n=b.exports;0!==b.Sb&&(n.__riveCallSpill.value=b.Sb+65520);try{n.__riveLoadGlobals(m[35])}catch(z){return t(v,b,z),!0}const C=d[g+12>>>2],I=d[g>>>2],O=d[g+4>>>2];g=d[g+8>>>2]>>>2;n=n.__riveParallelCall;for(let z=v;z<C&&
0===Atomics.load(d,h.stop);z+=k)try{n(I,d[g+z],O)}catch(w){t(v,b,w);break}return!0}async function e(){if(String(p)!==globalThis.process?.env?.RIVE_PARALLEL_DEAF_THREAD){var v=Atomics.load(m,0),k=()=>Atomics.load(m,0)!==v,b=globalThis.navigator?.userAgent??"";b="function"===typeof Atomics.waitAsync&&!(b.includes("AppleWebKit/")&&!b.includes("Chrome/"))&&void 0===globalThis.process?.env?.RIVE_PARALLEL_TIMED_WAITS;Atomics.store(m,54,b?1:2);for(var d=performance.now();;)if(ya(k,.05))v=Atomics.load(m,
0),Atomics.store(m,16*p+131,v),a(v)&&Atomics.store(m,128+16*p,v);else{Atomics.add(m,16,1);if(b){const g=Atomics.waitAsync(m,0,v);g.async&&await g.value}else 2<=performance.now()-d?(await Ja(),d=performance.now()):Atomics.wait(m,0,v,2);Atomics.sub(m,16,1)}}}const c=new Map;let m=null,p=-1;return{message(v){var k=v?.riveParallelTeam;if(void 0!==k)return m=new Int32Array(k.words),p=k.index,e(),!0;k=v?.riveParallelVm;if(void 0!==k){v=new Int32Array(k.ready);const d={ca:null,Ba:-1,view:null,stop:0};try{var b=
new WebAssembly.Module(k.bytes);const g=k.memory,h=(new WebAssembly.Instance(b,da(b,g,d,performance.timeOrigin-k.origin))).exports,n=void 0===h.__riveSpillFloor?0:k.spill;0!==n&&(h.__riveSpillFloor.value=n);c.set(k.key,{exports:h,memory:g,state:d,Sb:n,buffer:null,view:null});Atomics.store(v,p,1)}catch(g){Atomics.store(v,p,2)}Atomics.notify(v,p);return!0}b=v?.riveParallelDrop;return void 0!==b?(c.delete(b),!0):!1}}}function ja(t){function a(b){for(p??={R:new Int32Array(new SharedArrayBuffer(5056)),
ka:[],fb:[]};p.ka.length+1<Math.min(b,64);){const d=p.ka.length,g=t.start();if(null===g)break;g.postMessage({riveParallelTeam:{words:p.R.buffer,index:d}});p.ka.push(g)}return p}function e(b){const d=p.fb[b];if(void 0===d)return!0;if(Atomics.load(p.R,16*b+131)===d)return!1;p.fb[b]=void 0;return!0}function c(b,d,g){const h=p.R,n=128+16*d;Atomics.load(h,n+1)===b.Ha&&(0===Atomics.load(b.view,b.stop)&&1E3<=g-b.nc&&b.na(Error("a thread of the page's team did not start its part of a parallel call within 1000 ms")),
0!==Atomics.load(b.view,b.stop)?Atomics.compareExchange(h,n+1,b.Ha,0)===b.Ha&&(p.fb[d]=Atomics.load(h,n+3),b.Ub.add(d)):1<=g-b.$b&&(b.$b=g,Atomics.notify(h,0)))}function m(b,d){const g=p.R;for(const h of b.Bb){const n=128+16*h;for(let C=1;Atomics.load(g,n)!==b.Ha;C++)if(0===(C&1023)){if(b.Ub.has(h))break;if(0===Atomics.load(b.view,b.stop)&&void 0!==d)try{d()}catch(I){b.na(I)}c(b,h,performance.now())}}}let p=null,v=1,k=null;return{Cm:function(b,d,g){const h=b.instance.exports;if(1>=g||!t.tc()||void 0===
h.__riveParallelCall||void 0===h.__riveSaveGlobals||void 0===h.__riveRawAlloc)return null;({ka:g}=a(g));if(0===g.length)return null;const n=O=>{try{return h.__riveRawAlloc(O)>>>0}catch{return 0}},C=n(Math.max(h.__riveGlobalBytes.value,4));if(0===C)return null;const I={key:v++,xb:C,ready:new Int32Array(new SharedArrayBuffer(4*g.length)),jb:!1};g.forEach((O,z)=>{const w=n(65520);0===w?Atomics.store(I.ready,z,2):O.postMessage({riveParallelVm:{key:I.key,bytes:d,memory:b.memory,spill:w,ready:I.ready.buffer,
origin:performance.timeOrigin}})});return I},ready:async function(b){const d=performance.now()+1E4;for(;b.ready.some(g=>0===g)&&performance.now()<d;)await new Promise(g=>setTimeout(g,1))},release:function(b){for(const d of p?.ka??[])d.postMessage({riveParallelDrop:b.key})},Bm:function(b,d,g,h){if(d?.jb)throw Error("parallel calls cannot nest");if(0!==(g&3))throw Error("parallel call control block is not aligned");var n=b.memory.buffer;b.Zb?.buffer!==n&&(b.Zb=new Int32Array(n));const C=b.Zb;n=C[g+
12>>>2];const I=[];for(var O=0;O<(d?.ready.length??0)&&I.length+1<n;O++)1===Atomics.load(d.ready,O)&&e(O)&&I.push(O);O=I.length+1;0!==C[g+16>>>2]&&(n=O,C[g+12>>>2]=n);C[g+16>>>2]=O>=n?1:0;for(var z of[128,256,384,512,516,640,20])Atomics.store(C,g+z>>>2,0);const w=b.instance.exports;b=w.__riveParallelCall;z=C[g+0>>>2];const r=C[g+4>>>2],x=C[g+8>>>2]>>>2;if(1===O){for(d=0;d<n;d++)b(z,C[x+d],r);return 1}const u=p.R;d.jb=!0;try{w.__riveSaveGlobals(d.xb);u[32]=O;u[33]=d.key;u[34]=g;u[35]=d.xb;Atomics.store(u,
48,-1);const K=Atomics.load(u,0)+1|0||1;I.forEach((Y,ua)=>{Y=128+16*Y;u[Y+2]=ua+1;Atomics.store(u,Y+1,K)});Atomics.store(u,0,K);0!==Atomics.load(u,16)&&Atomics.notify(u,0);let R=null;var D=performance.now();k={Bb:I,Ha:K,view:C,stop:g+640>>>2,nc:D,$b:D,Ub:new Set,na(Y){R??=Y;-1===Atomics.compareExchange(u,48,-1,0)&&Atomics.store(C,g+640>>>2,1)}};for(D=0;D<n&&0===Atomics.load(C,g+640>>>2);D+=O)try{b(z,C[x+D],r)}catch(Y){k.na(Y);break}m(k,w.__riveFuelCheck);if(0<Atomics.load(u,48)){const Y=u[49];if(2===
Y)h.ca(u[50],u[51]);else if(3===Y&&(h.pc(u[52]),null!==R))throw R;const ua=new Uint8Array(u[53]);ua.set(new Uint8Array(u.buffer,4544,ua.length));throw Error(1===Y?(new TextDecoder).decode(ua):"parallel part trapped");}if(null!==R)throw R;return O}finally{d.jb=!1,k=null}},waiting:function(){const b=k;if(null!==b){var d=performance.now();for(const g of b.Bb)c(b,g,d)}},message:W().message,cd(b){b=Math.trunc(b??NaN);return Number.isFinite(b)?Math.min(Math.max(b,1),64):Math.min(globalThis.navigator?.hardwareConcurrency??
1,8)},state(){const b=null===p?0:Atomics.load(p.R,54);return{team:p?.ka.length??0,waits:1===b?"async":2===b?"timed":"none"}}}}function ta(t){t=[0,...t,11];return new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,t.length+2,1,t.length,...t])}function Da(t){let a=0,e=8;const c=()=>{const [d,g]=na(t,e);e=g;return d},m=()=>{const d=t[e++];123===d&&(a=Math.max(a,1));return 99!==d&&100!==d},p=()=>{var d=t[e++];if(253===d)d=c(),a=Math.max(a,256<=d&&275>=d?2:1),11>=d||92===d||93===d?(c()&64&&
c(),c()):12===d||13===d?e+=16:21<=d&&34>=d?e+=1:84<=d&&91>=d&&(c()&64&&c(),c(),e+=1);else if(252===d){d=c();if(d>=Rb.length)return!1;for(let g=0;g<Rb[d];g++)c()}else if(254===d)3===c()?e+=1:(c()&64&&c(),c());else if(40<=d&&62>=d)c()&64&&c(),c();else if(2<=d&&4>=d)123===t[e]&&(a=Math.max(a,1)),c();else if(14===d)for(d=c();0<=d&&e<t.length;d--)c();else if(28===d)for(d=c();0<d&&e<t.length;d--){if(!m())return!1}else if(17===d||19===d)c(),c();else if(67===d||68===d)e+=67===d?4:8;else if(32<=d&&38>=d||
Db.includes(d))c();else if(!(1>=d||5===d||11===d||15===d||26===d||27===d||209===d||69<=d&&196>=d))return!1;return!0};for(;e<t.length;){var v=t[e];const [d,g]=na(t,e+1);e=g;if(1===v)for(v=c();0<v&&e<t.length;v--){if(96!==t[e++])return-1;for(var k=0;2>k;k++)for(var b=c();0<b&&e<t.length;b--)if(!m())return-1}else if(10===v)for(v=c();0<v&&e<t.length;v--){k=Math.min(c()+e,t.length);for(b=c();0<b&&e<k;b--)if(c(),!m())return-1;for(;e<k;)if(!p())return-1}e=g+d}return a}function na(t,a){let e=0,c=0,m;do m=
t[a++],e|=(m&127)<<c,c+=7;while(m&128);return[e>>>0,a]}function va(t){const a=[];do{const e=t&127;t>>>=7;a.push(t?e|128:e)}while(t);return a}function Fa(t){const a=[];for(let e=8;e<t.length;){const [c,m]=na(t,e+1);a.push({id:t[e],at:e,body:m,end:m+c});e=m+c}return a}function Ba(t){const a=[];for(const e of Fa(t)){if(0!==e.id)continue;const [c,m]=na(t,e.body);Eb.some(p=>p.length===c&&p.every((v,k)=>t[m+k]===v))&&a.push(t.subarray(m+c,e.end))}return a}function xa(t){var a=Fa(t);const e=a.find(v=>8===
v.id);var c=a.filter(v=>v!==e);if(void 0===e||!c.some(v=>7===v.id))return t;const m=na(t,e.body)[0];a=[t.subarray(0,8)];for(var p of c){c=t.subarray(p.body,p.end);if(7===p.id){const [v,k]=na(t,p.body);c=Array.from("__riveLiftedStart",b=>b.charCodeAt(0));c=Uint8Array.from([...va(v+1),...t.subarray(k,p.end),...va(c.length),...c,0,...va(m)])}a.push(Uint8Array.from([p.id,...va(c.length)]),c)}t=new Uint8Array(a.reduce((v,k)=>v+k.length,0));p=0;for(const v of a)t.set(v,p),p+=v.length;return t}function ob(t){var a=
Fa(t),e=a.find(I=>5===I.id);const c=a.find(I=>2===I.id);if(void 0===e||void 0===c)return{N:t,memory:null};let [m,p]=na(t,e.body);var v=t[p++];if(1!==m||0===(v&2))return{N:t,memory:null};const [k,b]=na(t,p);var d=v&1?na(t,b)[0]:65536,g="function"===typeof SharedArrayBuffer&&!1!==globalThis.crossOriginIsolated,h=d;v=null;if(g)for(h=Math.min(d,32768);;)try{v=new WebAssembly.Memory({initial:k,maximum:h,shared:g});break}catch(I){if(!(I instanceof RangeError)||h<=k)throw I;h=Math.max(k,h>>>1)}else v=new WebAssembly.Memory({initial:k,
maximum:h});d=I=>[...va(I.length),...Array.from(I,O=>O.charCodeAt(0))];h=[...d(jb[0]),...d(jb[1]),2,g?3:1,...va(k),...va(h)];const [n,C]=na(t,c.body);g=[t.subarray(0,8)];for(const I of a)I!==e&&(a=t.subarray(I.body,I.end),I===c&&(a=Uint8Array.from([...va(n+1),...t.subarray(C,I.end),...h])),g.push(Uint8Array.from([I.id,...va(a.length)]),a));t=new Uint8Array(g.reduce((I,O)=>I+O.length,0));e=0;for(const I of g)t.set(I,e),e+=I.length;return{N:t,memory:v}}function wb(t){var a=Fa(t);const e=a.find(b=>11===
b.id);if(void 0===e)return t;let [c,m]=na(t,e.body);const p=[Uint8Array.from(va(c))];for(var v=0;v<c;v++){var k=void 0;[k,m]=na(t,m);2===k&&(m=na(t,m)[1]);if(1!==k)for(k=t[m++];11!==k;k=t[m++])m=na(t,m)[1];const [b,d]=na(t,m);p.push(Uint8Array.from([1,...va(b)]),t.subarray(d,d+b));m=d+b}v=[t.subarray(0,8)];for(const b of a)a=b===e?Sb(p):t.subarray(b.body,b.end),v.push(Uint8Array.from([b.id,...va(a.length)]),a);return Sb(v)}function Sb(t){const a=new Uint8Array(t.reduce((c,m)=>c+m.length,0));let e=
0;for(const c of t)a.set(c,e),e+=c.length;return a}function Jc(t,a,e,c){switch(c){case 0:return t();case 1:return t(a[e]);case 2:return t(a[e],a[e+1]);case 3:return t(a[e],a[e+1],a[e+2]);case 4:return t(a[e],a[e+1],a[e+2],a[e+3]);case 5:return t(a[e],a[e+1],a[e+2],a[e+3],a[e+4]);case 6:return t(a[e],a[e+1],a[e+2],a[e+3],a[e+4],a[e+5]);case 7:return t(a[e],a[e+1],a[e+2],a[e+3],a[e+4],a[e+5],a[e+6]);case 8:return t(a[e],a[e+1],a[e+2],a[e+3],a[e+4],a[e+5],a[e+6],a[e+7]);default:return t(...a.subarray(e,
e+c))}}const Cb="console.caller console.log console.debug console.info console.warn console.error".split(" "),Tb=[["rive_rt_v1","now",["job","worker"],null],["rive_lanes_v1","wait_within",[],"blocks on a signal, which only the main lane may; a worker awaits Signal.next or Port.receive instead"],["rive_shared_v1","region_lock",["job","worker"],"locks a shared region, which the audio thread may not wait on; share through atomics, rings and snapshots instead"],["rive_shared_v1","read_done",[],null],
["rive_shared_v1",null,["job","worker","processor"],null],["rive_lane_v1",null,["job","worker","processor"],null],["rive_job_v1",null,["job"],null],["rive_worker_v1",null,["worker"],null],["env","console.caller",["job","worker","processor"],null],["env","console.log",["job","worker","processor"],null],["env","console.debug",["job","worker","processor"],null],["env","console.info",["job","worker","processor"],null],["env","console.warn",["job","worker","processor"],null],["env","console.error",["job",
"worker","processor"],null],["env","console.time",["job","worker"],null],["env","console.timeLog",["job","worker"],null],["env","console.timeEnd",["job","worker"],null]],Fb=[["rive.jobs","job"],["rive.workers","worker"],["rive.audio","processor"]],Qb={job:"__rive_job_",worker:"__rive_worker_",processor:"__rive_processor_"},nc={starting:0,running:1,done:2,failed:3,stopped:4},Ob=new Map,ab=void 0!==globalThis.performance?()=>globalThis.performance.now():Date.now,Ic=()=>{},Ub=[253,12,...Array(16).fill(0)],
oc=ta([...Ub]),pc=ta([...Ub,...Ub,253,128,2]),Rb=[0,0,0,0,0,0,0,0,2,1,2,1,2,1,2,1,1,1],Db=[12,13,16,18,63,64,65,66,208,210],Eb=Fb.map(([t])=>Array.from(t,a=>a.charCodeAt(0))),jb=["rive_parallel_v1","memory"];(function(t){function a(B,J=null){return{sc:l(pa.Pc,B,J),Z:pa.Z,ta:pa.ta,Pa:pa.Pa,sa:pa.sa,gb:pa.gb,fa:pa.fa,Ga:Ma}}function e(B){Vb??={Rb:Kc(oc),Mb:Kc(pc)};B=[B,...Ba(B)];if(Vb.Rb&&Vb.Mb||B.every(J=>Kc(J)))return null;B=Math.max(...B.map(Da));return!Vb.Rb&&0<B?"this browser lacks WebAssembly SIMD, so this file's scripts are off; bake with wasmSimd: off to support it":
Vb.Mb||2!==B?null:"this browser lacks WebAssembly relaxed SIMD, so this file's scripts are off; bake with wasmSimd: on to support it"}function c(B){const {N:J,memory:P}=ob(B.N);B.Na=P;return J}function m(B,J){null!==J&&null!==B.instance&&(B.ga=pb.Cm(B,J,B.Hb()))}function p(B,J){const P=f(a(B.I),()=>{if(null===B.memory)throw Error("script passed memory to the host while its module was still starting");return B.memory});if(null!==B.Na){let S;const X=P[S=jb[0]]??(P[S]={});X[jb[1]]=B.Na;const ca=X.size,
ea=Lc(B);X.size=()=>ea&&1<ca()?pb.cd(Ea.parallelParts):1;const fa=P.rive_rt_v1,ia=fa.budget_exceeded;fa.budget_exceeded=za=>{B.sb=!0;return ia(za)};const wa={ca:(za,Pa)=>fa.error(za,Pa),pc:za=>B.sb?void 0:ia(za)};X.run=za=>{B.sb=!1;return pb.Bm(B,B.ga,za>>>0,wa)};X.waiting=pb.waiting;B.Hb=X.size}for(const S of WebAssembly.Module.imports(J))if("function"===S.kind){let X,ca,ea,fa;(ea=(X=P)[ca=S.module]??(X[ca]={}))[fa=S.name]??(ea[fa]=q(S.module,S.name))}return P}function v(B,J){const P=pa.ta();for(const {name:S}of WebAssembly.Module.exports(J)){if(!S.startsWith("__rive"))continue;
J=3*S.length+1;const X=pa.Pa(J);pa.ac(S,X,J);pa.exports._rive_web_vm_module_export(B.I.g,X)}pa.sa(P);B=pa.exports._rive_web_vm_start_refusal(B.I.g);if(0!==B)throw Error(pa.wa(B));}function k(B,J){B.memory=J.exports.memory;B.N=null;B.rc=Object.keys(J.exports).filter(ia=>ia.startsWith("__riveCall")).map(ia=>J.exports[ia]).filter(ia=>{if(!(ia instanceof WebAssembly.Global))return!1;try{return ia.value=ia.value,!0}catch{return!1}});B.qc=[];const P=pa.exports._rive_web_vm_start_fuel(B.I.g),S=J.exports.__riveFuelArm,
X=J.exports.__riveFuelEnd,ca=0<P&&void 0!==S&&void 0!==X,ea=pa.exports._rive_web_vm_booting;ea(B.I.g);const fa=pa.ta();B.instance=J;try{ca&&S(P),J.exports.__riveLiftedStart?.(),ca&&X()}catch(ia){throw B.instance=null,pa.sa(fa),B.I.j=null,ia;}finally{ea(0)}}async function b(B){try{const S=xa(c(B)),X=await WebAssembly.compile(S),ca=Lc(B)&&null!==Wb?wb(S):null;if(0!==B.I.g){v(B,X);var J=C(X);xd(X);var P=await WebAssembly.instantiate(X,p(B,X));await J;0!==B.I.g&&(k(B,P),m(B,ca),null!==B.ga&&await pb.ready(B.ga))}}catch(S){B.error=
Q(S)}}function d(B,J){if(B.length!==J.length)return!1;for(let P=0;P<B.length;P++)if(B[P]!==J[P])return!1;return!0}function g(B,J,P){B={N:B,module:J,error:P,oa:new Set,bb:null};Gb.push(B);8<Gb.length&&Gb.shift();return B}function h(B,J){if(!yd(B)){g(B,J,null);for(const P of zd())P.postMessage({riveLane:{bytes:B,module:J}})}}function n(B,J){for(const X of WebAssembly.Module.imports(B)){a:{B=J;var P=X.module,S=X.name;for(const [ca,ea,fa,ia]of Tb)if(P===ca&&(null===ea||S===ea)){B=fa.includes(B)?null:
ia??"";break a}B=""}if(null!==B)throw Error("lane module imports "+X.module+"."+X.name+", which it cannot reach");}}function C(B,J=!1){const P=[];for(const [S,X]of Fb)for(const ca of WebAssembly.Module.customSections(B,S)){const ea=xa(new Uint8Array(ca));if(yd(ea))continue;const fa=ia=>{n(ia,X);h(ea,ia)};if(J)try{fa(new WebAssembly.Module(ea))}catch(ia){}else P.push(WebAssembly.compile(ea).then(fa).catch(()=>{}))}return Promise.all(P)}function I(B,J,P){let S=Gb.find(X=>X.oa.has(B));if(void 0===S){const X=
J();S=Gb.find(ca=>d(ca.N,X));if(void 0===S){S=g(X,null,null);try{const ca=new WebAssembly.Module(X);n(ca,P);S.module=ca}catch(ca){S.error=Q(ca)}}S.oa.add(B);8<S.oa.size&&S.oa.delete(S.oa.values().next().value)}return S}function O(B=!1,J=0){return(P,S)=>B?G(()=>pa.Z().buffer,pa.exports._rive_shared_table(),J,P,null,S):f(a({g:1,j:null,h:!1,Ga:Ma},"rive_shared_v1"),P,"rive_shared_v1").rive_shared_v1}function z(B){B=pa.Vc(B);if(null!==B)throw B;}function w(B){const J=B.bb;B.bb=null;if(null!==J)return J.Ra.clear(),
J;const P={qa:0,tb:null,Ob:0,Ra:new Map,reset:!1};return Object.assign(P,V({module:B.module,hb:"rive_job_v1",Fb:()=>({cancelled:()=>P.tb(),reuse_pages:()=>P.Ob}),kb:O(),log:S=>pa.eb(P.qa,S),Ra:P.Ra,now:Mc,$a:()=>z(P.qa)}))}function r(){var B=Ea.audioWorkletUrl;if("string"===typeof B)return B;B=t.riveAudioWorkletSource;if(qc()||"string"!==typeof B)return null;Ad??=URL.createObjectURL(new Blob([B],{type:"text/javascript"}));return Ad}function x(){return qc()||!0===globalThis.crossOriginIsolated?"undefined"!==
typeof SharedArrayBuffer&&(pa?.memory()??qa.memory)?.buffer instanceof SharedArrayBuffer?void 0!==t.riveScenePage?sa():u():"real time audio needs librive built with threads":"real time audio needs cross origin isolation"}function u(){if(null===r())return"real time audio needs riveScripting.audioWorkletUrl";if("undefined"===typeof AudioContext)return"real time audio needs Web Audio";const B=Ea.audioContext;return"closed"===B?.state?"real time audio cannot start on a closed AudioContext":Nc.get(B)?.ia?
"real time audio stalled the host's AudioContext; hand riveScripting a new one":null}function D(){let B=[],J=null;return{aa(P){null!==J?J(P):B.push(P)},open(P){J=P;for(const S of B)J(S);B=[]},na(P){for(const S of B)Xb({id:S.id,kind:"failed",text:P});B=[]}}}function K(B){for(const J of[...qa.$.keys()])Xb({id:J,kind:"failed",text:B})}function R(B,J,P,S,X,ca=X){let ea=!1,fa=-1,ia=0;const wa=setInterval(()=>{if("closed"===B.state)clearInterval(wa),ca("script audio context closed");else{var za=Atomics.load(J,
0),Pa=(0<qa.$.size||null!==qa.U||0<ia)&&"running"===B.state;ia=za===fa&&Pa?ia+1:0;fa=za;za=ea?0!==Atomics.load(J,1)?30:S:P;ia>=za&&(clearInterval(wa),X(ea?"processor stalled the audio thread":"script audio worklet never answered"))}},50);return{ready(){ea=!0;ia=0},stop:()=>clearInterval(wa)}}function Y(B,J){return{context:B,aa:J.aa,ra:new Set,gd:J,M:null,ia:null}}function ua(B,J,P=!0){B.gd.na(J);qa.output===B&&(qa.output=null);P&&void 0===Ea.audioContext&&B.context.close?.()}function Ka(B){let J=
Nc.get(B);void 0===J&&(J={R:new Int32Array(new SharedArrayBuffer(24)),ia:!1},Nc.set(B,J),B.addEventListener("statechange",()=>{"closed"!==B.state||J.ia||Oc(J.R)}));return J}function hb(){const B=globalThis.navigator?.audioSession;"auto"===B?.type&&(B.type="playback")}function Bb(B,J=()=>B.resume()){if(!Pc.has(B)){Pc.add(B);var P=["pointerdown","pointerup","keydown","touchend"],S=()=>J(),X=setTimeout(()=>console.warn("script audio waits for a click, tap or key press on the page"),1E3),ca=()=>{if("running"===
B.state||"closed"===B.state){Pc.delete(B);clearTimeout(X);B.removeEventListener("statechange",ca);for(const ea of P)globalThis.removeEventListener(ea,S,{capture:!0})}};for(const ea of P)globalThis.addEventListener(ea,S,{capture:!0});B.addEventListener("statechange",ca);ca()}}function mb(){hb();const B=new AudioContext;Bb(B);return B}function lc(B,J){let P=!0,S=!1;const X=()=>{P&&"running"===B.state&&(S=!0,B.suspend())};B.addEventListener("statechange",X);X();return()=>{P=!1;B.removeEventListener("statechange",
X);hb();const ca=globalThis.navigator?.userActivation;var ea=globalThis.document?.permissionsPolicy??globalThis.document?.featurePolicy;ea=(globalThis.top??globalThis)!==globalThis&&!1!==ea?.allowsFeature?.("autoplay");(S||ea||!1!==ca?.hasBeenActive)&&B.resume();"running"!==B.state&&Bb(B);J()}}function vb(B){B.port.onmessage=null;B.port.postMessage({kind:"end"});B.disconnect()}function M(B=!1){const J=Ea.audioContext??(B?new AudioContext:mb()),P=D(),S=Y(J,P),X=Ka(J);let ca=null,ea=null;const fa=wa=>
{qa.output===S&&(ea?.stop(),K(wa),ua(S,wa,!1))};S.ia=wa=>{ea?.stop();null!==ca&&vb(ca);K(wa);ua(S,wa,!1)};const ia=()=>{ea=R(J,X.R,Infinity,20,wa=>nb(J,wa),fa);null!==ca&&ea.ready()};J.addEventListener("statechange",()=>{"closed"===J.state&&fa("script audio context closed")});J.audioWorklet.addModule(r()).then(()=>{ca=new AudioWorkletNode(J,"rive-processors",Qc(Rc(X.R),Sc));ca.port.onmessage=wa=>Xb(wa.data);ca.connect(J.destination);ea?.ready();P.open(wa=>ca.port.postMessage(wa))}).catch(wa=>{ea?.stop();
ua(S,Yb(wa))});B?S.M=lc(J,ia):ia();return S}function ba(){const B=Tc;Tc=Math.min(1E4,2*B);return B}function aa(B){B.port.postMessage({kind:"end"});B.port.close();Xa===B&&(Xa=null)}function ha(){null!==Xa&&(0===Atomics.load(Xa.state,0)||0!==Atomics.load(Xa.state,3))&&Date.now()-Xa.rb>Xa.qb&&aa(Xa);if(null===Xa){const B=new Int32Array(new SharedArrayBuffer(256)),J=new Int32Array(new SharedArrayBuffer(24)),P=new MessageChannel;Xa={state:B,Oc:J,port:P.port1,rb:0,qb:1E4};t.riveScenePage.post({riveAudio:{...Rc(J),
state:B.buffer,port:P.port2}},[P.port2]);Atomics.wait(B,0,0,2E3);Xa.rb=Date.now();0!==Atomics.load(B,3)&&(Xa.qb=ba())}return Xa}function sa(){if(Date.now()<Uc.Xb)return Uc.text;const {state:B}=ha();if(0===Atomics.load(B,0))return"real time audio got no answer from its page";const J=Atomics.load(B,3);return 0===J?null:(new TextDecoder).decode((new Uint8Array(B.buffer,16,J)).slice())}function ma(){const B=ha(),J=B.state,P=B.Oc,S=B.port,X={get state(){return Bd[Atomics.load(J,2)]},get sampleRate(){return Atomics.load(J,
1)}},ca=D(),ea=Y(X,ca);let fa=null,ia=!1,wa=4;const za=()=>{"closed"===X.state?Oc(P):0<wa--&&setTimeout(za,1500)},Pa=(Ca,Va=0)=>{fa.stop();aa(B);za();ia||(Uc={text:Ca,Xb:Date.now()+ba()});K(Ca);ua(ea,Ca,!1);Oa(Va)};fa=R(X,P,Infinity,20,Ca=>Pa(Ca,3E3),Pa);S.onmessage=Ca=>{const Va=Ca.data.kind;"ready"===Va?(ia=!0,Tc=1E3,fa.ready(),ca.open(Ga=>S.postMessage(Ga))):"unavailable"===Va?Pa(Ca.data.text):Xb(Ca.data)};null!==qa.U&&Ra(ea);return ea}function Ra(B){const J=qa.U;if(null===J)B.aa({kind:"ring",
at:0});else{var P=J.rate/B.context.sampleRate,S=new Int32Array(qa.memory.buffer,qa.U.at,3);Atomics.store(S,0,Atomics.load(S,1));Atomics.store(S,2,Math.ceil(1024*Math.max(1,P)));Atomics.notify(S,0);B.aa({...J,step:P})}}function Oa(B){clearTimeout(Cd);if(null===qa.output&&null!==qa.U){var J=new Int32Array(qa.memory.buffer,qa.U.at,3);Atomics.store(J,2,0);Atomics.notify(J,0);Cd=setTimeout(ib,B)}}function ib(){null===qa.output&&null!==qa.U&&(null===x()?rc():Oa(1050))}function nb(B,J){Ka(B).ia=!0;for(const P of Vc.get(B)??
[])P(J);qa.output?.context===B&&qa.output.ia?.(J)}function mc(B,J,P,S){const X=0===Atomics.load(P,0)&&0===Atomics.load(P,1);0!==Atomics.load(P,4)||X?J&&B.close():"running"===B.state&&(J?Dd.add(S):nb(B,"processor stalled the audio thread"))}function Pb(){const B=Ea.audioWorkletUrl;let J=Ea.audioContext;void 0===J&&(globalThis.nrdp.audio.output.open(),J=new AudioContext);J.forceStart?.();const P=D(),S=Y(J,P),X=new Int32Array(new SharedArrayBuffer(24));let ca=null,ea=!1,fa=!1;const ia=Ca=>{if(!fa){fa=
!0;wa.stop();ca?.terminate();if(ea){for(const Va=ab()+200;ab()<Va;);Oc(X);K(Ca)}ua(S,Ca)}},wa=R(J,X,40,2,ia),za=Ca=>(...Va)=>{try{Ca(...Va)}catch(Ga){ia(Yb(Ga))}},Pa=za(()=>{(new AudioWorkletNode(J,"rive-processors",Qc(Rc(X),Sc))).connect(J.destination);ea=!0;wa.ready();P.open(Ca=>ca.send(Ca))});fetch(B).then(Ca=>{if(!Ca.ok)throw Error(B+" answered HTTP "+Ca.status);return Ca.text()}).then(Ca=>{if(!fa){var Va=J.audioWorklet;Va.active=!0;Va.init(za(()=>{fa||(ca=globalThis.nrdp.thread.start({url:B,
source:Ca,audio:J}),ca.addEventListener("raw-message",Ga=>"ready"===Ga.kind?Pa():Xb(Ga)))}))}}).catch(Ca=>ia(Yb(Ca)));return S}function rc(){qa.output?.M&&void 0!==Ea.audioContext&&(qa.output.context.close(),qa.output=null);let B;(B=qa).output??(B.output=void 0!==t.riveScenePage?ma():qc()?Pb():M());return qa.output}function xd(B){try{null===qa.output&&!1!==Ea.audioEarly&&void 0===Ea.audioContext&&!qc()&&Fb.some(([J,P])=>"processor"===P&&0<WebAssembly.Module.customSections(B,J).length)&&!0===globalThis.matchMedia?.("(hover: hover) and (pointer: fine)").matches&&
0===globalThis.navigator?.maxTouchPoints&&"disallowed"!==globalThis.navigator?.getAutoplayPolicy?.("audiocontext")&&null===x()&&(qa.output=M(!0))}catch{}}function Ed(B){const J=new Set([...qa.$.values()].map(P=>P.Cb));for(const P of B.ra){if(8>=B.ra.size)break;J.has(P)||(B.ra.delete(P),B.aa({kind:"forget",moduleId:P}))}}function Fd(B,J,P){const S=J.vc;B.ra.add(J.Cb);B.aa({...J.start,bytes:P?S.N:null})}function Xb(B){const J=qa.$.get(B.id);void 0!==J&&("resend"===B.kind?null!==qa.output&&Fd(qa.output,
J,!0):pa.fd(J.$c,Oe[B.kind],B.text??""))}let pa=null,Mc=ab;const Wa=new Map,Ma={i:!1,l:0,Ea:0,Ca:0,Da:0,Fa:0},Kc=t.riveScriptingValidate??(B=>WebAssembly.validate(B)),Pe=!0===t.riveScriptingLaneTwin;let Vb=null;const Lc=B=>"function"===typeof SharedArrayBuffer&&B.Na?.buffer instanceof SharedArrayBuffer,Gb=[];let zd=()=>[],Wb=null;const pb=ja({tc:()=>null!==Wb,start(){const B=pa.exports._rive_web_parallel_team_thread();return 0===B?null:Wb(B)??null}}),yd=B=>Gb.some(J=>d(J.N,B)),Gd=B=>{pb.message(B)||
(B=B?.riveLane,void 0!==B&&h(B.bytes,B.module))},Hd=globalThis.process?.Mm?.("worker_threads");!1===Hd?.Nm?Hd.Rm.i("message",Gd):void 0!==globalThis.WorkerGlobalScope&&globalThis.addEventListener("message",B=>Gd(B.data));const sc=new Map;let Qe=1;const Wc=new Map;let Re=1;const qa={output:null,$:new Map,next:1,U:null,memory:null},qc=()=>void 0!==globalThis.nrdp?.audio?.output;let Ad=null;const Sc=Math.random().toString(36).slice(2),Rc=B=>({memory:pa?.memory()??qa.memory,table:pa?.exports._rive_shared_table()??
0,counter:B.buffer}),Qc=(B,J)=>({numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2],processorOptions:{memory:B.memory,table:B.table,counter:B.counter,heap:J}}),Oc=B=>L(()=>(pa?.memory()??qa.memory).buffer,pa?.exports._rive_shared_table()??0,B),Yb=B=>"script audio has no worklet: "+Q(B),Nc=new WeakMap,Pc=new WeakSet,Bd=["suspended","running","closed"];let Xa=null,Tc=1E3,Uc={text:"",Xb:0},Cd=0;const Vc=new WeakMap,Dd=new Set,Oe={running:nc.running,failed:nc.failed,log:4294967295},Ea={mc(B){if(null===
pa){pa=B;var J=performance.timeOrigin-pa.ad||0;Mc=()=>performance.now()+J}},Km(B,J){zd=B;Wb=J},register(B,J){J=J.slice();Wa.set(B,{I:{g:B,j:null,h:!1,Ga:Ma},N:J,instance:null,memory:null,Na:null,Hb:null,ga:null,ba:null,error:e(J),names:new Map})},release(B){const J=Wa.get(B);J&&(J.I.g=0,Wa.delete(B),null!==J.ga&&pb.release(J.ga))},Qm(){return pb.state()},ed(){const B=[];for(const J of Wa.values())if(null===J.instance&&null===J.error){let P;(P=J).ba??(P.ba=b(J));B.push(J.ba)}return Promise.all(B)},
start(B){B=Wa.get(B);if(!B)return"script module was never registered";if(null===B.instance&&null===B.error){if(null!==B.ba)return"script module is still being prepared";try{const J=xa(c(B)),P=new WebAssembly.Module(J);v(B,P);C(P,!0);xd(P);k(B,new WebAssembly.Instance(P,p(B,P)));m(B,Lc(B)&&null!==Wb?wb(J):null)}catch(J){B.error=Q(J)}}return B.error},ba(B){B=Wa.get(B);return null===B?.instance&&null===B.error&&null!==B.ba?1:0},Nc(B,J){return"function"===typeof Wa.get(B)?.instance?.exports[pa.wa(J)]?
1:0},call(B,J,P,S,X,ca,ea){B=Wa.get(B);if(!B||null===B.instance)return 1;let fa=B.names.get(J);void 0===fa&&(fa=B.instance.exports[pa.wa(J)]??null,B.names.set(J,fa));if("function"!==typeof fa)return 1;J=B.rc;const ia=B.qc,wa=ia.length;for(let za=0;za<J.length;za++)ia.push(J[za].value);try{const za=Jc(fa,pa.yb(),S>>3,P);pa.yb()[X>>3]="number"===typeof za?za:0;return 0}catch(za){return B.I.j=null,pa.ac(Q(za),ca,ea),B.I.h?3:2}finally{for(P=0;P<J.length;P++)J[P].value=ia[wa+P];ia.length=wa}},hd(B,J){if(B=
Wa.get(B))B.I.j=pa.wa(J)},read(B,J,P,S){B=Wa.get(B)?.memory;if(!B||J+S>B.buffer.byteLength)return 0;pa.Z().set(new Uint8Array(B.buffer,J,S),P);Ma.i&&(Ma.Da+=S);return 1},write(B,J,P,S){B=Wa.get(B)?.memory;if(!B||J+S>B.buffer.byteLength)return 0;(new Uint8Array(B.buffer,J,S)).set(pa.Z().subarray(P,P+S));Ma.i&&(Ma.Fa+=S);return 1},Im(B,J){B=Wa.get(B)?.memory;if(!B||J>=B.buffer.byteLength)return-1;B=(new Uint8Array(B.buffer)).indexOf(0,J);return 0>B?-1:B-J},bd(B){return(B=Wa.get(B)?.memory)?B.buffer.byteLength/
65536:0},Gc(){const B=[];for(const J of Wa.keys()){const P=pa.exports._rive_web_vm_frame_boundary(J);0!==P&&B.push(pa.wa(P))}return B},xc(B){Ma.i=!!B;Ma.l=0;Ma.Ea=0;Ma.Ca=0;Ma.Da=0;Ma.Fa=0},Qc(){return{hostCalls:Ma.l,bytesStaged:Ma.Ea,bytesCopiedOut:Ma.Ca,bytesRead:Ma.Da,bytesWritten:Ma.Fa}},runJob:function(B,J,P,S,X,ca,ea){J=I(J,P,"job");if(null!==J.error)return{ok:!1,error:J.error};P=w(J);if(void 0!==P.error)return{ok:!1,error:P.error};P.qa=B;P.tb=ca;P.Ob=ea;B=U(P,{prefix:Qb.job,Ya:S,input:X},P.reset);
if(void 0!==B.error)return{ok:!1,error:B.error};try{const fa=P.memory.buffer,ia=new Uint32Array(fa,B.result>>>0,2),wa=0===ia[1]?new Uint8Array(0):new Uint8Array(fa,ia[0],ia[1]);void 0!==P.exports.__riveLaneReset&&fa.byteLength<=65536*ea&&!ca()&&(P.reset=!0,J.bb=P);return{ok:!0,output:wa}}catch(fa){return{ok:!1,error:P.Za(fa)}}},workerStart:function(B,J,P,S,X,ca){J=I(J,P,"worker");if(null!==J.error)return{ok:!1,error:J.error};S=la({module:J.module,hb:"rive_worker_v1",Fb:ea=>({finished:(fa,ia,wa)=>
ca.finished(fa,new Uint8Array(ea().buffer,ia>>>0,wa>>>0)),wait:ca.wait,stopping:ca.Hm}),Zc:ea=>pa.Uc(B,ea),kb:O(),log:ea=>pa.eb(B,ea),now:Mc,$a:()=>z(B),prefix:Qb.worker,Ya:S,input:X,fa:!0});if(void 0!==S.error)return{ok:!1,error:S.error};X=Qe++;sc.set(X,{wake:S.exports.__rive_worker_wake,uc:S.exports.__riveFrameMinor});return{ok:!0,id:X}},workerWake:function(B,J,P){try{return sc.get(B).wake(J,P),null}catch(S){return Q(S)}},workerCollect:function(B){try{return sc.get(B)?.uc?.(),null}catch(J){return Q(J)}},
workerEnd:function(B){sc.delete(B)},processorStart:function(B,J,P,S,X,ca,ea){J=I(J,P,"processor");if(null!==J.error)return{ok:!1,error:J.error};S=oa(J.module,S,X,ca,O(Pe,ea),fa=>pa.eb(B,fa));if(void 0!==S.error)return{ok:!1,error:S.error};X=Re++;Wc.set(X,S.qa);return{ok:!0,id:X}},processorRender:function(B,J,P,S){return Wc.get(B).kd(J,P,S)},processorEnd:function(B){Wc.delete(B)}};Ea.audioRefusal=x;Ea.audioSampleRate=()=>{const B=rc();!0===globalThis.navigator?.userActivation?.isActive?(B.M?.(),B.M=
null):B.M&&Bb(B.context,()=>{if(B.M){B.M?.();B.M=null;var J=void 0}else J=B.context.resume();return J});return B.context.sampleRate};Ea.audioStart=function(B,J,P,S,X,ca,ea,fa){const ia=I(J,P,"processor");if(null!==ia.error)return{ok:!1,error:ia.error};P=rc();P.M?.();P.M=null;const wa=qa.next++;B={$c:B,Cb:J,vc:ia,start:{kind:"start",id:wa,moduleId:J,entry:S,input:X,format:{sampleRate:ca.sampleRate,maxFrames:ca.Wc,channels:ca.channels},hardBlocks:ea,sharedOwner:fa}};qa.$.set(wa,B);Fd(P,B,!P.ra.has(J));
Ed(P);return{ok:!0,id:wa}};Ea.audioStop=function(B){qa.$.delete(B);null!==qa.output&&(qa.output.aa({kind:"stop",id:B}),Ed(qa.output))};Ea.audioForChild=function(B,J){const P=new Int32Array(B.state),S=new Int32Array(B.counter),X=B.port,ca=Ga=>{null!==Ga&&(Ga=(new TextEncoder).encode(Ga).subarray(0,240),(new Uint8Array(P.buffer,16)).set(Ga),Atomics.store(P,3,Ga.length));Atomics.store(P,0,1);Atomics.notify(P,0)},ea=Ea.audioContext;let fa=null;try{const Ga=Dd.has(J)?"real time audio is off for a file that stalled its audio thread":
u();if(null!==Ga)return ca(Ga),()=>{};fa=ea??mb()}catch(Ga){return ca(Yb(Ga)),()=>{}}const ia=()=>Atomics.store(P,2,Bd.indexOf(fa.state));Atomics.store(P,1,fa.sampleRate);ia();fa.addEventListener("statechange",ia);ca(null);const wa=Ga=>X.postMessage({kind:"unavailable",text:Ga});let za=Vc.get(fa);void 0===za&&(za=new Set,Vc.set(fa,za));za.add(wa);let Pa=null,Ca=!1;const Va=()=>{Ca||(Ca=!0,Atomics.store(S,5,1),za.delete(wa),ia(),void 0!==ea&&fa.removeEventListener("statechange",ia),X.close(),null!==
Pa&&(vb(Pa),Pa=null),setTimeout(mc,1500,fa,void 0===ea,S,J))};X.onmessage=Ga=>{"end"===Ga.data.kind?Va():Pa?.port.postMessage(Ga.data)};fa.audioWorklet.addModule(r()).then(()=>{Ca||(Pa=new AudioWorkletNode(fa,"rive-processors",Qc(B,`${Sc}:${J}`)),Pa.port.onmessage=Ga=>X.postMessage(Ga.data),Pa.connect(fa.destination),X.postMessage({kind:"ready"}))}).catch(Ga=>{Ca||wa(Yb(Ga))});return Va};Ea.audioEngineRate=B=>{if(void 0===t.riveScenePage)return 0;qa.memory=B;return null===x()?rc().context.sampleRate:
-1};Ea.audioEngineRing=(B,J,P)=>{qa.U=0===B?null:{kind:"ring",at:B>>>0,frames:J,rate:P};null!==qa.output&&Ra(qa.output);Oa(0)};Ea.audioState=()=>({context:qa.output?.context.state??"none",processors:qa.$.size});Ea.prepare=Ea.ed;Ea.frameBoundary=Ea.Gc;Ea.countHostCalls=Ea.xc;Ea.hostCallCounts=Ea.Qc;return t.riveScripting=Ea})(H)})();
(function(){function f(h){const n=Qa(h),C=Sa(n+1);C&&Ta(h,C,n+1);return[C,n]}function l(h){for(let n=0;n<h.length;n++)Ua(h[n])}function q(h,n,C){n=f(n);C=f(C);const I=n[0]&&C[0];H._riveScriptFetchFail(h,I?n[0]:0,I?n[1]:0,I?C[0]:0,I?C[1]:0);l([n[0],C[0]])}function y(h){if(h&&h.resume){const n=h.resume;h.resume=null;n()}}function A(h){const n=d.get(h);if(!n)return!1;clearTimeout(n.lb);d.delete(h);y(n);return!0}function E(h,n,C){A(h)&&q(h,n,C)}function F(h,n){E(h,"tooLarge","the response does not fit in memory");
Ja(h,n);return!1}function G(h,n,C,I,O,z){if(d.get(h)!==n||n.Nb)return!1;n.Nb=!0;I=[String(I),String(O)];for(O=0;O<z.length;O++)I.push(String(z[O][0]),String(z[O][1]));z=f(I.join("\x00"));if(!z[0])return F(h,n);C=H._riveScriptFetchRespond(h,C|0,z[0],z[1]);Ua(z[0]);!C&&A(h)&&Ja(h,n);2===C&&clearTimeout(n.lb);return d.get(h)===n}async function L(h,n,C){for(let O=0;O<C.byteLength;O+=1048576){if(d.get(h)!==n)return!1;var I=C.subarray(O,O+1048576);const z=Sa(I.byteLength);if(!z)return F(h,n);(new Uint8Array(Ya.buffer)).set(I,
z);I=H._riveScriptFetchReceive(h,z,I.byteLength);Ua(z);I||d.get(h)!==n||await new Promise(function(w){n.resume=w})}return d.get(h)===n}function Q(h){A(h)&&H._riveScriptFetchFinish(h)}function T(h){return"."===h.charAt(h.length-1)?h.slice(0,-1):h}function V(h){let n;try{n=T((new URL(h)).hostname)}catch(C){return"the URL is not valid"}return n!==T(location.hostname)||Eb&&Eb.some(function(C){return T(C)===n})?null:"scripts cannot fetch this page's own host unless allowedHosts names it"}function U(h){const n=
h.method;let C='{"method":'+JSON.stringify(n),I=null,O=null;const z=h.headers;for(let w=0;w<z.length;w++){const r=z[w][0].toLowerCase(),x=z[w][1];null===I&&"authorization"===r&&0===x.lastIndexOf("Bearer ",0)?I=x.slice(7):null===O&&"idempotency-key"===r&&(O=x)}null!==I&&(C+=',"token":'+JSON.stringify(I));null!==O&&(C+=',"idempotencyKey":'+JSON.stringify(O));if((h="PUT"===n||"POST"===n?h.body:null)&&h.byteLength){let w;try{w=(new TextDecoder("utf-8",{fatal:!0})).decode(h),JSON.parse(w)}catch(r){throw{code:"policy",
message:"a rive-cloud: body is JSON"};}C+=',"body":'+w}return{method:"POST",headers:[["content-type","text/plain;charset=UTF-8"]],body:C+"}"}}async function la(h,n,C){try{const I=C.cloud?U(C):C,O=await fetch(C.url,{method:I.method,headers:I.headers,body:I.body,mode:"cors",credentials:"omit",cache:"no-store",redirect:"manual",referrerPolicy:"no-referrer",signal:n.controller.signal});if("opaqueredirect"===O.type)throw{code:"policy",message:"the server answered with a redirect, which scripts on the web cannot follow; fetch the URL it redirects to instead"};
const z=[];O.headers.forEach(function(w,r){z.push([r,w])});if(G(h,n,O.status,O.statusText,C.cloud?"":O.url||"",z)){if(O.body){const w=O.body.getReader();for(;;){const r=await w.read();if(r.done)break;if(!await L(h,n,r.value)){w.cancel().catch(function(){});return}}}else{const w=new Uint8Array(await O.arrayBuffer());if(!await L(h,n,w))return}Q(h)}}catch(I){I&&"string"===typeof I.code?E(h,I.code,I.message):E(h,"network","the request failed (DNS, TLS, connection, CSP or a missing CORS header on the server)")}}
function oa(h,n){v&&d.get(h)===n&&(n.Qb=!0,v.postMessage({type:"read",id:h}))}function ya(h){for(let n=0;n<b.length;n++)if(b[n][0].id===h){b.splice(n,1);return}v&&v.postMessage({type:"abort",id:h})}function Ja(h,n){n.controller?n.controller.abort():ya(h)}function da(h){const n=new Set(b.map(function(C){return C[0].id}));d.forEach(function(C,I){C.controller||n.has(I)||E(I,"network",h)})}function W(h){clearTimeout(k);m&&m.remove();p&&p.close();v=p=m=null;b=[];d.forEach(function(n,C){n.controller||E(C,
"network",h)})}function ja(h){if((h=h.data)&&"object"===typeof h){var n=h.type;if("ready"===n)for(clearTimeout(k),v=p,h=b,b=[],n=0;n<h.length;n++){var C=h[n][0],I=d.get(C.id);I&&(C.timeoutMs=Math.max(1,Math.ceil(I.zc-performance.now())),v.postMessage(C,h[n][1]))}else if("response"===n){I=h.id;const O=d.get(I);!O||O.controller||O.Nb||(Da(h)?(n=h.body,O.Tb=void 0===n,n&&n.byteLength>O.Ab?E(I,"tooLarge","the response body is larger than "+O.Ab+" bytes"):(C=V(h.url))?(E(I,"policy",C),ya(I)):G(I,O,h.status,
"string"===typeof h.statusText?h.statusText:"",h.url,h.headers)&&(O.Tb?oa(I,O):ta(I,O,n,Q))):(E(I,"network","the script fetch proxy sent a malformed response"),ya(I)))}else if("body"===n||"end"===n){const O=h.id,z=d.get(O);z&&z.Tb&&z.Qb&&(z.Qb=!1,"end"===n?Q(O):"[object ArrayBuffer]"!==Object.prototype.toString.call(h.body)?(E(O,"network","the script fetch proxy sent a malformed response"),ya(O)):ta(O,z,h.body,function(){oa(O,z)}))}else"error"===n&&(n=d.get(h.id),0===h.id?W(String(h.message)):n&&
!n.controller&&E(h.id,String(h.code),String(h.message)))}}function ta(h,n,C,I){L(h,n,new Uint8Array(C||0)).then(function(O){O&&I(h)},function(){E(h,"network","the response's body could not be read")})}function Da(h){var n=h.status,C=h.url,I=h.statusText;const O=h.headers;h=h.body;if(!Number.isInteger(n)||100>n||999<n||"string"!==typeof C||!C||-1!==C.indexOf("\x00")||"string"===typeof I&&-1!==I.indexOf("\x00")||!Array.isArray(O)||null!=h&&"[object ArrayBuffer]"!==Object.prototype.toString.call(h))return!1;
n=0;for(C=0;C<O.length;C++){I=O[C];if(!Array.isArray(I)||"string"!==typeof I[0]||"string"!==typeof I[1]||-1!==I[0].indexOf("\x00")||-1!==I[1].indexOf("\x00"))return!1;n+=Qa(I[0])+Qa(I[1])+2;if(262144<n)return!1}return!0}function na(h){clearTimeout(k);k=setTimeout(function(){W("the script fetch proxy at "+h+" did not answer")},1E4)}function va(){const h=new URL(Db,document.baseURI),n=h.origin;m=document.createElement("iframe");m.src=h.href;m.setAttribute("sandbox","allow-scripts allow-same-origin");
m.setAttribute("referrerpolicy","no-referrer");m.setAttribute("aria-hidden","true");m.tabIndex=-1;m.style.display="none";m.addEventListener("load",function(){p&&(p.close(),da("the script fetch proxy reloaded"));const C=new MessageChannel;p=C.port1;p.onmessage=ja;v=null;na(n);m.contentWindow.postMessage({rive:"script-fetch-proxy",type:"connect",version:1},n,[C.port2])});na(n);(document.body||document.documentElement).appendChild(m)}function Fa(h,n){if(v)v.postMessage(h,n);else if(b.push([h,n]),!m)try{va()}catch(C){W("the script fetch proxy could not be loaded: "+
C)}}function Ba(){H._riveScriptFetchSetGeneral(jb?1:0);H._riveScriptFetchSetEnabled(jb||t||a?1:0)}function xa(h){return new Promise(function(n,C){h.onsuccess=function(){n(h.result)};h.onerror=function(){C(h.error)}})}function ob(){const h=indexedDB.open("rive-cloud",1);h.onupgradeneeded=function(){h.result.createObjectStore("keys")};return xa(h)}async function wb(h){const n=h.transaction,C=new Promise(function(I,O){n.oncomplete=I;n.onabort=function(){O(n.error)}});C.catch(function(){});await xa(h);
await C}async function Sb(){const h=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},!1,["sign"]),n=await crypto.subtle.exportKey("jwk",h.publicKey);return{privateKey:h.privateKey,jwk:JSON.stringify({kty:"EC",crv:"P-256",x:n.x,y:n.y})}}async function Jc(){const h=await ob();try{const n=function(r){return h.transaction("keys",r).objectStore("keys")},C=n("readonly"),I=xa(C.getAllKeys()),O=await xa(C.getAll()),z=new Map;(await I).forEach(function(r,x){z.set(r,O[x])});if(z.has("device"))return z;
const w=await Sb();try{await wb(n("readwrite").add(w,"device")),z.set("device",w)}catch(r){const x=await xa(n("readonly").get("device"));if(!x)throw r;z.set("device",x)}return z}finally{h.close()}}function Cb(h){let n="";for(let C=0;C<h.length;C++)n+=String.fromCharCode(h[C]);return btoa(n).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"")}function Tb(){if(!e){const h=Jc();e=h;h.catch(function(){e===h&&(e=null)})}return e}async function Fb(h,n){await c;const C=await Tb();return C.get("device "+
(h+" "+n))||C.get("device")}async function Qb(h,n){h="device "+(h+" "+n);n=await Sb();(await Tb()).set(h,n);const C=await ob();try{await wb(C.transaction("keys","readwrite").objectStore("keys").put(n,h))}finally{C.close()}}async function nc(h,n,C){h=await Fb(h,n);C=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},h.privateKey,(new TextEncoder).encode(C));return[h.jwk,Cb(new Uint8Array(C))]}function Ob(h,n,C){const I=f(n||"");C=f(C||"");H._riveScriptCloudSigned(h,n&&I[0]&&C[0]?1:0,I[0],I[1],
C[0],C[1]);l([I[0],C[0]])}async function ab(h){h=await crypto.subtle.digest("SHA-256",(new TextEncoder).encode(h));return Cb(new Uint8Array(h))}function Ic(h){h=JSON.parse(h);return ab(JSON.stringify({crv:h.crv,kty:h.kty,x:h.x,y:h.y}))}async function Ub(h,n,C,I){if("rive"!==C)throw Error("a page signs in only with rive, not "+C);C=await Fb(h,n);const O=Cb(crypto.getRandomValues(new Uint8Array(32))),z=Cb(crypto.getRandomValues(new Uint8Array(24))),w=location.origin+location.pathname,r=new URL(I||"https://api.rive.app/oauth2/v1/auth"),
x={response_type:"code",client_id:"rive-cloud",redirect_uri:w,scope:"cloud:profile",state:z,code_challenge:await ab(O),code_challenge_method:"S256",namespace:n,device:await Ic(C.jwk)};Object.keys(x).forEach(function(u){r.searchParams.set(u,x[u])});window.sessionStorage.setItem("rive-cloud-sign-in",JSON.stringify({state:z,code_verifier:O,redirect_uri:w,ns:n,engine_url:h}));location.assign(r.href)}function oc(h){return h&&h.signInUrl?String(h.signInUrl):""}function pc(h,n,C){if(h)try{var I=window.localStorage.getItem("rive-cloud-home "+
(h+" "+n))||""}catch(z){I=""}else I="";if(g&&g.url===h&&g.Yc===n){var O=g.json;g=null}else O="";return[h,n,I,O,oc(C)]}function Rb(h,n){h=h.map(f);try{return n.apply(null,h.map(function(C){return C[0]}))}finally{l(h.map(function(C){return C[0]}))}}let Db=null,Eb=null,jb=!1,t=null,a=!1,e=null,c=Promise.resolve(),m=null,p=null,v=null,k=0,b=[];const d=new Map;H.scriptFetch={start:function(h,n,C,I,O,z,w,r){r&&Tb();const x=r?null:V(n);if(x)q(h,"policy",x);else{var u={zc:performance.now()+z,Ab:w,lb:0,controller:Db&&
!r?null:new AbortController};d.set(h,u);u.lb=setTimeout(function(){E(h,"timeout","no response before the timeout");Ja(h,u)},z);n={type:"fetch",id:h,url:n,method:C,headers:I,body:O,timeoutMs:z,maxBodyBytes:w,cloud:r,stream:!0};u.controller?la(h,u,n):Fa(n,O?[O]:[])}},abort:function(h){const n=d.get(h);A(h)&&Ja(h,n)},resume:function(h){y(d.get(h))}};H.configureScriptFetch=function(h){var n=h&&h.proxyUrl||null;n!==Db&&(W("the script fetch proxy changed"),Db=n);Eb=(n=h&&h.allowedHosts)?n.map(function(C){return String(C).trim().toLowerCase()}).filter(function(C){return-1===
C.indexOf("\x00")}):null;jb=!!h;h&&(n=f((Eb||["*"]).join("\x00")),n[0]?(H._riveScriptFetchSetLimits(h.maxResponseBytes>>>0,n[0],n[1]),l([n[0]])):jb=!1);Ba()};let g=function(){if("undefined"===typeof document)return null;let h,n;try{h=new URLSearchParams(location.search);var C=h.get("state");if(!C||!h.has("code")&&!h.has("error"))return null;n=JSON.parse(window.sessionStorage.getItem("rive-cloud-sign-in")||"null");if(!n||n.state!==C)return null;window.sessionStorage.removeItem("rive-cloud-sign-in")}catch(z){return null}C=
h.get("code");const I=h.get("error");"code state error error_description error_uri iss".split(" ").forEach(function(z){h.delete(z)});const O=h.toString();try{history.replaceState(history.state,"",location.pathname+(O?"?"+O:"")+location.hash)}catch(z){}return{url:n.engine_url,Yc:n.ns,json:JSON.stringify(C?{provider:"rive",code:C,code_verifier:n.code_verifier,redirect_uri:n.redirect_uri}:{provider:"rive",error:I||"access_denied"})}}();H.scriptCloud={signIn:function(h,n,C,I,O){Ub(n,C,I,O).catch(function(z){z=
f(String(z&&z.message||z));H._riveScriptCloudSignInFailed(h,z[0],z[1]);l([z[0]])})},forgetDevice:function(h,n){c=c.then(function(){return Qb(h,n)}).catch(function(C){console.warn("Rive Cloud: the new device key could not be kept: "+C)})},homeChanged:function(h,n,C){try{window.localStorage.setItem("rive-cloud-home "+(h+" "+n),C)}catch(I){}},sign:function(h,n,C,I){nc(n,C,I).then(function(O){Ob(h,O[0],O[1])},function(O){console.warn("Rive Cloud: the device key could not sign: "+O);Ob(h,null,null)})}};
H.addScriptCloud=function(h){h=Rb(pc(String(h.url),String(h.namespace),h),H._riveScriptCloudAdd);const n=H._riveScriptCloudRefusal();a=!0;Ba();return{id:h>>>0,refused:n?n?Za($a,n):"":null}};H.configureScriptCloud=function(h){const n=h?String(h.url):"",C=h?String(h.namespace):"",I=h?n+" "+C+" "+oc(h):null;if(I===t)return null;t=(h=Rb(pc(n,C,h),H._riveScriptCloudSet))?null:I;Ba();return h?h?Za($a,h):"":null}})();
(function(){function f(q,y,A){l.get(q)===y&&(l.delete(q),H._riveScriptSocketClosed(q,A))}const l=new Map;H.scriptSocket={open:function(q,y,A){let E;try{E=new WebSocket(y)}catch(F){return!1}E.binaryType="arraybuffer";l.set(q,E);E.onopen=function(){l.get(q)===E&&H._riveScriptSocketOpened(q)};E.onmessage=function(F){if(l.get(q)===E){var G=E;F=F.data;if("string"===typeof F)G.close(1E3),f(q,G,1003);else{var L=F.byteLength>A?0:Sa(F.byteLength||1);L?((new Uint8Array(Ya.buffer)).set(new Uint8Array(F),L),
H._riveScriptSocketMessage(q,L,F.byteLength),Ua(L)):(G.close(1E3),f(q,G,1009))}}};E.onclose=function(F){f(q,E,F.code)};return!0},send:function(q,y){(q=l.get(q))&&q.readyState===WebSocket.OPEN&&q.send(y)},buffered:function(q){return(q=l.get(q))?q.bufferedAmount:0},close:function(q,y){const A=l.get(q);A&&(l.delete(q),A.close(y))}}})();
(function(){function f(A,E){if(!E||y.get(A)!==E)return!1;y.delete(A);E.Ib.close();return!0}function l(A,E,F){f(A,E)&&H._riveScriptRtcClosed(A,F?1:0)}function q(A,E){const F=Sa(A.byteLength||1);F&&((new Uint8Array(Ya.buffer)).set(A,F),E(F,A.byteLength),Ua(F))}const y=new Map;H.scriptRtc={available:function(){return"undefined"!==typeof RTCPeerConnection},open:function(A,E){let F,G;try{F=new RTCPeerConnection({iceServers:[]}),G=F.createDataChannel("latest",{ordered:!1,maxRetransmits:0})}catch(Q){return F&&
F.close(),!1}G.binaryType="arraybuffer";const L={Ib:F,Xa:G};y.set(A,L);G.onopen=function(){y.get(A)===L&&H._riveScriptRtcOpened(A)};G.onmessage=function(Q){Q=Q.data;y.get(A)===L&&"string"!==typeof Q&&Q.byteLength<=E&&q(new Uint8Array(Q),(T,V)=>H._riveScriptRtcMessage(A,T,V))};G.onclose=function(){l(A,L,!1)};F.onconnectionstatechange=function(){const Q=F.connectionState;"disconnected"!==Q&&"failed"!==Q&&"closed"!==Q||l(A,L,!1)};F.createOffer().then(Q=>F.setLocalDescription(Q)).then(function(){y.get(A)===
L&&q((new TextEncoder).encode(F.localDescription.sdp),(Q,T)=>H._riveScriptRtcOffer(A,Q,T))}).catch(()=>l(A,L,!1));return!0},answer:function(A,E){const F=y.get(A);F&&F.Ib.setRemoteDescription({type:"answer",sdp:E}).catch(()=>l(A,F,!0))},send:function(A,E,F){if((A=y.get(A))&&"open"===A.Xa.readyState&&A.Xa.bufferedAmount<=F)try{A.Xa.send(E)}catch(G){}},close:function(A){f(A,y.get(A))}}})();
function bb(f,l,q){return{xrCompatible:!!q,alpha:!0,depth:f||l,stencil:f||l,antialias:f&&!l,premultipliedAlpha:!0,preserveDrawingBuffer:0,powerPreference:"high-performance",failIfMajorPerformanceCaveat:0,enableExtensionsByDefault:!1,explicitSwapControl:0,renderViaOffscreenBackBuffer:0}}function cb(f){const l=f.getExtension("WEBGL_debug_renderer_info");return l&&String(f.getParameter(l.UNMASKED_RENDERER_WEBGL)).includes("ANGLE (Apple,")?!!f.getExtension("WEBGL_shader_pixel_local_storage"):!1}
function db(f){if(cb(f))return!1;const l=f.getExtension("WEBGL_debug_renderer_info");if(l){const q=f.getParameter(l.UNMASKED_RENDERER_WEBGL);if(f.getParameter(l.UNMASKED_VENDOR_WEBGL).includes("Google")&&q.includes("ANGLE Metal Renderer"))return!1}return!0}const eb=H.onRuntimeInitialized;
H.onRuntimeInitialized=function(){function f(da){this.G=da;this.dc=da.getContext("2d");this.ob=A;this.S=[];this.la=0;this.clear=function(){console.assert(0==this.la);this.S=[];E.delete(this)};this.save=function(){++this.la;this.S.push(A.save.bind(A))};this.restore=function(){0<this.la&&(this.S.push(A.restore.bind(A)),--this.la)};this.transform=function(W){this.S.push(A.transform.bind(A,W))};this.align=function(W,ja,ta,Da,na=1){this.S.push(A.align.bind(A,W,ja,ta,Da,na))};this.flush=function(){console.assert(0==
this.la);E.add(this);A.ec||y()};this.bindContext=function(){const W=this.ob;W&&W.W&&fb(W.W)};this["delete"]=function(){}}function l(da,W=!1,ja=!1,ta=!1){function Da(){na.contextLost()}ta=bb(W,ja,ta);W=da.getContext("webgl2",ta);if(!W)return null;ta=gb(W,ta);fb(ta);const na=G(da.width,da.height);na.W=ta;na.G=da;na.Va=da.width;na.Ua=da.height;na.Ta=W;da.addEventListener("webglcontextlost",Da);W.isContextLost()&&Da();na.oc=function(){this.W&&fb(this.W)};var va=na.delete;na.delete=function(){da.removeEventListener("webglcontextlost",
Da);this.oc();va.call(this);var Fa=this.W;kb===lb[Fa]&&(kb=null);"object"==typeof JSEvents&&JSEvents.Sm(lb[Fa].C.canvas);lb[Fa]?.C.canvas&&(lb[Fa].C.canvas.bc=void 0);this.W=this.G=this.Va=this.Ua=this.Ta=lb[Fa]=null};ja&&na.setInkbleed(!0);na.xrContext=function(){return this.Ta};na.setXRLayer=function(Fa,Ba){this.jc!==Fa&&(this.Aa&&(qb[this.Aa]=null),this.Aa=(this.jc=Fa)?rb(qb):0,Fa&&(qb[this.Aa]=Fa));this.setXRTarget(this.Aa||0,Ba)};return na}function q(){function da(ta){const Da=document.createElement("canvas");
Da.width=1;Da.height=1;return Da.getContext("webgl2",bb(ta,!1))}var W=da(!0);let ja=!1;if(W)ja=db(W);else if(W=da(!1),!W)throw"Unable to create WebGL context, your environment may not support WebGL. Try out @rive-app/canvas as an alternative.";(W=W.getExtension("WEBGL_lose_context"))&&W.loseContext();return ja}function y(){if(A){var da=A.hc,W=0,ja=0,ta=0,Da=Array(E.size),na=0;for(var va of E)va.ea=Math.min(va.G.width,da),va.da=Math.min(va.G.height,da),va.Sa=va.da*va.ea,W=Math.max(W,va.ea),ja=Math.max(ja,
va.da),ta+=va.Sa,Da[na++]=va;E.clear();if(!(0>=ta)){W=1<<(0>=W?0:32-Math.clz32(W-1));for(ja=1<<(0>=ja?0:32-Math.clz32(ja-1));ja*W<ta;)W<=ja?W*=2:ja*=2;W=Math.min(W,da);ja=Math.min(ja,da);Da.sort((ob,wb)=>wb.Sa-ob.Sa);A.pb||(A.pb=new H.DynamicRectanizer(da),A.cc=new H.Mat2D);ta=A.pb;na=A.cc;for(var Fa=0;Fa<Da.length;){ta.reset(W,ja);for(va=Fa;va<Da.length;++va){var Ba=Da[va],xa=ta.addRect(Ba.ea,Ba.da);if(0>xa){console.assert(va>Fa);break}Ba.ya=xa&65535;Ba.za=xa>>16}Ba=T.push(ta.drawWidth());xa=V.push(ta.drawHeight());
console.assert(Ba>=ta.drawWidth());console.assert(xa>=ta.drawHeight());console.assert(Ba<=da);console.assert(xa<=da);A.G.width!=Ba&&(A.G.width=Ba);A.G.height!=xa&&(A.G.height=xa);A.clear();for(Ba=Fa;Ba<va;++Ba){xa=Da[Ba];A.saveClipRect(xa.ya,xa.za,xa.ya+xa.ea,xa.za+xa.da);na.xx=xa.ea/xa.G.width;na.yy=xa.da/xa.G.height;na.xy=na.yx=0;na.tx=xa.ya;na.ty=xa.za;A.transform(na);for(const ob of xa.S)ob();A.restoreClipRect();xa.S=[]}for(A.flush();Fa<va;++Fa)Ba=Da[Fa],xa=Ba.dc,xa.globalCompositeOperation="copy",
xa.drawImage(A.G,Ba.ya,Ba.za,Ba.ea,Ba.da,0,0,Ba.G.width,Ba.G.height);Fa=va}}}}eb&&eb();let A=null;const E=new Set;let F=null;const G=H.makeRenderer;H.makeRenderer=function(da,W,ja){const ta=!(!ja||!ja.inkbleed);null===F&&(F=q());if(W){if(!A){W=document.createElement("canvas");W.width=1;W.height=1;W=l(W,F);if(!W)throw"Unable to create WebGL context, your environment may not support WebGL. Try out @rive-app/canvas as an alternative.";ja=W.Ta;W.ec=cb(ja);W.hc=Math.min(ja.getParameter(ja.MAX_RENDERBUFFER_SIZE),
ja.getParameter(ja.MAX_TEXTURE_SIZE));A=W}return new f(da)}return l(da,F,ta,!(!ja||!ja.xr))};const L=H.Artboard.prototype["delete"];H.Artboard.prototype["delete"]=function(){this.lc=!0;L.call(this)};const Q=H.Artboard.prototype.draw;H.Artboard.prototype.draw=function(da){da.S?da.S.push(()=>{this.lc||Q.call(this,da.ob)}):Q.call(this,da)};const T=new Ha,V=new Ha,U=new Aa;H.requestAnimationFrame=U.requestAnimationFrame.bind(U);H.cancelAnimationFrame=U.cancelAnimationFrame.bind(U);H.enableFPSCounter=
U.Cc.bind(U);const la=Ia(y);U.Eb=la;H.resolveAnimationFrame=la;let oa=H.load;H.load=function(da,W,ja=!0,ta=null,Da=!1,na=0){const va=new H.FallbackFileAssetLoader;void 0!==W&&va.addLoader(W);ja&&(W=new H.CDNFileAssetLoader(ta),va.addLoader(W));return H.startFileScripts(oa(da,va,ta??null,!!Da,na>>>0))};const ya=H.WebGL2Renderer.prototype.clear;H.WebGL2Renderer.prototype.clear=function(){fb(this.W);const da=this.G;if(this.Va!=da.width||this.Ua!=da.height)this.resize(da.width,da.height),this.Va=da.width,
this.Ua=da.height;ya.call(this)};H.decodeImage=function(da,W,ja=null,ta=null){da=H.decodeWebGL2Image(da,ja??null);ta&&(ja=da.imageID(),La.set(ja,ta));W(da)};let Ja=H.Renderer.prototype.align;H.Renderer.prototype.align=function(da,W,ja,ta,Da=1){Ja.call(this,da,W,ja,ta,Da)}};var sb="./this.program";ra&&(_scriptName=self.location.href);var tb="",ub,xb;
if(ka||ra){try{tb=(new URL(".",_scriptName)).href}catch{}ra&&(xb=f=>{var l=new XMLHttpRequest;l.open("GET",f,!1);l.responseType="arraybuffer";l.send(null);return new Uint8Array(l.response)});ub=async f=>{if(yb(f))return new Promise((q,y)=>{var A=new XMLHttpRequest;A.open("GET",f,!0);A.responseType="arraybuffer";A.onload=()=>{200==A.status||0==A.status&&A.response?q(A.response):y(A.status)};A.onerror=y;A.send(null)});var l=await fetch(f,{credentials:"same-origin"});if(l.ok)return l.arrayBuffer();throw Error(l.status+
" : "+l.url);}}var zb=console.log.bind(console),Ab=console.error.bind(console),Hb,Ib=!1,yb=f=>f.startsWith("file://"),Jb,Kb,Lb,$a,Mb,Nb,N,Zb,$b,ac,bc=!1;function cc(){var f=Ya.buffer;H.HEAP8=Lb=new Int8Array(f);Mb=new Int16Array(f);H.HEAPU8=$a=new Uint8Array(f);H.HEAPU16=Nb=new Uint16Array(f);H.HEAP32=N=new Int32Array(f);H.HEAPU32=Zb=new Uint32Array(f);H.HEAPF32=$b=new Float32Array(f);ac=new Float64Array(f)}
function dc(f){H.onAbort?.(f);f="Aborted("+f+")";Ab(f);Ib=!0;f=new WebAssembly.RuntimeError(f+". Build with -sASSERTIONS for more info.");Kb?.(f);throw f;}var ec;async function fc(f){if(!Hb)try{var l=await ub(f);return new Uint8Array(l)}catch{}if(f==ec&&Hb)f=new Uint8Array(Hb);else if(xb)f=xb(f);else throw"both async and sync fetching of the wasm failed";return f}
async function gc(f,l){try{var q=await fc(f);return await WebAssembly.instantiate(q,l)}catch(y){Ab(`failed to asynchronously prepare wasm: ${y}`),dc(y)}}async function hc(f){var l=ec;if(!Hb&&!yb(l))try{var q=fetch(l,{credentials:"same-origin"});return await WebAssembly.instantiateStreaming(q,f)}catch(y){Ab(`wasm streaming compile failed: ${y}`),Ab("falling back to ArrayBuffer instantiation")}return gc(l,f)}
var ic,jc,kc=f=>{for(;0<f.length;)f.shift()(H)},tc=[],uc=[],vc=()=>{var f=H.preRun.shift();uc.push(f)},xc=f=>wc(f),zc=()=>yc(),Ac=globalThis.TextDecoder&&new TextDecoder,Bc=(f,l,q,y)=>{q=l+q;if(y)return q;for(;f[l]&&!(l>=q);)++l;return l},Za=(f,l=0,q,y)=>{q=Bc(f,l,q,y);if(16<q-l&&f.buffer&&Ac)return Ac.decode(f.subarray(l,q));for(y="";l<q;){var A=f[l++];if(A&128){var E=f[l++]&63;if(192==(A&224))y+=String.fromCharCode((A&31)<<6|E);else{var F=f[l++]&63;A=224==(A&240)?(A&15)<<12|E<<6|F:(A&7)<<18|E<<
12|F<<6|f[l++]&63;65536>A?y+=String.fromCharCode(A):(A-=65536,y+=String.fromCharCode(55296|A>>10,56320|A&1023))}}else y+=String.fromCharCode(A)}return y},Cc=(f,l,q)=>f?Za($a,f,l,q):"",Dc=(f,l)=>Object.defineProperty(l,"name",{value:f}),Ec=[],Fc=[0,1,,1,null,1,!0,1,!1,1],Gc=class extends Error{constructor(f){super(f);this.name="BindingError"}},Hc=f=>{if(!f)throw new Gc(`Cannot use deleted val. handle = ${f}`);return Fc[f]},Xc=f=>{switch(f){case void 0:return 2;case null:return 4;case !0:return 6;case !1:return 8;
default:const l=Ec.pop()||Fc.length;Fc[l]=f;Fc[l+1]=1;return l}};class Yc extends Error{}
var Zc=f=>{for(var l="";;){var q=$a[f++];if(!q)return l;l+=String.fromCharCode(q)}},$c={},ad=(f,l)=>{if(void 0===l)throw new Gc("ptr should not be undefined");for(;f.D;)l=f.va(l),f=f.D;return l},bd={},dd=f=>{f=cd(f);var l=Zc(f);Ua(f);return l},ed=(f,l)=>{var q=bd[f];if(void 0===q)throw f=`${l} has unknown type ${dd(f)}`,new Gc(f);return q},fd=()=>{},gd=!1,hd=f=>{if(!globalThis.FinalizationRegistry)return hd=l=>l,f;gd=new FinalizationRegistry(l=>{l=l.m;--l.count.value;0===l.count.value&&(l.F?l.K.P(l.F):
l.v.o.P(l.u))});hd=l=>{var q=l.m;q.F&&gd.register(l,{m:q},l);return l};fd=l=>{gd.unregister(l)};return hd(f)},jd={},kd=f=>{for(;f.length;){var l=f.pop();f.pop()(l)}};function ld(f){return this.s(Zb[f>>2])}
var md={},nd={},od=class extends Error{constructor(f){super(f);this.name="InternalError"}},qd=(f,l,q)=>{function y(G){G=q(G);if(G.length!==f.length)throw new od("Mismatched type converter count");for(var L=0;L<f.length;++L)pd(f[L],G[L])}f.forEach(G=>nd[G]=l);var A=Array(l.length),E=[],F=0;for(let [G,L]of l.entries())bd.hasOwnProperty(L)?A[G]=bd[L]:(E.push(L),md.hasOwnProperty(L)||(md[L]=[]),md[L].push(()=>{A[G]=bd[L];++F;F===E.length&&y(A)}));0===E.length&&y(A)};
function rd(f,l,q={}){var y=l.name;if(!f)throw new Gc(`type "${y}" must have a positive integer typeid pointer`);if(bd.hasOwnProperty(f)){if(q.Rc)return;throw new Gc(`Cannot register type '${y}' twice`);}bd[f]=l;delete nd[f];md.hasOwnProperty(f)&&(l=md[f],delete md[f],l.forEach(A=>A()))}function pd(f,l,q={}){return rd(f,l,q)}var sd=f=>{throw new Gc(f.m.v.o.name+" instance already deleted");},td=[];function ud(){}
var vd={},wd=(f,l,q)=>{if(void 0===f[l].A){var y=f[l];f[l]=function(...A){if(!f[l].A.hasOwnProperty(A.length))throw new Gc(`Function '${q}' called with an invalid number of arguments (${A.length}) - expects one of (${f[l].A})!`);return f[l].A[A.length].apply(this,A)};f[l].A=[];f[l].A[y.T]=y}},Id=(f,l,q)=>{if(H.hasOwnProperty(f)){if(void 0===q||void 0!==H[f].A&&void 0!==H[f].A[q])throw new Gc(`Cannot register public name '${f}' twice`);wd(H,f,f);if(H[f].A.hasOwnProperty(q))throw new Gc(`Cannot register multiple overloads of a function with the same number of arguments (${q})!`);
H[f].A[q]=l}else H[f]=l,H[f].T=q},Jd=f=>{f=f.replace(/[^a-zA-Z0-9_]/g,"$");var l=f.charCodeAt(0);return 48<=l&&57>=l?`_${f}`:f};function Kd(f,l,q,y,A,E,F,G){this.name=f;this.constructor=l;this.O=q;this.P=y;this.D=A;this.Ic=E;this.va=F;this.Ac=G;this.Jb=[]}
var Ld=(f,l,q)=>{for(;l!==q;){if(!l.va)throw new Gc(`Expected null or instance of ${q.name}, got an instance of ${l.name}`);f=l.va(f);l=l.D}return f},Md=f=>{if(null===f)return"null";var l=typeof f;return"object"===l||"array"===l||"function"===l?f.toString():""+f};
function Nd(f,l){if(null===l){if(this.ab)throw new Gc(`null is not a valid ${this.name}`);return 0}if(!l.m)throw new Gc(`Cannot pass "${Md(l)}" as a ${this.name}`);if(!l.m.u)throw new Gc(`Cannot pass deleted object as a pointer of type ${this.name}`);return Ld(l.m.u,l.m.v.o,this.o)}
function Od(f,l){if(null===l){if(this.ab)throw new Gc(`null is not a valid ${this.name}`);if(this.Ja){var q=this.ib();null!==f&&f.push(this.P,q);return q}return 0}if(!l||!l.m)throw new Gc(`Cannot pass "${Md(l)}" as a ${this.name}`);if(!l.m.u)throw new Gc(`Cannot pass deleted object as a pointer of type ${this.name}`);if(!this.Ia&&l.m.v.Ia)throw new Gc(`Cannot convert argument of type ${l.m.K?l.m.K.name:l.m.v.name} to parameter type ${this.name}`);q=Ld(l.m.u,l.m.v.o,this.o);if(this.Ja){if(void 0===
l.m.F)throw new Gc("Passing raw pointer to smart pointer is illegal");switch(this.Gm){case 0:if(l.m.K===this)q=l.m.F;else throw new Gc(`Cannot convert argument of type ${l.m.K?l.m.K.name:l.m.v.name} to parameter type ${this.name}`);break;case 1:q=l.m.F;break;case 2:if(l.m.K===this)q=l.m.F;else{var y=l.clone();q=this.jd(q,Xc(()=>y["delete"]()));null!==f&&f.push(this.P,q)}break;default:throw new Gc("Unsupported sharing policy");}}return q}
function Pd(f,l){if(null===l){if(this.ab)throw new Gc(`null is not a valid ${this.name}`);return 0}if(!l.m)throw new Gc(`Cannot pass "${Md(l)}" as a ${this.name}`);if(!l.m.u)throw new Gc(`Cannot pass deleted object as a pointer of type ${this.name}`);if(l.m.v.Ia)throw new Gc(`Cannot convert argument of type ${l.m.v.name} to parameter type ${this.name}`);return Ld(l.m.u,l.m.v.o,this.o)}
var Qd=(f,l,q)=>{if(l===q)return f;if(void 0===q.D)return null;f=Qd(f,l,q.D);return null===f?null:q.Ac(f)},Rd=(f,l)=>{l=ad(f,l);return $c[l]},Sd=(f,l)=>{if(!l.v||!l.u)throw new od("makeClassHandle requires ptr and ptrType");if(!!l.K!==!!l.F)throw new od("Both smartPtrType and smartPtr must be specified");l.count={value:1};return hd(Object.create(f,{m:{value:l,writable:!0}}))};
function Td(f,l,q,y,A,E,F,G,L,Q,T){this.name=f;this.o=l;this.ab=q;this.Ia=y;this.Ja=A;this.dd=E;this.Gm=F;this.Lb=G;this.ib=L;this.jd=Q;this.P=T;A||void 0!==l.D?this.B=Od:(this.B=y?Nd:Pd,this.H=null)}
var Ud=(f,l,q)=>{if(!H.hasOwnProperty(f))throw new od("Replacing nonexistent public symbol");void 0!==H[f].A&&void 0!==q?H[f].A[q]=l:(H[f]=l,H[f].T=q)},Vd={},Xd=(f,l,q=[])=>{f.includes("j")?(f=f.replace(/p/g,"i"),l=(0,Vd[f])(l,...q)):l=Wd.get(l)(...q);return l},Yd=(f,l)=>(...q)=>Xd(f,l,q),Zd=(f,l)=>{f=Zc(f);var q=f.includes("j")?Yd(f,l):Wd.get(l);if("function"!=typeof q)throw new Gc(`unknown function pointer with signature ${f}: ${l}`);return q};class $d extends Error{}
var ae=(f,l)=>{function q(E){A[E]||bd[E]||(nd[E]?nd[E].forEach(q):(y.push(E),A[E]=!0))}var y=[],A={};l.forEach(q);throw new $d(`${f}: `+y.map(dd).join([", "]));};function be(f){for(var l=1;l<f.length;++l)if(null!==f[l]&&void 0===f[l].H)return!0;return!1}
function ce(f,l,q,y,A){var E=l.length;if(2>E)throw new Gc("argTypes array size mismatch! Must at least get return value and 'this' types!");var F=null!==l[1]&&null!==q,G=be(l),L=!l[0].Tc,Q=E-2,T=Array(Q),V=[],U=[];return Dc(f,function(...la){U.length=0;V.length=F?2:1;V[0]=A;if(F){var oa=l[1].B(U,this);V[1]=oa}for(var ya=0;ya<Q;++ya)T[ya]=l[ya+2].B(U,la[ya]),V.push(T[ya]);la=y(...V);if(G)kd(U);else for(ya=F?1:2;ya<l.length;ya++){var Ja=1===ya?oa:T[ya-2];null!==l[ya].H&&l[ya].H(Ja)}oa=L?l[0].s(la):
void 0;return oa})}
var de=(f,l)=>{for(var q=[],y=0;y<f;y++)q.push(Zb[l+4*y>>2]);return q},ee=f=>{f=f.trim();const l=f.indexOf("(");return-1===l?f:f.slice(0,l)},fe=(f,l,q)=>{if(!(f instanceof Object))throw new Gc(`${q} with invalid "this": ${f}`);if(!(f instanceof l.o.constructor))throw new Gc(`${q} incompatible with "this" of type ${f.constructor.name}`);if(!f.m.u)throw new Gc(`cannot call emscripten binding method ${q} on deleted object`);return Ld(f.m.u,f.m.v.o,l.o)},ge=f=>{9<f&&0===--Fc[f+1]&&(Fc[f]=void 0,Ec.push(f))},
he={name:"emscripten::val",s:f=>{var l=Hc(f);ge(f);return l},B:(f,l)=>Xc(l),J:ld,H:null},ie=(f,l,q)=>{switch(l){case 1:return q?function(y){return this.s(Lb[y])}:function(y){return this.s($a[y])};case 2:return q?function(y){return this.s(Mb[y>>1])}:function(y){return this.s(Nb[y>>1])};case 4:return q?function(y){return this.s(N[y>>2])}:function(y){return this.s(Zb[y>>2])};default:throw new TypeError(`invalid integer width (${l}): ${f}`);}},je=(f,l)=>{switch(l){case 4:return function(q){return this.s($b[q>>
2])};case 8:return function(q){return this.s(ac[q>>3])};default:throw new TypeError(`invalid float width (${l}): ${f}`);}},ke=(f,l,q)=>{switch(l){case 1:return q?y=>Lb[y]:y=>$a[y];case 2:return q?y=>Mb[y>>1]:y=>Nb[y>>1];case 4:return q?y=>N[y>>2]:y=>Zb[y>>2];default:throw new TypeError(`invalid integer width (${l}): ${f}`);}},Ta=(f,l,q)=>{var y=$a;if(!(0<q))return 0;var A=l;q=l+q-1;for(var E=0;E<f.length;++E){var F=f.codePointAt(E);if(127>=F){if(l>=q)break;y[l++]=F}else if(2047>=F){if(l+1>=q)break;
y[l++]=192|F>>6;y[l++]=128|F&63}else if(65535>=F){if(l+2>=q)break;y[l++]=224|F>>12;y[l++]=128|F>>6&63;y[l++]=128|F&63}else{if(l+3>=q)break;y[l++]=240|F>>18;y[l++]=128|F>>12&63;y[l++]=128|F>>6&63;y[l++]=128|F&63;E++}}y[l]=0;return l-A},Qa=f=>{for(var l=0,q=0;q<f.length;++q){var y=f.charCodeAt(q);127>=y?l++:2047>=y?l+=2:55296<=y&&57343>=y?(l+=4,++q):l+=3}return l},le=globalThis.TextDecoder?new TextDecoder("utf-16le"):void 0,me=(f,l,q)=>{f>>=1;l=Bc(Nb,f,l/2,q);if(16<l-f&&le)return le.decode(Nb.subarray(f,
l));for(q="";f<l;++f)q+=String.fromCharCode(Nb[f]);return q},ne=(f,l,q)=>{q??=2147483647;if(2>q)return 0;q-=2;var y=l;q=q<2*f.length?q/2:f.length;for(var A=0;A<q;++A)Mb[l>>1]=f.charCodeAt(A),l+=2;Mb[l>>1]=0;return l-y},oe=f=>2*f.length,pe=(f,l,q)=>{var y="";f>>=2;for(var A=0;!(A>=l/4);A++){var E=Zb[f+A];if(!E&&!q)break;y+=String.fromCodePoint(E)}return y},qe=(f,l,q)=>{q??=2147483647;if(4>q)return 0;var y=l;q=y+q-4;for(var A=0;A<f.length;++A){var E=f.codePointAt(A);65535<E&&A++;N[l>>2]=E;l+=4;if(l+
4>q)break}N[l>>2]=0;return l-y},re=f=>{for(var l=0,q=0;q<f.length;++q)65535<f.codePointAt(q)&&q++,l+=4;return l},se=[],te=f=>{var l=se.length;se.push(f);return l},ue=(f,l)=>{for(var q=Array(f),y=0;y<f;++y)q[y]=ed(Zb[l+4*y>>2],`parameter ${y}`);return q},ve={},we=f=>{var l=ve[f];return void 0===l?Zc(f):l},xe=[0,31,60,91,121,152,182,213,244,274,305,335],ye=[0,31,59,90,120,151,181,212,243,273,304,334],ze=[],Ae=f=>{f.Lm=f.getExtension("WEBGL_draw_instanced_base_vertex_base_instance")},Be=f=>{f.Pm=f.getExtension("WEBGL_multi_draw_instanced_base_vertex_base_instance")},
Z,Ce=f=>{var l="EXT_color_buffer_float EXT_conservative_depth EXT_disjoint_timer_query_webgl2 EXT_texture_norm16 NV_shader_noperspective_interpolation WEBGL_clip_cull_distance EXT_clip_control EXT_color_buffer_half_float EXT_depth_clamp EXT_float_blend EXT_polygon_offset_clamp EXT_texture_compression_bptc EXT_texture_compression_rgtc EXT_texture_filter_anisotropic KHR_parallel_shader_compile OES_texture_float_linear WEBGL_blend_func_extended WEBGL_compressed_texture_astc WEBGL_compressed_texture_etc WEBGL_compressed_texture_etc1 WEBGL_compressed_texture_s3tc WEBGL_compressed_texture_s3tc_srgb WEBGL_debug_renderer_info WEBGL_debug_shaders WEBGL_lose_context WEBGL_multi_draw WEBGL_polygon_mode".split(" ");
return(f.getSupportedExtensions()||[]).filter(q=>l.includes(q))},De=1,Ee=[],Fe=[],qb=[],Ge=[],He=[],Ie=[],Je=[],lb=[],Ke=[],Le=[],Me={},Ne={},Se=4,Te=0,rb=f=>{for(var l=De++,q=f.length;q<l;q++)f[q]=null;return l},Ve=(f,l,q,y)=>{for(var A=0;A<f;A++){var E=Z[q](),F=E&&rb(y);E?(E.name=F,y[F]=E):Ue||=1282;N[l+4*A>>2]=F}},gb=(f,l)=>{var q=rb(lb),y={handle:q,attributes:l,version:l.Om,C:f};f.canvas&&(f.canvas.bc=y);lb[q]=y;if("undefined"==typeof l.Bc||l.Bc)if((f=y)||(f=kb),!f.Sc){f.Sc=!0;l=f.C;l.Xc=l.getExtension("WEBGL_multi_draw");
l.Ec=l.getExtension("EXT_polygon_offset_clamp");l.Dc=l.getExtension("EXT_clip_control");l.Jm=l.getExtension("WEBGL_polygon_mode");Ae(l);Be(l);2<=f.version&&(l.vb=l.getExtension("EXT_disjoint_timer_query_webgl2"));if(2>f.version||!l.vb)l.vb=l.getExtension("EXT_disjoint_timer_query");for(var A of Ce(l))A.includes("lose_context")||A.includes("debug")||l.getExtension(A)}return q},fb=f=>{kb=lb[f];H.ctx=Z=kb?.C;return!(f&&!Z)},Ue,kb,We={},Ye=()=>{if(!Xe){var f={USER:"web_user",LOGNAME:"web_user",PATH:"/",
PWD:"/",HOME:"/home/web_user",LANG:(globalThis.navigator?.language??"C").replace("-","_")+".UTF-8",_:sb||"./this.program"},l;for(l in We)void 0===We[l]?delete f[l]:f[l]=We[l];var q=[];for(l in f)q.push(`${l}=${f[l]}`);Xe=q}return Xe},Xe,Ze=[null,[],[]],$e=[],af=()=>{var f=Ce(Z);return f=f.concat(f.map(l=>"GL_"+l))},bf=(f,l,q)=>{if(l){var y=void 0;switch(f){case 36346:y=1;break;case 36344:0!=q&&1!=q&&(Ue||=1280);return;case 34814:case 36345:y=0;break;case 34466:var A=Z.getParameter(34467);y=A?A.length:
0;break;case 33309:if(2>kb.version){Ue||=1282;return}y=af().length;break;case 33307:case 33308:if(2>kb.version){Ue||=1280;return}y=33307==f?3:0}if(void 0===y)switch(A=Z.getParameter(f),typeof A){case "number":y=A;break;case "boolean":y=A?1:0;break;case "string":Ue||=1280;return;case "object":if(null===A)switch(f){case 34964:case 35725:case 34965:case 36006:case 36007:case 32873:case 34229:case 36662:case 36663:case 35053:case 35055:case 36010:case 35097:case 35869:case 32874:case 36389:case 35983:case 35368:case 34068:y=
0;break;default:Ue||=1280;return}else{if(A instanceof Float32Array||A instanceof Uint32Array||A instanceof Int32Array||A instanceof Array){for(f=0;f<A.length;++f)switch(q){case 0:N[l+4*f>>2]=A[f];break;case 2:$b[l+4*f>>2]=A[f];break;case 4:Lb[l+f]=A[f]?1:0}return}try{y=A.name|0}catch(E){Ue||=1280;Ab(`GL_INVALID_ENUM in glGet${q}v: Unknown object returned from WebGL getParameter(${f})! (error: ${E})`);return}}break;default:Ue||=1280;Ab(`GL_INVALID_ENUM in glGet${q}v: Native code calling glGet${q}v(${f}) and it returns ${A} of type ${typeof A}!`);
return}switch(q){case 1:q=y;Zb[l>>2]=q;Zb[l+4>>2]=(q-Zb[l>>2])/4294967296;break;case 0:N[l>>2]=y;break;case 2:$b[l>>2]=y;break;case 4:Lb[l]=y?1:0}}else Ue||=1281},cf=f=>{var l=Qa(f)+1,q=Sa(l);q&&Ta(f,q,l);return q},df=f=>"]"==f.slice(-1)&&f.lastIndexOf("["),ef=f=>{var l=f.ua,q=f.Wb,y;if(!l){f.ua=l={};f.Vb={};var A=Z.getProgramParameter(f,35718);for(y=0;y<A;++y){var E=Z.getActiveUniform(f,y);var F=E.name;E=E.size;var G=df(F);G=0<G?F.slice(0,G):F;var L=f.nb;f.nb+=E;q[G]=[E,L];for(F=0;F<E;++F)l[L]=F,
f.Vb[L++]=G}}},ff=f=>{var l=Z.yc;if(l){var q=l.ua[f];"number"==typeof q&&(l.ua[f]=q=Z.getUniformLocation(l,l.Vb[f]+(0<q?`[${q}]`:"")));return q}Ue||=1282},gf=f=>{f-=5120;return 0==f?Lb:1==f?$a:2==f?Mb:4==f?N:6==f?$b:5==f||28922==f||28520==f||30779==f||30782==f?Zb:Nb},hf=(f,l,q,y,A)=>{f=gf(f);l=y*((Te||q)*({5:3,6:4,8:2,29502:3,29504:4,26917:2,26918:2,29846:3,29847:4}[l-6402]||1)*f.BYTES_PER_ELEMENT+Se-1&-Se);return f.subarray(A>>>31-Math.clz32(f.BYTES_PER_ELEMENT),A+l>>>31-Math.clz32(f.BYTES_PER_ELEMENT))},
kf=f=>jf(f);
(()=>{let f=ud.prototype;Object.assign(f,{isAliasOf:function(q){if(!(this instanceof ud&&q instanceof ud))return!1;var y=this.m.v.o,A=this.m.u;q.m=q.m;var E=q.m.v.o;for(q=q.m.u;y.D;)A=y.va(A),y=y.D;for(;E.D;)q=E.va(q),E=E.D;return y===E&&A===q},clone:function(){this.m.u||sd(this);if(this.m.ha)return this.m.count.value+=1,this;var q=hd,y=Object,A=y.create,E=Object.getPrototypeOf(this),F=this.m;q=q(A.call(y,E,{m:{value:{count:F.count,ma:F.ma,ha:F.ha,u:F.u,v:F.v,F:F.F,K:F.K}}}));q.m.count.value+=1;q.m.ma=
!1;return q},["delete"](){this.m.u||sd(this);if(this.m.ma&&!this.m.ha)throw new Gc("Object already scheduled for deletion");fd(this);var q=this.m;--q.count.value;0===q.count.value&&(q.F?q.K.P(q.F):q.v.o.P(q.u));this.m.ha||(this.m.F=void 0,this.m.u=void 0)},isDeleted:function(){return!this.m.u},deleteLater:function(){this.m.u||sd(this);if(this.m.ma&&!this.m.ha)throw new Gc("Object already scheduled for deletion");td.push(this);this.m.ma=!0;return this}});const l=Symbol.dispose;l&&(f[l]=f["delete"])})();
Object.assign(Td.prototype,{Jc(f){this.Lb&&(f=this.Lb(f));return f},ub(f){this.P?.(f)},J:ld,s:function(f){function l(){return this.Ja?Sd(this.o.O,{v:this.dd,u:q,K:this,F:f}):Sd(this.o.O,{v:this,u:f})}var q=this.Jc(f);if(!q)return this.ub(f),null;var y=Rd(this.o,q);if(void 0!==y){if(0===y.m.count.value)return y.m.u=q,y.m.F=f,y.clone();y=y.clone();this.ub(f);return y}y=this.o.Ic(q);y=vd[y];if(!y)return l.call(this);y=this.Ia?y.wc:y.pointerType;var A=Qd(q,this.o,y.o);return null===A?l.call(this):this.Ja?
Sd(y.o.O,{v:y,u:A,K:this,F:f}):Sd(y.o.O,{v:y,u:A})}});for(let f=0;32>f;++f)$e.push(Array(f));H.print&&(zb=H.print);H.printErr&&(Ab=H.printErr);H.wasmBinary&&(Hb=H.wasmBinary);H.thisProgram&&(sb=H.thisProgram);if(H.preInit)for("function"==typeof H.preInit&&(H.preInit=[H.preInit]);0<H.preInit.length;)H.preInit.shift()();
var of={476237:()=>{H.onAssetChange&&H.onAssetChange()},476295:(f,l,q,y,A)=>{if("undefined"===typeof window||void 0===(window.AudioContext||window.webkitAudioContext))return 0;if("undefined"===typeof window.miniaudio){window.miniaudio={referenceCount:0};window.miniaudio.device_type={};window.miniaudio.device_type.playback=f;window.miniaudio.device_type.capture=l;window.miniaudio.device_type.duplex=q;window.miniaudio.device_state={};window.miniaudio.device_state.stopped=y;window.miniaudio.device_state.started=
A;let E=window.miniaudio;E.devices=[];E.track_device=function(F){for(var G=0;G<E.devices.length;++G)if(null==E.devices[G])return E.devices[G]=F,G;E.devices.push(F);return E.devices.length-1};E.untrack_device_by_index=function(F){for(E.devices[F]=null;0<E.devices.length;)if(null==E.devices[E.devices.length-1])E.devices.pop();else break};E.untrack_device=function(F){for(var G=0;G<E.devices.length;++G)if(E.devices[G]==F)return E.untrack_device_by_index(G)};E.get_device_by_index=function(F){return E.devices[F]};
E.unlock_event_types=["touchend","click"];E.unlock=function(){for(var F=0;F<E.devices.length;++F){var G=E.devices[F];null!=G&&null!=G.L&&G.state===E.device_state.started&&G.L.resume().then(()=>{lf(G.Gb)},L=>{console.error("Failed to resume audiocontext",L)})}E.unlock_event_types.map(function(L){document.removeEventListener(L,E.unlock,!0)})};E.unlock_event_types.map(function(F){document.addEventListener(F,E.unlock,!0)})}window.miniaudio.referenceCount+=1;return 1},478473:()=>{"undefined"!==typeof window.miniaudio&&
(window.miniaudio.unlock_event_types.map(function(f){document.removeEventListener(f,window.miniaudio.unlock,!0)}),--window.miniaudio.referenceCount,0===window.miniaudio.referenceCount&&delete window.miniaudio)},478777:()=>void 0!==navigator.mediaDevices&&void 0!==navigator.mediaDevices.getUserMedia,478881:()=>{try{var f=new (window.AudioContext||window.webkitAudioContext),l=f.sampleRate;f.close();return l}catch(q){return 0}},479052:(f,l,q,y,A,E)=>{if("undefined"===typeof window.miniaudio)return-1;
var F={},G={};f==window.miniaudio.device_type.playback&&0!=q&&(G.sampleRate=q);F.L=new (window.AudioContext||window.webkitAudioContext)(G);F.L.suspend();F.state=window.miniaudio.device_state.stopped;q=0;f!=window.miniaudio.device_type.playback&&(q=l);F.V=F.L.createScriptProcessor(y,q,l);F.V.onaudioprocess=function(L){if(null==F.pa||0==F.pa.length||F.pa.buffer!==$b.buffer)F.pa=new Float32Array($b.buffer,Number(A),y*l);if(f==window.miniaudio.device_type.capture||f==window.miniaudio.device_type.duplex){for(var Q=
0;Q<l;Q+=1)for(var T=L.inputBuffer.getChannelData(Q),V=F.pa,U=0;U<y;U+=1)V[U*l+Q]=T[U];mf(E,y,A)}if(f==window.miniaudio.device_type.playback||f==window.miniaudio.device_type.duplex)for(nf(E,y,A),Q=0;Q<L.outputBuffer.numberOfChannels;++Q)for(T=L.outputBuffer.getChannelData(Q),V=F.pa,U=0;U<y;U+=1)T[U]=V[U*l+Q];else for(Q=0;Q<L.outputBuffer.numberOfChannels;++Q)L.outputBuffer.getChannelData(Q).fill(0)};f!=window.miniaudio.device_type.capture&&f!=window.miniaudio.device_type.duplex||navigator.mediaDevices.getUserMedia({audio:!0,
video:!1}).then(function(L){F.Qa=F.L.createMediaStreamSource(L);F.Qa.connect(F.V);F.V.connect(F.L.destination)}).catch(function(L){console.log("Failed to get user media: "+L)});f==window.miniaudio.device_type.playback&&F.V.connect(F.L.destination);F.Gb=E;return window.miniaudio.track_device(F)},481996:f=>window.miniaudio.get_device_by_index(f).L.sampleRate,482069:f=>{f=window.miniaudio.get_device_by_index(f);void 0!==f.V&&(f.V.onaudioprocess=function(){},f.V.disconnect(),f.V=void 0);void 0!==f.Qa&&
(f.Qa.disconnect(),f.Qa=void 0);f.L.close();f.L=void 0;f.Gb=void 0},482469:f=>{window.miniaudio.untrack_device_by_index(f)},482519:f=>{f=window.miniaudio.get_device_by_index(f);f.L.resume();f.state=window.miniaudio.device_state.started},482658:f=>{f=window.miniaudio.get_device_by_index(f);f.L.suspend();f.state=window.miniaudio.device_state.stopped}},Ua,Sa,cd,pf,qf,rf,sf,tf,uf,vf,wf,xf,yf,zf,lf,mf,nf,Af,Bf,wc,jf,yc,Ya,Wd,Df={__syscall_fcntl64:function(){return 0},__syscall_ioctl:function(){return 0},
__syscall_openat:function(){},_abort_js:()=>dc(""),_embind_create_inheriting_constructor:(f,l,q)=>{f=Zc(f);l=ed(l,"wrapper");q=Hc(q);var y=l.o,A=y.O,E=y.D.O,F=y.D.constructor;f=Dc(f,function(...G){for(var L of y.D.Jb)if(this[L]===E[L])throw new Yc(`Pure virtual function ${L} must be implemented in JavaScript`);Object.defineProperty(this,"__parent",{value:A});this.__construct(...G)});A.__construct=function(...G){if(this===A)throw new Gc("Pass correct 'this' to __construct");G=F.implement(this,...G);
fd(G);var L=G.m;G.notifyOnDestruction();L.ha=!0;Object.defineProperties(this,{m:{value:L}});hd(this);G=L.u;G=ad(y,G);if($c.hasOwnProperty(G))throw new Gc(`Tried to register registered instance: ${G}`);$c[G]=this};A.__destruct=function(){if(this===A)throw new Gc("Pass correct 'this' to __destruct");fd(this);var G=this.m.u;G=ad(y,G);if($c.hasOwnProperty(G))delete $c[G];else throw new Gc(`Tried to unregister unregistered instance: ${G}`);};f.prototype=Object.create(A);Object.assign(f.prototype,q);return Xc(f)},
_embind_finalize_value_object:f=>{var l=jd[f];delete jd[f];var q=l.ib,y=l.P,A=l.wb,E=A.map(F=>F.Mc).concat(A.map(F=>F.Em));qd([f],E,F=>{var G={},L,Q;for([L,Q]of A.entries()){const T=F[L],V=Q.Kc,U=Q.Lc,la=F[L+A.length],oa=Q.Dm,ya=Q.Fm;G[Q.Fc]={read:Ja=>T.s(V(U,Ja)),write:(Ja,da)=>{var W=[];oa(ya,Ja,la.B(W,da));kd(W)},optional:T.optional}}return[{name:l.name,s:T=>{var V={},U;for(U in G)V[U]=G[U].read(T);y(T);return V},B:(T,V)=>{for(var U in G)if(!(U in V||G[U].optional))throw new TypeError(`Missing field: "${U}"`);
var la=q();for(U in G)G[U].write(la,V[U]);null!==T&&T.push(y,la);return la},J:ld,H:y}]})},_embind_register_bigint:()=>{},_embind_register_bool:(f,l,q,y)=>{l=Zc(l);pd(f,{name:l,s:function(A){return!!A},B:function(A,E){return E?q:y},J:function(A){return this.s($a[A])},H:null})},_embind_register_class:(f,l,q,y,A,E,F,G,L,Q,T,V,U)=>{T=Zc(T);E=Zd(A,E);G&&=Zd(F,G);Q&&=Zd(L,Q);U=Zd(V,U);var la=Jd(T);Id(la,function(){ae(`Cannot construct ${T} due to unbound types`,[y])});qd([f,l,q],y?[y]:[],oa=>{oa=oa[0];
if(y){var ya=oa.o;var Ja=ya.O}else Ja=ud.prototype;oa=Dc(T,function(...ta){if(Object.getPrototypeOf(this)!==da)throw new Gc(`Use 'new' to construct ${T}`);if(void 0===W.X)throw new Gc(`${T} has no accessible constructor`);var Da=W.X[ta.length];if(void 0===Da)throw new Gc(`Tried to invoke ctor of ${T} with invalid number of parameters (${ta.length}) - expected (${Object.keys(W.X).toString()}) parameters instead!`);return Da.apply(this,ta)});var da=Object.create(Ja,{constructor:{value:oa}});oa.prototype=
da;var W=new Kd(T,oa,da,U,ya,E,G,Q);if(W.D){var ja;(ja=W.D).xa??(ja.xa=[]);W.D.xa.push(W)}ya=new Td(T,W,!0,!1,!1);ja=new Td(T+"*",W,!1,!1,!1);Ja=new Td(T+" const*",W,!1,!0,!1);vd[f]={pointerType:ja,wc:Ja};Ud(la,oa);return[ya,ja,Ja]})},_embind_register_class_class_function:(f,l,q,y,A,E,F)=>{var G=de(q,y);l=Zc(l);l=ee(l);E=Zd(A,E);qd([],[f],L=>{function Q(){ae(`Cannot call ${T} due to unbound types`,G)}L=L[0];var T=`${L.name}.${l}`;l.startsWith("@@")&&(l=Symbol[l.substring(2)]);var V=L.o.constructor;
void 0===V[l]?(Q.T=q-1,V[l]=Q):(wd(V,l,T),V[l].A[q-1]=Q);qd([],G,U=>{U=ce(T,[U[0],null].concat(U.slice(1)),null,E,F);void 0===V[l].A?(U.T=q-1,V[l]=U):V[l].A[q-1]=U;if(L.o.xa)for(const la of L.o.xa)la.constructor.hasOwnProperty(l)||(la.constructor[l]=U);return[]});return[]})},_embind_register_class_class_property:(f,l,q,y,A,E,F,G)=>{l=Zc(l);E=Zd(A,E);qd([],[f],L=>{L=L[0];var Q=`${L.name}.${l}`,T={get(){ae(`Cannot access ${Q} due to unbound types`,[q])},enumerable:!0,configurable:!0};T.set=G?()=>{ae(`Cannot access ${Q} due to unbound types`,
[q])}:()=>{throw new Gc(`${Q} is a read-only property`);};Object.defineProperty(L.o.constructor,l,T);qd([],[q],V=>{V=V[0];var U={get(){return V.s(E(y))},enumerable:!0};G&&(G=Zd(F,G),U.set=la=>{var oa=[];G(y,V.B(oa,la));kd(oa)});Object.defineProperty(L.o.constructor,l,U);return[]});return[]})},_embind_register_class_constructor:(f,l,q,y,A,E)=>{var F=de(l,q);A=Zd(y,A);qd([],[f],G=>{G=G[0];var L=`constructor ${G.name}`;void 0===G.o.X&&(G.o.X=[]);if(void 0!==G.o.X[l-1])throw new Gc(`Cannot register multiple constructors with identical number of parameters (${l-
1}) for class '${G.name}'! Overload resolution is currently only performed using the parameter count, not actual type info!`);G.o.X[l-1]=()=>{ae(`Cannot construct ${G.name} due to unbound types`,F)};qd([],F,Q=>{Q.splice(1,0,null);G.o.X[l-1]=ce(L,Q,null,A,E);return[]});return[]})},_embind_register_class_function:(f,l,q,y,A,E,F,G)=>{var L=de(q,y);l=Zc(l);l=ee(l);E=Zd(A,E);qd([],[f],Q=>{function T(){ae(`Cannot call ${V} due to unbound types`,L)}Q=Q[0];var V=`${Q.name}.${l}`;l.startsWith("@@")&&(l=Symbol[l.substring(2)]);
G&&Q.o.Jb.push(l);var U=Q.o.O,la=U[l];void 0===la||void 0===la.A&&la.className!==Q.name&&la.T===q-2?(T.T=q-2,T.className=Q.name,U[l]=T):(wd(U,l,V),U[l].A[q-2]=T);qd([],L,oa=>{oa=ce(V,oa,Q,E,F);void 0===U[l].A?(oa.T=q-2,U[l]=oa):U[l].A[q-2]=oa;return[]});return[]})},_embind_register_class_property:(f,l,q,y,A,E,F,G,L,Q)=>{l=Zc(l);A=Zd(y,A);qd([],[f],T=>{T=T[0];var V=`${T.name}.${l}`,U={get(){ae(`Cannot access ${V} due to unbound types`,[q,F])},enumerable:!0,configurable:!0};U.set=L?()=>ae(`Cannot access ${V} due to unbound types`,
[q,F]):()=>{throw new Gc(V+" is a read-only property");};Object.defineProperty(T.o.O,l,U);qd([],L?[q,F]:[q],la=>{var oa=la[0],ya={get(){var da=fe(this,T,V+" getter");return oa.s(A(E,da))},enumerable:!0};if(L){L=Zd(G,L);var Ja=la[1];ya.set=function(da){var W=fe(this,T,V+" setter"),ja=[];L(Q,W,Ja.B(ja,da));kd(ja)}}Object.defineProperty(T.o.O,l,ya);return[]});return[]})},_embind_register_emval:f=>pd(f,he),_embind_register_enum:(f,l,q,y,A)=>{l=Zc(l);A=0===A?"object":1===A?"number":"string";switch(A){case "object":function F(){}F.values=
{};pd(f,{name:l,constructor:F,valueType:A,s:function(G){return this.constructor.values[G]},B:(G,L)=>L.value,J:ie(l,q,y),H:null});Id(l,F);break;case "number":var E={};pd(f,{name:l,cb:E,valueType:A,s:G=>G,B:(G,L)=>L,J:ie(l,q,y),H:null});Id(l,E);delete H[l].T;break;case "string":E={},pd(f,{name:l,Yb:{},Pb:{},cb:E,valueType:A,s:function(G){return this.Pb[G]},B:function(G,L){return this.Yb[L]},J:ie(l,q,y),H:null}),Id(l,E),delete H[l].T}},_embind_register_enum_value:(f,l,q)=>{var y=ed(f,"enum");l=Zc(l);
switch(y.valueType){case "object":f=y.constructor;y=Object.create(y.constructor.prototype,{value:{value:q},constructor:{value:Dc(`${y.name}_${l}`,function(){})}});f.values[q]=y;f[l]=y;break;case "number":y.cb[l]=q;break;case "string":y.Yb[l]=q,y.Pb[q]=l,y.cb[l]=l}},_embind_register_float:(f,l,q)=>{l=Zc(l);pd(f,{name:l,s:y=>y,B:(y,A)=>A,J:je(l,q),H:null})},_embind_register_function:(f,l,q,y,A,E)=>{var F=de(l,q);f=Zc(f);f=ee(f);A=Zd(y,A);Id(f,function(){ae(`Cannot call ${f} due to unbound types`,F)},
l-1);qd([],F,G=>{Ud(f,ce(f,[G[0],null].concat(G.slice(1)),null,A,E),l-1);return[]})},_embind_register_integer:(f,l,q,y,A)=>{l=Zc(l);let E=G=>G;if(0===y){var F=32-8*q;E=G=>G<<F>>>F;A=E(A)}pd(f,{name:l,s:E,B:(G,L)=>L,J:ke(l,q,0!==y),H:null})},_embind_register_memory_view:(f,l,q)=>{function y(E){return new A(Lb.buffer,Zb[E+4>>2],Zb[E>>2])}var A=[Int8Array,Uint8Array,Int16Array,Uint16Array,Int32Array,Uint32Array,Float32Array,Float64Array][l];q=Zc(q);pd(f,{name:q,s:y,J:y},{Rc:!0})},_embind_register_std_string:(f,
l)=>{l=Zc(l);pd(f,{name:l,s(q){var y=Cc(q+4,Zb[q>>2],!0);Ua(q);return y},B(q,y){y instanceof ArrayBuffer&&(y=new Uint8Array(y));var A="string"==typeof y;if(!(A||ArrayBuffer.isView(y)&&1==y.BYTES_PER_ELEMENT))throw new Gc("Cannot pass non-string to std::string");var E=A?Qa(y):y.length;var F=Sa(4+E+1),G=F+4;Zb[F>>2]=E;A?Ta(y,G,E+1):$a.set(y,G);null!==q&&q.push(Ua,F);return F},J:ld,H(q){Ua(q)}})},_embind_register_std_wstring:(f,l,q)=>{q=Zc(q);if(2===l){var y=me;var A=ne;var E=oe}else y=pe,A=qe,E=re;
pd(f,{name:q,s:F=>{var G=y(F+4,Zb[F>>2]*l,!0);Ua(F);return G},B:(F,G)=>{if("string"!=typeof G)throw new Gc(`Cannot pass non-string to C++ string type ${q}`);var L=E(G),Q=Sa(4+L+l);Zb[Q>>2]=L/l;A(G,Q+4,L+l);null!==F&&F.push(Ua,Q);return Q},J:ld,H(F){Ua(F)}})},_embind_register_value_object:(f,l,q,y,A,E)=>{jd[f]={name:Zc(l),ib:Zd(q,y),P:Zd(A,E),wb:[]}},_embind_register_value_object_field:(f,l,q,y,A,E,F,G,L,Q)=>{jd[f].wb.push({Fc:Zc(l),Mc:q,Kc:Zd(y,A),Lc:E,Em:F,Dm:Zd(G,L),Fm:Q})},_embind_register_void:(f,
l)=>{l=Zc(l);pd(f,{Tc:!0,name:l,s:()=>{},B:()=>{}})},_emscripten_throw_longjmp:()=>{throw Infinity;},_emval_array_to_memory_view:(f,l)=>{f=Hc(f);l=Hc(l);f.set(l)},_emval_create_invoker:(f,l,q)=>{var [y,...A]=ue(f,l),E=y.B.bind(y),F=A.map(L=>L.J.bind(L));f--;var G=Array(f);l=`methodCaller<(${A.map(L=>L.name)}) => ${y.name}>`;return te(Dc(l,(L,Q,T,V)=>{for(var U=0,la=0;la<f;++la)G[la]=F[la](V+U),U+=8;switch(q){case 0:var oa=Hc(L).apply(null,G);break;case 2:oa=Reflect.construct(Hc(L),G);break;case 3:oa=
G[0];break;case 1:oa=Hc(L)[we(Q)](...G)}L=[];oa=E(L,oa);L.length&&(Zb[T>>2]=Xc(L));return oa}))},_emval_decref:ge,_emval_get_property:(f,l)=>{f=Hc(f);l=Hc(l);return Xc(f[l])},_emval_incref:f=>{9<f&&(Fc[f+1]+=1)},_emval_invoke:(f,l,q,y,A)=>se[f](l,q,y,A),_emval_new_array:()=>Xc([]),_emval_new_cstring:f=>Xc(we(f)),_emval_new_object:()=>Xc({}),_emval_run_destructors:f=>{var l=Hc(f);kd(l);ge(f)},_emval_set_property:(f,l,q)=>{f=Hc(f);l=Hc(l);q=Hc(q);f[l]=q},_gmtime_js:function(f,l,q){f=new Date(1E3*(l+
2097152>>>0<4194305-!!f?(f>>>0)+4294967296*l:NaN));N[q>>2]=f.getUTCSeconds();N[q+4>>2]=f.getUTCMinutes();N[q+8>>2]=f.getUTCHours();N[q+12>>2]=f.getUTCDate();N[q+16>>2]=f.getUTCMonth();N[q+20>>2]=f.getUTCFullYear()-1900;N[q+24>>2]=f.getUTCDay();N[q+28>>2]=(f.getTime()-Date.UTC(f.getUTCFullYear(),0,1,0,0,0,0))/864E5|0},_localtime_js:function(f,l,q){f=new Date(1E3*(l+2097152>>>0<4194305-!!f?(f>>>0)+4294967296*l:NaN));N[q>>2]=f.getSeconds();N[q+4>>2]=f.getMinutes();N[q+8>>2]=f.getHours();N[q+12>>2]=f.getDate();
N[q+16>>2]=f.getMonth();N[q+20>>2]=f.getFullYear()-1900;N[q+24>>2]=f.getDay();l=f.getFullYear();N[q+28>>2]=(0!==l%4||0===l%100&&0!==l%400?ye:xe)[f.getMonth()]+f.getDate()-1|0;N[q+36>>2]=-(60*f.getTimezoneOffset());l=(new Date(f.getFullYear(),6,1)).getTimezoneOffset();var y=(new Date(f.getFullYear(),0,1)).getTimezoneOffset();N[q+32>>2]=(l!=y&&f.getTimezoneOffset()==Math.min(y,l))|0},_timegm_js:function(f){var l=new Date(Date.UTC(N[f+20>>2]+1900,N[f+16>>2],N[f+12>>2],N[f+8>>2],N[f+4>>2],N[f>>2],0));
N[f+24>>2]=l.getUTCDay();N[f+28>>2]=(l.getTime()-Date.UTC(l.getUTCFullYear(),0,1,0,0,0,0))/864E5|0;f=l.getTime()/1E3;Bf((ic=f,1<=+Math.abs(ic)?0<ic?+Math.floor(ic/4294967296)>>>0:~~+Math.ceil((ic-+(~~ic>>>0))/4294967296)>>>0:0));return f>>>0},_tzset_js:(f,l,q,y)=>{var A=(new Date).getFullYear(),E=(new Date(A,0,1)).getTimezoneOffset();A=(new Date(A,6,1)).getTimezoneOffset();Zb[f>>2]=60*Math.max(E,A);N[l>>2]=Number(E!=A);l=F=>{var G=Math.abs(F);return`UTC${0<=F?"-":"+"}${String(Math.floor(G/60)).padStart(2,
"0")}${String(G%60).padStart(2,"0")}`};f=l(E);l=l(A);A<E?(Ta(f,q,17),Ta(l,y,17)):(Ta(f,y,17),Ta(l,q,17))},beginPixelLocalStorageWEBGL:function(f,l,q){(f=lb[f].C.Oa)&&f.beginPixelLocalStorageWEBGL(new Uint32Array(Ya.buffer,4*q,l))},clock_time_get:function(f,l,q,y){if(!(0<=f&&3>=f))return 28;f=0===f?Date.now():performance.now();f=Math.round(1E6*f);jc=[f>>>0,(ic=f,1<=+Math.abs(ic)?0<ic?+Math.floor(ic/4294967296)>>>0:~~+Math.ceil((ic-+(~~ic>>>0))/4294967296)>>>0:0)];N[y>>2]=jc[0];N[y+4>>2]=jc[1];return 0},
decode_image:function(f,l,q,y,A){var E=H.images;E||(E=new Map,H.images=E);q=new Uint8Array(Ya.buffer,q,y);y=new Uint8Array(y);y.set(q);y=new Blob([y],{type:"image/png"});if(A)A=H.imageBlobs,A||(A=new Map,H.imageBlobs=A),A.set(l,y),H.riveReplayWorkerDecodeImage(f,l,y);else{var F=new Image;E.set(l,F);F.src=URL.createObjectURL(y);F.onload=function(){H._setWebImage(f,F.width,F.height)};F.onerror=function(){H._riveWebImageUndecodable(f)}}},delete_image:function(f){var l=H.images,q=l&&l.get(f);q&&(q.close&&
q.close(),l.delete(f));(l=H.imageBlobs)&&l.delete(f)},emscripten_asm_const_int:(f,l,q)=>{ze.length=0;for(var y;y=$a[l++];){var A=105!=y;A&=112!=y;q+=A&&q%8?4:0;ze.push(112==y?Zb[q>>2]:105==y?N[q>>2]:ac[q>>3]);q+=A?8:4}return of[f](...ze)},emscripten_date_now:()=>Date.now(),emscripten_get_now:()=>performance.now(),emscripten_is_main_browser_thread:()=>!ra,emscripten_resize_heap:f=>{var l=$a.length;f>>>=0;if(2147483648<f)return!1;for(var q=1;4>=q;q*=2){var y=l*(1+.2/q);y=Math.min(y,f+100663296);a:{y=
(Math.min(2147483648,65536*Math.ceil(Math.max(f,y)/65536))-Ya.buffer.byteLength+65535)/65536|0;try{Ya.grow(y);cc();var A=1;break a}catch(E){}A=void 0}if(A)return!0}return!1},emscripten_webgl_enable_extension:(f,l)=>{f=lb[f];l=l?Za($a,l):"";l.startsWith("GL_")&&(l=l.slice(3));"WEBGL_draw_instanced_base_vertex_base_instance"==l&&Ae(Z);"WEBGL_multi_draw_instanced_base_vertex_base_instance"==l&&Be(Z);"WEBGL_multi_draw"==l&&(Z.Xc=Z.getExtension("WEBGL_multi_draw"));"EXT_polygon_offset_clamp"==l&&(Z.Ec=
Z.getExtension("EXT_polygon_offset_clamp"));"EXT_clip_control"==l&&(Z.Dc=Z.getExtension("EXT_clip_control"));"WEBGL_polygon_mode"==l&&(Z.Jm=Z.getExtension("WEBGL_polygon_mode"));return!!f.C.getExtension(l)},emscripten_webgl_get_current_context:()=>kb?kb.handle:0,emscripten_webgl_make_context_current:f=>fb(f)?0:-5,enable_OVR_multiview2:function(f){f=lb[f].C;f.Db=f.getExtension("OVR_multiview2");return!!f.Db},enable_WEBGL_provoking_vertex:function(f){f=lb[f].C;f.Kb=f.getExtension("WEBGL_provoking_vertex");
return!!f.Kb},enable_WEBGL_shader_pixel_local_storage_coherent:function(f){f=lb[f].C;const l=f.getExtension("WEBGL_shader_pixel_local_storage");if(l&&l.isCoherent()){if(5==l.framebufferTexturePixelLocalStorageWEBGL.length)return f.Oa=l,!0;console.warn("WEBGL_shader_pixel_local_storage is advertised, but a deprecated version has been detected. Disabling.")}return!1},endPixelLocalStorageWEBGL:function(f,l,q){(f=lb[f].C.Oa)&&f.endPixelLocalStorageWEBGL(new Uint32Array(Ya.buffer,4*q,l))},environ_get:(f,
l)=>{var q=0,y=0,A;for(A of Ye()){var E=l+q;Zb[f+y>>2]=E;q+=Ta(A,E,Infinity)+1;y+=4}return 0},environ_sizes_get:(f,l)=>{var q=Ye();Zb[f>>2]=q.length;f=0;for(var y of q)f+=Qa(y)+1;Zb[l>>2]=f;return 0},fd_close:()=>52,fd_read:()=>52,fd_seek:function(){return 70},fd_write:(f,l,q,y)=>{for(var A=0,E=0;E<q;E++){var F=Zb[l>>2],G=Zb[l+4>>2];l+=8;for(var L=0;L<G;L++){var Q=f,T=$a[F+L],V=Ze[Q];0===T||10===T?((1===Q?zb:Ab)(Za(V)),V.length=0):V.push(T)}A+=G}Zb[y>>2]=A;return 0},finish_image_decode:function(f,
l){H.finishImageDecode(f,l)},framebufferPixelLocalClearValuefvWEBGL:function(f,l,q,y,A,E){(f=lb[f].C.Oa)&&f.framebufferPixelLocalClearValuefvWEBGL(l,[q,y,A,E])},framebufferTextureMultiviewOVR:function(f,l,q,y,A,E,F){f=lb[f].C;f.Db.framebufferTextureMultiviewOVR(l,q,He[y],A,E,F)},framebufferTexturePixelLocalStorageWEBGL:function(f,l,q,y,A,E){(f=lb[f].C.Oa)&&f.framebufferTexturePixelLocalStorageWEBGL(l,He[q],y,A,E)},glActiveTexture:f=>Z.activeTexture(f),glAttachShader:(f,l)=>{Z.attachShader(Fe[f],Ie[l])},
glBindAttribLocation:(f,l,q)=>{Z.bindAttribLocation(Fe[f],l,q?Za($a,q):"")},glBindBuffer:(f,l)=>{35051==f?Z.Wa=l:35052==f&&(Z.Y=l);Z.bindBuffer(f,Ee[l])},glBindBufferRange:(f,l,q,y,A)=>{Z.bindBufferRange(f,l,Ee[q],y,A)},glBindFramebuffer:(f,l)=>{Z.bindFramebuffer(f,qb[l])},glBindRenderbuffer:(f,l)=>{Z.bindRenderbuffer(f,Ge[l])},glBindSampler:(f,l)=>{Z.bindSampler(f,Ke[l])},glBindTexture:(f,l)=>{Z.bindTexture(f,He[l])},glBindVertexArray:f=>{Z.bindVertexArray(Je[f])},glBlendColor:(f,l,q,y)=>Z.blendColor(f,
l,q,y),glBlendEquation:f=>Z.blendEquation(f),glBlendEquationSeparate:(f,l)=>Z.blendEquationSeparate(f,l),glBlendFunc:(f,l)=>Z.blendFunc(f,l),glBlendFuncSeparate:(f,l,q,y)=>Z.blendFuncSeparate(f,l,q,y),glBlitFramebuffer:(f,l,q,y,A,E,F,G,L,Q)=>Z.blitFramebuffer(f,l,q,y,A,E,F,G,L,Q),glBufferData:(f,l,q,y)=>{q&&l?Z.bufferData(f,$a,y,q,l):Z.bufferData(f,l,y)},glBufferSubData:(f,l,q,y)=>{q&&Z.bufferSubData(f,l,$a,y,q)},glCheckFramebufferStatus:f=>Z.checkFramebufferStatus(f),glClear:f=>Z.clear(f),glClearBufferfi:(f,
l,q,y)=>Z.clearBufferfi(f,l,q,y),glClearBufferfv:(f,l,q)=>{Z.clearBufferfv(f,l,$b,q>>2)},glClearBufferiv:(f,l,q)=>{Z.clearBufferiv(f,l,N,q>>2)},glClearBufferuiv:(f,l,q)=>{Z.clearBufferuiv(f,l,Zb,q>>2)},glClearColor:(f,l,q,y)=>Z.clearColor(f,l,q,y),glClearDepthf:f=>Z.clearDepth(f),glClearStencil:f=>Z.clearStencil(f),glClientWaitSync:(f,l,q,y)=>Z.clientWaitSync(Le[f],l,(q>>>0)+4294967296*y),glColorMask:(f,l,q,y)=>{Z.colorMask(!!f,!!l,!!q,!!y)},glCompileShader:f=>{Z.compileShader(Ie[f])},glCompressedTexSubImage2D:(f,
l,q,y,A,E,F,G,L)=>{Z.Y||!G?Z.compressedTexSubImage2D(f,l,q,y,A,E,F,G,L):Z.compressedTexSubImage2D(f,l,q,y,A,E,F,$a,L,G)},glCompressedTexSubImage3D:(f,l,q,y,A,E,F,G,L,Q,T)=>{Z.Y?Z.compressedTexSubImage3D(f,l,q,y,A,E,F,G,L,Q,T):Z.compressedTexSubImage3D(f,l,q,y,A,E,F,G,L,$a,T,Q)},glCreateProgram:()=>{var f=rb(Fe),l=Z.createProgram();l.name=f;l.Ma=l.Ka=l.La=0;l.nb=1;Fe[f]=l;return f},glCreateShader:f=>{var l=rb(Ie);Ie[l]=Z.createShader(f);return l},glCullFace:f=>Z.cullFace(f),glDeleteBuffers:(f,l)=>
{for(var q=0;q<f;q++){var y=N[l+4*q>>2],A=Ee[y];A&&(Z.deleteBuffer(A),A.name=0,Ee[y]=null,y==Z.Wa&&(Z.Wa=0),y==Z.Y&&(Z.Y=0))}},glDeleteFramebuffers:(f,l)=>{for(var q=0;q<f;++q){var y=N[l+4*q>>2],A=qb[y];A&&(Z.deleteFramebuffer(A),A.name=0,qb[y]=null)}},glDeleteProgram:f=>{if(f){var l=Fe[f];l?(Z.deleteProgram(l),l.name=0,Fe[f]=null):Ue||=1281}},glDeleteRenderbuffers:(f,l)=>{for(var q=0;q<f;q++){var y=N[l+4*q>>2],A=Ge[y];A&&(Z.deleteRenderbuffer(A),A.name=0,Ge[y]=null)}},glDeleteSamplers:(f,l)=>{for(var q=
0;q<f;q++){var y=N[l+4*q>>2],A=Ke[y];A&&(Z.deleteSampler(A),A.name=0,Ke[y]=null)}},glDeleteShader:f=>{if(f){var l=Ie[f];l?(Z.deleteShader(l),Ie[f]=null):Ue||=1281}},glDeleteSync:f=>{if(f){var l=Le[f];l?(Z.deleteSync(l),l.name=0,Le[f]=null):Ue||=1281}},glDeleteTextures:(f,l)=>{for(var q=0;q<f;q++){var y=N[l+4*q>>2],A=He[y];A&&(Z.deleteTexture(A),A.name=0,He[y]=null)}},glDeleteVertexArrays:(f,l)=>{for(var q=0;q<f;q++){var y=N[l+4*q>>2];Z.deleteVertexArray(Je[y]);Je[y]=null}},glDepthFunc:f=>Z.depthFunc(f),
glDepthMask:f=>{Z.depthMask(!!f)},glDepthRangef:(f,l)=>Z.depthRange(f,l),glDisable:f=>Z.disable(f),glDisableVertexAttribArray:f=>{Z.disableVertexAttribArray(f)},glDrawArrays:(f,l,q)=>{Z.drawArrays(f,l,q)},glDrawArraysInstanced:(f,l,q,y)=>{Z.drawArraysInstanced(f,l,q,y)},glDrawBuffers:(f,l)=>{for(var q=$e[f],y=0;y<f;y++)q[y]=N[l+4*y>>2];Z.drawBuffers(q)},glDrawElements:(f,l,q,y)=>{Z.drawElements(f,l,q,y)},glDrawElementsInstanced:(f,l,q,y,A)=>{Z.drawElementsInstanced(f,l,q,y,A)},glEnable:f=>Z.enable(f),
glEnableVertexAttribArray:f=>{Z.enableVertexAttribArray(f)},glFenceSync:(f,l)=>(f=Z.fenceSync(f,l))?(l=rb(Le),f.name=l,Le[l]=f,l):0,glFlush:()=>Z.flush(),glFramebufferRenderbuffer:(f,l,q,y)=>{Z.framebufferRenderbuffer(f,l,q,Ge[y])},glFramebufferTexture2D:(f,l,q,y,A)=>{Z.framebufferTexture2D(f,l,q,He[y],A)},glFramebufferTextureLayer:(f,l,q,y,A)=>{Z.framebufferTextureLayer(f,l,He[q],y,A)},glFrontFace:f=>Z.frontFace(f),glGenBuffers:(f,l)=>{Ve(f,l,"createBuffer",Ee)},glGenFramebuffers:(f,l)=>{Ve(f,l,
"createFramebuffer",qb)},glGenRenderbuffers:(f,l)=>{Ve(f,l,"createRenderbuffer",Ge)},glGenSamplers:(f,l)=>{Ve(f,l,"createSampler",Ke)},glGenTextures:(f,l)=>{Ve(f,l,"createTexture",He)},glGenVertexArrays:(f,l)=>{Ve(f,l,"createVertexArray",Je)},glGenerateMipmap:f=>Z.generateMipmap(f),glGetActiveUniform:(f,l,q,y,A,E,F)=>{f=Fe[f];if(l=Z.getActiveUniform(f,l))q=F&&Ta(l.name,F,q),y&&(N[y>>2]=q),A&&(N[A>>2]=l.size),E&&(N[E>>2]=l.type)},glGetBufferSubData:(f,l,q,y)=>{y?q&&Z.getBufferSubData(f,l,$a,y,q):Ue||=
1281},glGetFloatv:(f,l)=>bf(f,l,2),glGetFramebufferAttachmentParameteriv:(f,l,q,y)=>{f=Z.getFramebufferAttachmentParameter(f,l,q);if(f instanceof WebGLRenderbuffer||f instanceof WebGLTexture)f=f.name|0;N[y>>2]=f},glGetIntegerv:(f,l)=>bf(f,l,0),glGetProgramInfoLog:(f,l,q,y)=>{f=Z.getProgramInfoLog(Fe[f]);null===f&&(f="(unknown error)");l=0<l&&y?Ta(f,y,l):0;q&&(N[q>>2]=l)},glGetProgramiv:(f,l,q)=>{if(q)if(f>=De)Ue||=1281;else if(f=Fe[f],35716==l)f=Z.getProgramInfoLog(f),null===f&&(f="(unknown error)"),
N[q>>2]=f.length+1;else if(35719==l){if(!f.Ma){var y=Z.getProgramParameter(f,35718);for(l=0;l<y;++l)f.Ma=Math.max(f.Ma,Z.getActiveUniform(f,l).name.length+1)}N[q>>2]=f.Ma}else if(35722==l){if(!f.Ka)for(y=Z.getProgramParameter(f,35721),l=0;l<y;++l)f.Ka=Math.max(f.Ka,Z.getActiveAttrib(f,l).name.length+1);N[q>>2]=f.Ka}else if(35381==l){if(!f.La)for(y=Z.getProgramParameter(f,35382),l=0;l<y;++l)f.La=Math.max(f.La,Z.getActiveUniformBlockName(f,l).length+1);N[q>>2]=f.La}else N[q>>2]=Z.getProgramParameter(f,
l);else Ue||=1281},glGetShaderInfoLog:(f,l,q,y)=>{f=Z.getShaderInfoLog(Ie[f]);null===f&&(f="(unknown error)");l=0<l&&y?Ta(f,y,l):0;q&&(N[q>>2]=l)},glGetShaderSource:(f,l,q,y)=>{if(f=Z.getShaderSource(Ie[f]))l=0<l&&y?Ta(f,y,l):0,q&&(N[q>>2]=l)},glGetShaderiv:(f,l,q)=>{q?35716==l?(f=Z.getShaderInfoLog(Ie[f]),null===f&&(f="(unknown error)"),N[q>>2]=f?f.length+1:0):35720==l?(f=Z.getShaderSource(Ie[f]),N[q>>2]=f?f.length+1:0):N[q>>2]=Z.getShaderParameter(Ie[f],l):Ue||=1281},glGetString:f=>{var l=Me[f];
if(!l){switch(f){case 7939:l=cf(af().join(" "));break;case 7936:case 7937:case 37445:case 37446:(l=Z.getParameter(f))||(Ue||=1280);l=l?cf(l):0;break;case 7938:l=cf(`OpenGL ES 3.0 (${Z.getParameter(7938)})`);break;case 35724:l=Z.getParameter(35724);var q=l.match(/^WebGL GLSL ES ([0-9]\.[0-9][0-9]?)(?:$| .*)/);null!==q&&(3==q[1].length&&(q[1]+="0"),l=`OpenGL ES GLSL ES ${q[1]} (${l})`);l=cf(l);break;default:Ue||=1280}Me[f]=l}return l},glGetStringi:(f,l)=>{if(2>kb.version)return Ue||=1282,0;var q=Ne[f];
if(q)return 0>l||l>=q.length?(Ue||=1281,0):q[l];switch(f){case 7939:return q=af().map(cf),q=Ne[f]=q,0>l||l>=q.length?(Ue||=1281,0):q[l];default:return Ue||=1280,0}},glGetUniformBlockIndex:(f,l)=>Z.getUniformBlockIndex(Fe[f],l?Za($a,l):""),glGetUniformLocation:(f,l)=>{l=l?Za($a,l):"";if(f=Fe[f]){ef(f);var q=f.ua,y=0,A=l,E=df(l);0<E&&(y=parseInt(l.slice(E+1))>>>0,A=l.slice(0,E));if((A=f.Wb[A])&&y<A[0]&&(y+=A[1],q[y]=q[y]||Z.getUniformLocation(f,l)))return y}else Ue||=1281;return-1},glGetUniformiv:(f,
l,q)=>{if(q)if(f=Fe[f],ef(f),l=Z.getUniform(f,ff(l)),"number"==typeof l||"boolean"==typeof l)N[q>>2]=l;else for(f=0;f<l.length;f++)N[q+4*f>>2]=l[f];else Ue||=1281},glInvalidateFramebuffer:(f,l,q)=>{for(var y=$e[l],A=0;A<l;A++)y[A]=N[q+4*A>>2];Z.invalidateFramebuffer(f,y)},glIsEnabled:f=>Z.isEnabled(f),glLinkProgram:f=>{f=Fe[f];Z.linkProgram(f);f.ua=0;f.Wb={}},glPixelStorei:(f,l)=>{3317==f?Se=l:3314==f&&(Te=l);Z.pixelStorei(f,l)},glPolygonOffset:(f,l)=>Z.polygonOffset(f,l),glReadBuffer:f=>Z.readBuffer(f),
glReadPixels:(f,l,q,y,A,E,F)=>{if(Z.Wa)Z.readPixels(f,l,q,y,A,E,F);else{var G=gf(E);F>>>=31-Math.clz32(G.BYTES_PER_ELEMENT);Z.readPixels(f,l,q,y,A,E,G,F)}},glRenderbufferStorage:(f,l,q,y)=>Z.renderbufferStorage(f,l,q,y),glRenderbufferStorageMultisample:(f,l,q,y,A)=>Z.renderbufferStorageMultisample(f,l,q,y,A),glSamplerParameterf:(f,l,q)=>{Z.samplerParameterf(Ke[f],l,q)},glSamplerParameteri:(f,l,q)=>{Z.samplerParameteri(Ke[f],l,q)},glScissor:(f,l,q,y)=>Z.scissor(f,l,q,y),glShaderSource:(f,l,q,y)=>{for(var A=
"",E=0;E<l;++E)A+=Cc(Zb[q+4*E>>2],y?Zb[y+4*E>>2]:void 0);Z.shaderSource(Ie[f],A)},glStencilFunc:(f,l,q)=>Z.stencilFunc(f,l,q),glStencilFuncSeparate:(f,l,q,y)=>Z.stencilFuncSeparate(f,l,q,y),glStencilMask:f=>Z.stencilMask(f),glStencilMaskSeparate:(f,l)=>Z.stencilMaskSeparate(f,l),glStencilOp:(f,l,q)=>Z.stencilOp(f,l,q),glStencilOpSeparate:(f,l,q,y)=>Z.stencilOpSeparate(f,l,q,y),glTexImage2D:(f,l,q,y,A,E,F,G,L)=>{if(Z.Y)Z.texImage2D(f,l,q,y,A,E,F,G,L);else if(L){var Q=gf(G);L>>>=31-Math.clz32(Q.BYTES_PER_ELEMENT);
Z.texImage2D(f,l,q,y,A,E,F,G,Q,L)}else Q=L?hf(G,F,y,A,L):null,Z.texImage2D(f,l,q,y,A,E,F,G,Q)},glTexParameteri:(f,l,q)=>Z.texParameteri(f,l,q),glTexStorage2D:(f,l,q,y,A)=>Z.texStorage2D(f,l,q,y,A),glTexStorage3D:(f,l,q,y,A,E)=>Z.texStorage3D(f,l,q,y,A,E),glTexSubImage2D:(f,l,q,y,A,E,F,G,L)=>{if(Z.Y)Z.texSubImage2D(f,l,q,y,A,E,F,G,L);else if(L){var Q=gf(G);Z.texSubImage2D(f,l,q,y,A,E,F,G,Q,L>>>31-Math.clz32(Q.BYTES_PER_ELEMENT))}else L=L?hf(G,F,A,E,L):null,Z.texSubImage2D(f,l,q,y,A,E,F,G,L)},glTexSubImage3D:(f,
l,q,y,A,E,F,G,L,Q,T)=>{if(Z.Y)Z.texSubImage3D(f,l,q,y,A,E,F,G,L,Q,T);else if(T){var V=gf(Q);Z.texSubImage3D(f,l,q,y,A,E,F,G,L,Q,V,T>>>31-Math.clz32(V.BYTES_PER_ELEMENT))}else Z.texSubImage3D(f,l,q,y,A,E,F,G,L,Q,null)},glUniform1i:(f,l)=>{Z.uniform1i(ff(f),l)},glUniformBlockBinding:(f,l,q)=>{f=Fe[f];Z.uniformBlockBinding(f,l,q)},glUseProgram:f=>{f=Fe[f];Z.useProgram(f);Z.yc=f},glVertexAttribDivisor:(f,l)=>{Z.vertexAttribDivisor(f,l)},glVertexAttribIPointer:(f,l,q,y,A)=>{Z.vertexAttribIPointer(f,l,
q,y,A)},glVertexAttribPointer:(f,l,q,y,A,E)=>{Z.vertexAttribPointer(f,l,q,!!y,A,E)},glViewport:(f,l,q,y)=>Z.viewport(f,l,q,y),invoke_vii:Cf,isWindowsBrowser:function(){return-1<navigator.platform.indexOf("Win")},provokingVertexWEBGL:function(f,l){(f=lb[f].C.Kb)&&f.provokingVertexWEBGL(l)},riveWebAttachRunner:function(f){const l=H.riveScripting;if(!l)return 0;const q=(y,A)=>{y=cf(y);A(y);Ua(y)};l.mc({exports:H,Pc:y=>{y=Zb[(wf()>>2)+y];return 0===y?void 0:Wd.get(y)},Z:()=>$a,yb:()=>ac,ta:zc,Pa:kf,sa:xc,
gb:Sa,fa:Ua,wa:y=>y?Za($a,y):"",ac:(y,A,E)=>Ta(y,A,E),memory:()=>Ya,fd:(y,A,E)=>q(E,F=>H._rive_web_processor_event(y,A,F)),eb:(y,A)=>q(A,E=>uf(y,E)),Uc:(y,A)=>q(A,E=>tf(y,E)),Vc:y=>{y=vf(y);return 0===y?null:y?Za($a,y):""},ad:f});return 1},riveWebAudioRefusal:function(){const f=H.riveScripting.audioRefusal();return null===f?0:cf(f)},riveWebCall:function(f,l,q,y,A,E,F){return H.riveScripting.call(f,l,q,y,A,E,F)},riveWebHasExport:function(f,l){return H.riveScripting.Nc(f,l)},riveWebJobRun:function(f,
l,q,y,A,E,F,G,L,Q){f=H.riveScripting.runJob(f,l,()=>$a.slice(q,q+y),A,$a.slice(E,E+F),()=>Atomics.load(N,G>>2),L);if(!f.ok)return cf(f.error);Q=sf(Q,f.output.length);$a.set(f.output,Q);return 0},riveWebMemoryPages:function(f){return H.riveScripting.bd(f)},riveWebPreparing:function(f){return H.riveScripting.ba(f)},riveWebRaise:function(f,l){H.riveScripting.hd(f,l)},riveWebReadMemory:function(f,l,q,y){return H.riveScripting.read(f,l>>>0,q,y>>>0)},riveWebRegister:function(f,l,q){H.riveScripting.register(f,
$a.subarray(l,l+q))},riveWebRelease:function(f){H.riveScripting?.release(f)},riveWebStart:function(f){f=H.riveScripting.start(f);return null===f?0:cf(f)},riveWebStringLength:function(f,l){return H.riveScripting.Im(f,l>>>0)},riveWebTimeOrigin:function(){return performance.timeOrigin},riveWebWorkerCollect:function(f){f=H.riveScripting.workerCollect(f);return null===f?0:cf(f)},riveWebWorkerEnd:function(f){H.riveScripting.workerEnd(f)},riveWebWorkerStart:function(f,l,q,y,A,E,F,G,L,Q){let T=!1;l=H.riveScripting.workerStart(l,
q,()=>$a.slice(y,y+A),E,$a.slice(F,F+G),{wait:(V,U,la)=>xf(f,V,U,la),finished:(V,U)=>{if(!T){T=!0;if(V){const la=sf(L,U.length);$a.set(U,la)}yf(f,V)}},Hm:()=>zf(f)});if(!l.ok)return cf(l.error);Zb[Q>>2]=l.id;return 0},riveWebWorkerWake:function(f,l,q){f=H.riveScripting.workerWake(f,l,q);return null===f?0:cf(f)},riveWebWriteMemory:function(f,l,q,y){return H.riveScripting.write(f,l>>>0,q,y>>>0)},rive_script_cloud_forget_device:function(f,l){var q=H.scriptCloud;q&&"undefined"!==typeof document&&q.forgetDevice(f?
Za($a,f):"",l?Za($a,l):"")},rive_script_cloud_home:function(f,l,q){var y=H.scriptCloud;y&&y.homeChanged(f?Za($a,f):"",l?Za($a,l):"",q?Za($a,q):"")},rive_script_cloud_sign:function(f,l,q,y){var A=H.scriptCloud;if(!A)return 0;A.sign(f,l?Za($a,l):"",q?Za($a,q):"",y?Za($a,y):"");return 1},rive_script_cloud_sign_in:function(f,l,q,y,A){var E=H.scriptCloud;if(!E||"undefined"===typeof document)return 0;E.signIn(f,l?Za($a,l):"",q?Za($a,q):"",y?Za($a,y):"",A?Za($a,A):"");return 1},rive_script_fetch_abort:function(f){var l=
H.scriptFetch;l&&l.abort(f)},rive_script_fetch_resume:function(f){var l=H.scriptFetch;l&&l.resume(f)},rive_script_fetch_start:function(f,l,q,y,A,E,F,G,L,Q){var T=H.scriptFetch;if(!T||"function"!==typeof fetch)return 0;var V=new Uint32Array(Ya.buffer,y,2*A);y=[];for(var U=0;U<A;U++)y.push([Cc(V[2*U]),Cc(V[2*U+1])]);A=0===F?null:(new Uint8Array(Ya.buffer,E,F)).slice().buffer;T.start(f,l?Za($a,l):"",q?Za($a,q):"",y,A,G,L>>>0,0!==Q);return 1},rive_script_rtc_answer:function(f,l){H.scriptRtc.answer(f,
l?Za($a,l):"")},rive_script_rtc_available:function(){var f=H.scriptRtc;return f&&f.available()?1:0},rive_script_rtc_close:function(f){H.scriptRtc.close(f)},rive_script_rtc_open:function(f,l){return H.scriptRtc.open(f,l)?1:0},rive_script_rtc_send:function(f,l,q,y){H.scriptRtc.send(f,(new Uint8Array(Ya.buffer,l,q)).slice(),y)},rive_script_socket_buffered:function(f){return H.scriptSocket.buffered(f)>>>0},rive_script_socket_close:function(f,l){H.scriptSocket.close(f,l)},rive_script_socket_open:function(f,
l,q){var y=H.scriptSocket;return y&&y.open(f,l?Za($a,l):"",q)?1:0},rive_script_socket_send:function(f,l,q){H.scriptSocket.send(f,(new Uint8Array(Ya.buffer,l,q)).slice())},upload_image:function(f,l){var q=H.images;q&&(l=q.get(l))&&(f=lb[f].C,f.pixelStorei(f.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),f.texImage2D(f.TEXTURE_2D,0,f.RGBA,f.RGBA,f.UNSIGNED_BYTE,l),f.pixelStorei(f.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1))},wasm_start_image_decode:function(f,l,q){l=new Uint8Array(Ya.buffer,l,q);var y=new Uint8Array(q);
y.set(l);Promise.resolve().then(function(){return createImageBitmap(new Blob([y]))}).then(function(A){var E=(new OffscreenCanvas(A.width,A.height)).getContext("2d");E.drawImage(A,0,0);E=E.getImageData(0,0,A.width,A.height);var F=E.data.length,G=pf(F);G?((new Uint8Array(Ya.buffer,G,F)).set(E.data),qf(f,A.width,A.height,G,F)):rf(f)}).catch(function(){rf(f)})}};function Cf(f,l,q){var y=yc();try{Wd.get(f)(l,q)}catch(A){wc(y);if(A!==A+0)throw A;Af(1,0)}}var Ef;
Ef=await (async function(){function f(q){q=Ef=q.exports;Ua=q.free;Sa=q.malloc;H._setWebImage=q.setWebImage;H._riveWebImageUndecodable=q.riveWebImageUndecodable;H._riveScriptFetchRespond=q.riveScriptFetchRespond;H._riveScriptFetchReceive=q.riveScriptFetchReceive;H._riveScriptFetchFinish=q.riveScriptFetchFinish;H._riveScriptFetchFail=q.riveScriptFetchFail;H._riveScriptFetchSetLimits=q.riveScriptFetchSetLimits;H._riveScriptCloudSignInFailed=q.riveScriptCloudSignInFailed;H._riveScriptCloudSet=
q.riveScriptCloudSet;H._riveScriptCloudAdd=q.riveScriptCloudAdd;H._riveScriptCloudRefusal=q.riveScriptCloudRefusal;H._riveScriptCloudSigned=q.riveScriptCloudSigned;H._riveScriptFetchSetGeneral=q.riveScriptFetchSetGeneral;H._riveScriptFetchSetEnabled=q.riveScriptFetchSetEnabled;H._riveScriptRtcOffer=q.riveScriptRtcOffer;H._riveScriptRtcOpened=q.riveScriptRtcOpened;H._riveScriptRtcMessage=q.riveScriptRtcMessage;H._riveScriptRtcClosed=q.riveScriptRtcClosed;H._riveScriptSocketOpened=q.riveScriptSocketOpened;
H._riveScriptSocketMessage=q.riveScriptSocketMessage;H._riveScriptSocketClosed=q.riveScriptSocketClosed;cd=q.__getTypeName;pf=H._wasm_image_decode_alloc=q.wasm_image_decode_alloc;qf=H._wasm_image_decode_complete=q.wasm_image_decode_complete;rf=H._wasm_image_decode_error=q.wasm_image_decode_error;H._rive_web_vm_module_export=q.rive_web_vm_module_export;H._rive_web_vm_frame_boundary=q.rive_web_vm_frame_boundary;sf=H._rive_web_job_output=q.rive_web_job_output;tf=H._rive_web_lane_fail=q.rive_web_lane_fail;
uf=H._rive_web_lane_log=q.rive_web_lane_log;vf=H._rive_web_lane_fuel=q.rive_web_lane_fuel;H._rive_web_vm_booting=q.rive_web_vm_booting;H._rive_web_vm_start_fuel=q.rive_web_vm_start_fuel;H._rive_web_vm_start_refusal=q.rive_web_vm_start_refusal;wf=H._rive_web_calls=q.rive_web_calls;xf=H._rive_web_worker_wait=q.rive_web_worker_wait;yf=H._rive_web_worker_finished=q.rive_web_worker_finished;zf=H._rive_web_worker_stopping=q.rive_web_worker_stopping;lf=H._ma_device__on_notification_unlocked=q.ma_device__on_notification_unlocked;
H._ma_malloc_emscripten=q.ma_malloc_emscripten;H._ma_free_emscripten=q.ma_free_emscripten;mf=H._ma_device_process_pcm_frames_capture__webaudio=q.ma_device_process_pcm_frames_capture__webaudio;nf=H._ma_device_process_pcm_frames_playback__webaudio=q.ma_device_process_pcm_frames_playback__webaudio;Af=q.setThrew;Bf=q._emscripten_tempret_set;wc=q._emscripten_stack_restore;jf=q._emscripten_stack_alloc;yc=q.emscripten_stack_get_current;Vd.vij=q.dynCall_vij;Vd.iij=q.dynCall_iij;Vd.ji=q.dynCall_ji;Vd.iijii=
q.dynCall_iijii;Vd.iiiji=q.dynCall_iiiji;Vd.iiji=q.dynCall_iiji;Vd.jii=q.dynCall_jii;Vd.vijj=q.dynCall_vijj;Vd.jiji=q.dynCall_jiji;Ya=q.memory;Wd=q.__indirect_function_table;cc();return Ef}var l={env:Df,wasi_snapshot_preview1:Df};if(H.instantiateWasm)return new Promise(q=>{H.instantiateWasm(l,(y,A)=>{q(f(y,A))})});ec??=H.locateFile?H.locateFile("webgl2_advanced.wasm",tb):tb+"webgl2_advanced.wasm";return f((await hc(l)).instance)}());
(function(){function f(){H.calledRun=!0;if(!Ib){bc=!0;Ef.__wasm_call_ctors();Jb?.(H);H.onRuntimeInitialized?.();if(H.postRun)for("function"==typeof H.postRun&&(H.postRun=[H.postRun]);H.postRun.length;){var l=H.postRun.shift();tc.push(l)}kc(tc)}}if(H.preRun)for("function"==typeof H.preRun&&(H.preRun=[H.preRun]);H.preRun.length;)vc();kc(uc);H.setStatus?(H.setStatus("Running..."),setTimeout(()=>{setTimeout(()=>H.setStatus(""),1);f()},1)):f()})();bc?moduleRtn=H:moduleRtn=new Promise((f,l)=>{Jb=f;Kb=l});
;return moduleRtn}})();
/* harmony default export */ const __WEBPACK_DEFAULT_EXPORT__ = (Rive);


/***/ }),
/* 7 */
/***/ (() => {

/* (ignored) */

/***/ }),
/* 8 */
/***/ ((module) => {

"use strict";
module.exports = /*#__PURE__*/JSON.parse('{"name":"@rive-app/webgl2","version":"2.61.0","description":"Rive web runtime with the WebGL2 renderer. Rive is an agent-native 2D and 3D engine for games, apps, and interactive UI.","main":"rive.js","homepage":"https://rive.app","repository":{"type":"git","url":"https://github.com/rive-app/rive-wasm/tree/master/js"},"keywords":["rive","animation","interactive","ui","game-engine","graphics"],"author":"Rive","contributors":["Luigi Rosso <luigi@rive.app> (https://rive.app)","Maxwell Talbot <max@rive.app> (https://rive.app)","Arthur Vivian <arthur@rive.app> (https://rive.app)","Umberto Sonnino <umberto@rive.app> (https://rive.app)","Matthew Sullivan <matt.j.sullivan@gmail.com> (mailto:matt.j.sullivan@gmail.com)","Chris Dalton <chris@rive.app> (https://rive.app)"],"license":"MIT","files":["rive.js","rive.wasm","rive_fallback.wasm","rive.js.map","rive.d.ts","rive_advanced.mjs.d.ts","runtimeLoader.d.ts","xr.d.ts","utils","semantics"],"typings":"rive.d.ts","dependencies":{},"browser":{"fs":false,"path":false}}');

/***/ }),
/* 9 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AccessibilityOverlay: () => (/* reexport safe */ _accessibilityOverlay__WEBPACK_IMPORTED_MODULE_1__.AccessibilityOverlay),
/* harmony export */   CHECK_STATE_MASK: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.CHECK_STATE_MASK),
/* harmony export */   CHECK_STATE_OFFSET: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.CHECK_STATE_OFFSET),
/* harmony export */   SemanticActionType: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.SemanticActionType),
/* harmony export */   SemanticCheckState: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.SemanticCheckState),
/* harmony export */   SemanticMode: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.SemanticMode),
/* harmony export */   SemanticRole: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole),
/* harmony export */   SemanticState: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState),
/* harmony export */   SemanticTrait: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait),
/* harmony export */   SemanticTreeModel: () => (/* reexport safe */ _semanticTreeModel__WEBPACK_IMPORTED_MODULE_0__.SemanticTreeModel),
/* harmony export */   checkStateOf: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.checkStateOf),
/* harmony export */   hasState: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.hasState),
/* harmony export */   hasTrait: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.hasTrait),
/* harmony export */   roleName: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.roleName),
/* harmony export */   stateNames: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.stateNames),
/* harmony export */   traitNames: () => (/* reexport safe */ _types__WEBPACK_IMPORTED_MODULE_2__.traitNames)
/* harmony export */ });
/* harmony import */ var _semanticTreeModel__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(10);
/* harmony import */ var _accessibilityOverlay__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(12);
/* harmony import */ var _types__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(11);





/***/ }),
/* 10 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   SemanticTreeModel: () => (/* binding */ SemanticTreeModel)
/* harmony export */ });
/* harmony import */ var _types__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(11);

/**
 * Maintains an in-memory semantic tree built from incremental
 * {@link SemanticsDiff} updates received each frame from the WASM runtime.
 *
 * Processing order within {@link applyDiff} follows the contract defined in
 * `semantic_snapshot.hpp`: removed → added → moved → childrenUpdated →
 * updatedSemantic → updatedGeometry.
 */
class SemanticTreeModel {
    constructor() {
        this._nodesById = new Map();
        this._roots = [];
        this._semanticVersion = 0;
        this._geometryVersion = 0;
        this._geometryChangedIds = new Set();
        this._semanticChangedIds = new Set();
        this._debug = false;
    }
    get nodeCount() {
        return this._nodesById.size;
    }
    /** Bumped when semantic content or tree structure changes. */
    get semanticVersion() {
        return this._semanticVersion;
    }
    /** Bumped when node bounds change without a semantic/structural change. */
    get geometryVersion() {
        return this._geometryVersion;
    }
    /** Node IDs whose bounds changed in the most recent {@link applyDiff}. */
    get geometryChangedIds() {
        return this._geometryChangedIds;
    }
    /**
     * Node IDs whose semantic fields (role/label/value/hint/flags/headingLevel)
     * changed in the most recent {@link applyDiff}. Structural changes (moves,
     * child reorders, removals) bump {@link semanticVersion} but don't mark
     * nodes here — element attributes don't depend on tree position.
     */
    get semanticChangedIds() {
        return this._semanticChangedIds;
    }
    /** Root node IDs in sibling order. */
    get roots() {
        return this._roots;
    }
    /** Look up a node by its ID, or undefined if not in the tree. */
    nodeById(id) {
        return this._nodesById.get(id);
    }
    /** The node with SemanticState.Focused, or undefined. */
    focusedNode() {
        // Manual iteration: runs every frame and must stop at the first hit (the
        // TS target forbids for-of over Map iterators).
        const it = this._nodesById.values();
        for (let r = it.next(); !r.done; r = it.next()) {
            if ((0,_types__WEBPACK_IMPORTED_MODULE_0__.hasState)(r.value.stateFlags, _types__WEBPACK_IMPORTED_MODULE_0__.SemanticState.Focused))
                return r.value;
        }
        return;
    }
    /** Current index of a node among its siblings (or roots), or -1 if absent. */
    siblingIndexOf(id) {
        const node = this._nodesById.get(id);
        if (!node)
            return -1;
        if (node.parentId < 0)
            return this._roots.indexOf(id);
        const parent = this._nodesById.get(node.parentId);
        return parent ? parent.children.indexOf(id) : -1;
    }
    /** Detach a node from its current parent (or from roots). */
    detach(id) {
        const node = this._nodesById.get(id);
        if (!node)
            return;
        if (node.parentId < 0) {
            const idx = this._roots.indexOf(id);
            if (idx !== -1)
                this._roots.splice(idx, 1);
        }
        else {
            const parent = this._nodesById.get(node.parentId);
            if (parent) {
                const idx = parent.children.indexOf(id);
                if (idx !== -1)
                    parent.children.splice(idx, 1);
            }
        }
    }
    /** Attach a node under a parent at a given sibling index (or as root). */
    attach(id, parentId, siblingIndex) {
        const node = this._nodesById.get(id);
        if (!node)
            return;
        if (parentId < 0) {
            node.parentId = -1;
            const idx = clamp(siblingIndex, 0, this._roots.length);
            this._roots.splice(idx, 0, id);
        }
        else {
            const parent = this._nodesById.get(parentId);
            if (!parent) {
                node.parentId = -1;
                this._roots.push(id);
            }
            else {
                node.parentId = parentId;
                const idx = clamp(siblingIndex, 0, parent.children.length);
                parent.children.splice(idx, 0, id);
            }
        }
    }
    /** Recursively remove a node and all descendants. */
    removeSubtree(id) {
        const node = this._nodesById.get(id);
        if (!node)
            return;
        // Copy children array — we're mutating during traversal
        const kids = [...node.children];
        for (const child of kids) {
            this.removeSubtree(child);
        }
        this.detach(id);
        this._nodesById.delete(id);
    }
    /**
     * Apply an incremental diff to the tree. Bumps version counters and notifies
     * listeners only when the tree actually changed.
     *
     * No-op diffs (field values identical to current model) do not bump
     * versions — the native side guards against emitting these, but applyDiff
     * defends its subscribers regardless.
     */
    applyDiff(diff) {
        this._geometryChangedIds.clear();
        this._semanticChangedIds.clear();
        let semanticChanged = false;
        let geometryChanged = false;
        const markSemantic = () => {
            semanticChanged = true;
        };
        const markSemanticNode = (id) => {
            semanticChanged = true;
            this._semanticChangedIds.add(id);
        };
        const markGeometry = (id) => {
            geometryChanged = true;
            this._geometryChangedIds.add(id);
        };
        // 1. removed
        for (const id of diff.removed) {
            if (this._nodesById.has(id)) {
                this.removeSubtree(id);
                markSemantic();
            }
        }
        // 2. added
        for (const n of diff.added) {
            const existing = this._nodesById.get(n.id);
            if (existing) {
                if (semanticFieldsDiffer(existing, n)) {
                    applySemantic(existing, n);
                    markSemanticNode(n.id);
                }
                if (geometryFieldsDiffer(existing, n)) {
                    applyGeometry(existing, n);
                    markGeometry(n.id);
                }
            }
            else {
                this._nodesById.set(n.id, nodeFromDiff(n));
                markSemanticNode(n.id);
                markGeometry(n.id);
            }
            this.detach(n.id);
            this.attach(n.id, n.parentId, n.siblingIndex);
        }
        // 3. moved
        // The runtime emits a node as "moved" when its parentId OR siblingIndex
        // changes, so a reorder-only move (same parent, new index) is still a
        // structural/semantic change. Compare the actual position before and after
        // re-attaching so that geometry-only or no-op moves don't bump the semantic
        // version (which would defeat the semantic/geometry version split).
        for (const n of diff.moved) {
            const existing = this._nodesById.get(n.id);
            if (!existing)
                continue;
            const parentChanged = existing.parentId !== n.parentId;
            const oldIndex = this.siblingIndexOf(n.id);
            const geomChanged = geometryFieldsDiffer(existing, n);
            if (geomChanged) {
                applyGeometry(existing, n);
                markGeometry(n.id);
            }
            this.detach(n.id);
            this.attach(n.id, n.parentId, n.siblingIndex);
            if (parentChanged || this.siblingIndexOf(n.id) !== oldIndex) {
                markSemantic();
            }
        }
        // 4. childrenUpdated
        for (const update of diff.childrenUpdated) {
            if (update.parentId < 0) {
                const next = update.childIds.filter((id) => this._nodesById.has(id));
                if (!arraysEqual(this._roots, next)) {
                    this._roots.length = 0;
                    this._roots.push(...next);
                    for (const id of this._roots) {
                        const node = this._nodesById.get(id);
                        if (node)
                            node.parentId = -1;
                    }
                    markSemantic();
                }
            }
            else {
                const parent = this._nodesById.get(update.parentId);
                if (!parent)
                    continue;
                const next = update.childIds.filter((id) => this._nodesById.has(id));
                if (!arraysEqual(parent.children, next)) {
                    parent.children.length = 0;
                    parent.children.push(...next);
                    for (const id of parent.children) {
                        const node = this._nodesById.get(id);
                        if (node)
                            node.parentId = update.parentId;
                    }
                    markSemantic();
                }
            }
        }
        // 5. updatedSemantic — semantic fields updated
        for (const n of diff.updatedSemantic) {
            const existing = this._nodesById.get(n.id);
            if (!existing)
                continue;
            if (!semanticFieldsDiffer(existing, n))
                continue;
            applySemantic(existing, n);
            markSemanticNode(n.id);
        }
        // 6. updatedGeometry — bounds of a semantic node updated
        for (const n of diff.updatedGeometry) {
            const existing = this._nodesById.get(n.id);
            if (!existing)
                continue;
            if (!geometryFieldsDiffer(existing, n))
                continue;
            applyGeometry(existing, n);
            markGeometry(n.id);
        }
        if (!semanticChanged && !geometryChanged)
            return;
        if (semanticChanged)
            this._semanticVersion++;
        if (geometryChanged)
            this._geometryVersion++;
        if (this._debug) {
            this.logDiff(diff, semanticChanged, geometryChanged);
        }
    }
    /** Enable/disable debug logging of diffs to the console. */
    set debug(enabled) {
        this._debug = enabled;
    }
    logDiff(diff, semanticChanged, geometryChanged) {
        const lines = [
            `[rive:semantics] semantic v${this._semanticVersion}` +
                (geometryChanged ? ` geometry v${this._geometryVersion}` : "") +
                (semanticChanged ? "" : " (geometry-only)"),
        ];
        for (const id of diff.removed) {
            lines.push(`  - removed #${id}`);
        }
        for (const n of diff.added) {
            lines.push(`  + added #${n.id} ${(0,_types__WEBPACK_IMPORTED_MODULE_0__.roleName)(n.role)}` +
                (n.label ? ` "${n.label}"` : "") +
                ` bounds:(${n.minX.toFixed(1)},${n.minY.toFixed(1)})-(${n.maxX.toFixed(1)},${n.maxY.toFixed(1)})` +
                ` states=[${(0,_types__WEBPACK_IMPORTED_MODULE_0__.stateNames)(n.stateFlags)}]` +
                ` traits=[${(0,_types__WEBPACK_IMPORTED_MODULE_0__.traitNames)(n.traitFlags)}]`);
        }
        for (const n of diff.moved) {
            lines.push(`  ~ moved #${n.id} → parent=${n.parentId} idx=${n.siblingIndex}` +
                ` bounds:(${n.minX.toFixed(1)},${n.minY.toFixed(1)})-(${n.maxX.toFixed(1)},${n.maxY.toFixed(1)})`);
        }
        for (const u of diff.childrenUpdated) {
            lines.push(`  ↕ children of ${u.parentId < 0 ? "root" : "#" + u.parentId}: [${u.childIds.join(", ")}]`);
        }
        for (const n of diff.updatedSemantic) {
            lines.push(`  ✎ semantic #${n.id} ${(0,_types__WEBPACK_IMPORTED_MODULE_0__.roleName)(n.role)}` +
                (n.label ? ` "${n.label}"` : "") +
                ` states=[${(0,_types__WEBPACK_IMPORTED_MODULE_0__.stateNames)(n.stateFlags)}]` +
                ` traits=[${(0,_types__WEBPACK_IMPORTED_MODULE_0__.traitNames)(n.traitFlags)}]`);
        }
        for (const n of diff.updatedGeometry) {
            lines.push(`  ⊞ geometry #${n.id} (${n.minX.toFixed(1)},${n.minY.toFixed(1)})-(${n.maxX.toFixed(1)},${n.maxY.toFixed(1)})`);
        }
        console.log(lines.join("\n"));
    }
    /**
     * Returns every node in depth-first order, paired with its depth level.
     * Useful for debug logging / rendering a flat list.
     */
    flattened() {
        const out = [];
        const walk = (id, depth) => {
            const node = this._nodesById.get(id);
            if (!node)
                return;
            out.push({ depth, node });
            for (const child of node.children) {
                walk(child, depth + 1);
            }
        };
        for (const root of this._roots) {
            walk(root, 0);
        }
        return out;
    }
}
function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
}
function arraysEqual(a, b) {
    if (a.length !== b.length)
        return false;
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i])
            return false;
    }
    return true;
}
function nodeFromDiff(n) {
    return {
        id: n.id,
        parentId: -1,
        role: n.role,
        label: n.label,
        value: n.value,
        hint: n.hint,
        stateFlags: n.stateFlags,
        traitFlags: n.traitFlags,
        headingLevel: n.headingLevel,
        minX: n.minX,
        minY: n.minY,
        maxX: n.maxX,
        maxY: n.maxY,
        children: [],
    };
}
/** Compare role/label/value/hint/stateFlags/traitFlags/headingLevel. */
function semanticFieldsDiffer(a, b) {
    return (a.role !== b.role ||
        a.label !== b.label ||
        a.value !== b.value ||
        a.hint !== b.hint ||
        a.stateFlags !== b.stateFlags ||
        a.traitFlags !== b.traitFlags ||
        a.headingLevel !== b.headingLevel);
}
/** Compare only bounds (minX/minY/maxX/maxY). */
function geometryFieldsDiffer(a, b) {
    return (a.minX !== b.minX ||
        a.minY !== b.minY ||
        a.maxX !== b.maxX ||
        a.maxY !== b.maxY);
}
function applySemantic(target, src) {
    target.role = src.role;
    target.label = src.label;
    target.value = src.value;
    target.hint = src.hint;
    target.stateFlags = src.stateFlags;
    target.traitFlags = src.traitFlags;
    target.headingLevel = src.headingLevel;
}
function applyGeometry(target, src) {
    target.minX = src.minX;
    target.minY = src.minY;
    target.maxX = src.maxX;
    target.maxY = src.maxY;
}


/***/ }),
/* 11 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   CHECK_STATE_MASK: () => (/* binding */ CHECK_STATE_MASK),
/* harmony export */   CHECK_STATE_OFFSET: () => (/* binding */ CHECK_STATE_OFFSET),
/* harmony export */   SemanticActionType: () => (/* binding */ SemanticActionType),
/* harmony export */   SemanticCheckState: () => (/* binding */ SemanticCheckState),
/* harmony export */   SemanticMode: () => (/* binding */ SemanticMode),
/* harmony export */   SemanticRole: () => (/* binding */ SemanticRole),
/* harmony export */   SemanticState: () => (/* binding */ SemanticState),
/* harmony export */   SemanticTrait: () => (/* binding */ SemanticTrait),
/* harmony export */   checkStateOf: () => (/* binding */ checkStateOf),
/* harmony export */   hasState: () => (/* binding */ hasState),
/* harmony export */   hasTrait: () => (/* binding */ hasTrait),
/* harmony export */   roleName: () => (/* binding */ roleName),
/* harmony export */   stateNames: () => (/* binding */ stateNames),
/* harmony export */   traitNames: () => (/* binding */ traitNames)
/* harmony export */ });
// ---------------------------------------------------------------------------
// SemanticRole — mirrors rive::SemanticRole
// ---------------------------------------------------------------------------
const SemanticRole = {
    none: 0,
    button: 1,
    link: 2,
    checkbox: 3,
    switchControl: 4,
    slider: 5,
    textField: 6,
    text: 7,
    image: 8,
    group: 9,
    list: 10,
    listItem: 11,
    tab: 12,
    tabList: 13,
    dialog: 14,
    alertDialog: 15,
    radioGroup: 16,
    radioButton: 17,
};
// ---------------------------------------------------------------------------
// SemanticState — mirrors rive::SemanticState bitmask
//
// Bits 0-7 are trait-gated (only meaningful when the corresponding
// SemanticTrait is set). Bits 8-13 are non-trait states.
//
// Check state is the exception: it is a two-bit *field* at bits 2-3 rather
// than a flag, because a checkbox is tri-state. It is not a member of this
// table — read it with checkStateOf().
// ---------------------------------------------------------------------------
const SemanticState = {
    None: 0,
    // Trait-gated
    Expanded: 1 << 0, // requires Expandable
    Selected: 1 << 1, // requires Selectable
    // Bits 2-3 are the check state field, not independent flags -- see SemanticCheckState.
    Toggled: 1 << 4, // requires Toggleable
    Required: 1 << 5, // requires Requirable
    Disabled: 1 << 6, // requires Enablable
    Focused: 1 << 7, // requires Focusable
    // Non-trait
    Hidden: 1 << 8,
    LiveRegion: 1 << 9,
    ReadOnly: 1 << 10,
    Modal: 1 << 11,
    Obscured: 1 << 12,
    Multiline: 1 << 13,
};
function hasState(flags, state) {
    return (flags & state) !== 0;
}
// SemanticCheckState — mirrors rive::SemanticCheckState
//
// The tri-state of a checkable node. Occupies two bits of stateFlags at
// CHECK_STATE_OFFSET, so it is read as a value rather than tested as a flag.
// Only meaningful when the Checkable trait is set.
const SemanticCheckState = {
    Unchecked: 0,
    Checked: 1,
    Mixed: 2,
};
/** Bit offset of the check field within stateFlags. */
const CHECK_STATE_OFFSET = 2;
/** Mask of the check field within stateFlags. */
const CHECK_STATE_MASK = 0b11 << CHECK_STATE_OFFSET;
/**
 * Decodes the check field out of `flags`. The field is two bits. Returns 0, 1, or 2
 * per the mapping in SemanticCheckState.
 */
function checkStateOf(flags) {
    const value = (flags & CHECK_STATE_MASK) >> CHECK_STATE_OFFSET;
    return value >= SemanticCheckState.Mixed
        ? SemanticCheckState.Mixed
        : value;
}
/**
 * Controls when the instance builds semantic trees and accessibility overlays.
 *
 * - `disabled`: no semantics work.
 * - `enabled`: semantics and overlay are active immediately after load.
 */
const SemanticMode = {
    Disabled: "disabled",
    Enabled: "enabled",
};
// ---------------------------------------------------------------------------
// SemanticTrait — mirrors rive::SemanticTrait bitmask
//
// Traits declare what *capabilities* a node has. A state flag is only
// meaningful when its corresponding trait is set.
// ---------------------------------------------------------------------------
const SemanticTrait = {
    None: 0,
    Expandable: 1 << 0,
    Selectable: 1 << 1,
    Checkable: 1 << 2,
    Toggleable: 1 << 3,
    Requirable: 1 << 4,
    Enablable: 1 << 5,
    Focusable: 1 << 6,
};
function hasTrait(flags, trait) {
    return (flags & trait) !== 0;
}
// ---------------------------------------------------------------------------
// SemanticActionType — mirrors rive::SemanticActionType
// ---------------------------------------------------------------------------
const SemanticActionType = {
    tap: 0,
    increase: 1,
    decrease: 2,
};
// ---------------------------------------------------------------------------
// Helpers — readable names for bitmask flags
// ---------------------------------------------------------------------------
const _roleNames = {};
for (const [name, val] of Object.entries(SemanticRole)) {
    _roleNames[val] = name;
}
const _stateEntries = Object.entries(SemanticState).filter(([, v]) => v !== 0);
const _traitEntries = Object.entries(SemanticTrait).filter(([, v]) => v !== 0);
function roleName(role) {
    return _roleNames[role] ?? `unknown(${role})`;
}
function stateNames(flags) {
    if (flags === 0)
        return "none";
    const active = [];
    for (const [name, bit] of _stateEntries) {
        if (flags & bit)
            active.push(name);
    }
    switch (checkStateOf(flags)) {
        case SemanticCheckState.Checked:
            active.push("Checked");
            break;
        case SemanticCheckState.Mixed:
            active.push("Mixed");
            break;
    }
    return active.join(", ") || "none";
}
function traitNames(flags) {
    if (flags === 0)
        return "none";
    const active = [];
    for (const [name, bit] of _traitEntries) {
        if (flags & bit)
            active.push(name);
    }
    return active.join(", ") || "none";
}


/***/ }),
/* 12 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AccessibilityOverlay: () => (/* binding */ AccessibilityOverlay)
/* harmony export */ });
/* harmony import */ var _claimedKeyEvents__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(13);
/* harmony import */ var _utils_canvasOffset__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(14);
/* harmony import */ var _types__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(11);



let warnedUnpositionedWrapper = false;
/**
 * Warns once per page when no positioned element sits at or inside the canvas's
 * nearest scroll container: the overlay then can't scroll with the canvas. Reads only.
 */
function warnIfWrapperUnpositioned(canvas) {
    if (warnedUnpositionedWrapper)
        return;
    // Null when detached (or display:none / fixed); nothing to judge yet.
    const offsetParent = canvas.offsetParent;
    if (!offsetParent)
        return;
    const scrolls = (v) => v === "auto" || v === "scroll" || v === "overlay";
    let scroller = null;
    let el = canvas.parentElement;
    // Bounds pathological nesting.
    const MAX_ANCESTOR_WALK = 32;
    for (let i = 0; el && el !== document.documentElement && i < MAX_ANCESTOR_WALK; i++, el = el.parentElement) {
        const style = getComputedStyle(el);
        if (scrolls(style.overflowX) || scrolls(style.overflowY)) {
            scroller = el;
            break;
        }
    }
    // Only the viewport scrolls: any offsetParent scrolls with the page.
    if (!scroller || scroller.contains(offsetParent))
        return;
    warnedUnpositionedWrapper = true;
    console.warn('[Rive] Semantics: give the element wrapping the <canvas> "position: relative" (or another positioned value) so the semantic overlay scrolls with the canvas. Without it, screen readers may scroll to stale positions when the canvas is inside a scrolling container.');
}
/**
 * Creates and manages an invisible DOM tree overlaying a Rive canvas. This is for
 * screen readers to discover and interact with the Rive content.
 *
 * Each semantic node in the {@link SemanticTreeModel} gets a corresponding
 * DOM element with appropriate ARIA role, states, and action handlers so
 * assistive technologies (i.e. screen readers) can discover
 * and interact with the Rive content.
 *
 * Each node receives a prefixed ID (`id=rive-{instanceId}-sem-{nodeId}`) to avoid host-page ID collisions.
 * The nodeID is Rive's semantic node ID from core runtime.
 * Each node is styled with `pointer-events: none`. Interactive nodes can receive
 * programmatic focus and keydown events without entering the browser Tab order.
 */
class AccessibilityOverlay {
    constructor(options) {
        this.elements = new Map();
        /** Visually-hidden description spans keyed by node ID, referenced by aria-describedby. */
        this.descElements = new Map();
        this.lastSemanticVersion = -1;
        this.lastGeometryVersion = -1;
        /** Text elements whose fit-scale needs recomputing, batched per update (see flushTextGeometry). */
        this.pendingTextGeometry = [];
        /** Last measured box-size|text key per text element, to skip redundant re-measures. */
        this.textGeometryKeys = new WeakMap();
        /** Node data last passed to applyAttributes per element; see {@link setEditingHostNode}. */
        this.appliedNodes = new WeakMap();
        this.lastCanvasPositioning = {
            width: -1, height: -1, offsetTop: -1, offsetLeft: -1,
        };
        /**
         * Set when a ResizeObserver/window-resize signals the canvas geometry may have
         * changed, cleared once the transform is re-synced. Lets {@link needsUpdate}
         * report geometry changes without a per-frame `getBoundingClientRect()` reflow.
         * Starts true so the first update computes the transform.
         */
        this._geometryDirty = true;
        /** True while reconciling the DOM (reserved for future focus-sync guards). */
        this.isUpdating = false;
        /** Node whose element the editing host stands in for, or null. */
        this.editingHostNodeId = null;
        /** Semantic version last folded into the editing host's decoration. */
        this.editingHostSemanticVersion = -1;
        /**
         * Single child div of the overlay container that carries the artboard→CSS
         * transform. All semantic node elements are children of this div and express
         * their positions in raw artboard-space coordinates. The CSS transform on
         * this container maps artboard units to CSS pixels in one GPU pass — no
         * per-node matrix multiplication required.
         */
        this.transformContainer = null;
        this._artboardBounds = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
        this.repositionTimer = null;
        this.canvasResizeObserver = null;
        this.parentResizeObserver = null;
        /**
         * Detects canvas *position* drift. See {@link observePosition}.
         */
        this.positionObserver = null;
        this._onWindowResize = () => this.scheduleReposition();
        this.instanceId = options.instanceId;
        this.fireAction = options.fireAction;
        this.requestFocus = options.requestFocus;
        this.clearFocus = options.clearFocus;
        this.canvas = options.canvas;
        this.semanticsOptions = options.semanticsOptions;
        this.allowFocusInterrupt = options.allowFocusInterrupt ?? false;
        this.isEditingHostFocused = options.isEditingHostFocused ?? (() => false);
        this.container = this.createContainer(options.canvas);
        this.attachPositionObservers();
        warnIfWrapperUnpositioned(options.canvas);
    }
    /**
     * Hide the stood-in node's element (no duplicate textbox for AT); re-derive the previous
     * one's aria-hidden.
     */
    setEditingHostNode(nodeId) {
        if (this.editingHostNodeId === nodeId)
            return;
        const previous = this.editingHostNodeId;
        this.editingHostNodeId = nodeId;
        if (previous !== null) {
            const previousEl = this.elements.get(previous);
            // Re-derive rather than un-hide: the node may have become Hidden mid-session.
            if (previousEl) {
                const previousNode = this.appliedNodes.get(previousEl);
                if (previousNode && this.isAriaHidden(previousNode)) {
                    setAttr(previousEl, "aria-hidden", "true");
                }
                else {
                    removeAttr(previousEl, "aria-hidden");
                }
            }
        }
        if (nodeId !== null) {
            const el = this.elements.get(nodeId);
            if (el)
                setAttr(el, "aria-hidden", "true");
        }
    }
    /**
     * Describe the focused text field on the host and hide its element; no-op unless
     * semantics changed.
     * @param force - apply even if semantics are unchanged (session start).
     */
    syncEditingHost(tree, host, force) {
        if (!force && tree.semanticVersion === this.editingHostSemanticVersion)
            return;
        this.editingHostSemanticVersion = tree.semanticVersion;
        const node = tree.focusedNode();
        if (node === undefined || node.role !== _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.textField) {
            // Nothing to describe; drop the stale description rather than misname the host.
            if (this.editingHostNodeId !== null) {
                host.resetDecoration();
                this.setEditingHostNode(null);
            }
            return;
        }
        // Every key is passed on every call, nulls included, so nothing survives from
        // the previously described field.
        host.setSecure((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(node.stateFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Obscured));
        host.decorate({
            "aria-label": node.label || null,
            "aria-readonly": (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(node.stateFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.ReadOnly) ? "true" : null,
            "aria-multiline": (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(node.stateFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Multiline) ? "true" : null,
            // Trait-gated to match applyAttributes.
            "aria-required": (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(node.traitFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Requirable) &&
                (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(node.stateFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Required)
                ? "true"
                : null,
            // The hint span applyAttributes maintains (update() runs earlier in the frame).
            "aria-describedby": (node.hint && this.descElements.get(node.id)?.id) || null,
        });
        this.setEditingHostNode(node.id);
    }
    /** True while the editing host stands in for a node's element. */
    hasEditingHost() {
        return this.editingHostNodeId !== null;
    }
    /**
     * Undo the stand-in; if the host still has DOM focus, move it to the focused node's
     * element so AT announces it.
     */
    releaseEditingHost(tree, host) {
        host?.resetDecoration();
        this.setEditingHostNode(null);
        this.editingHostSemanticVersion = -1;
        if (!host?.hasDomFocus())
            return;
        const focusedNodeId = tree?.focusedNode()?.id;
        if (focusedNodeId !== undefined)
            this.focusNodeElement(focusedNodeId);
    }
    /** Move DOM focus onto a node's element. No-op for a node with no element. */
    focusNodeElement(nodeId) {
        const el = this.elements.get(nodeId);
        if (!el)
            return;
        this.focusElementInPlace(el);
    }
    // The overlay is positioned outside the canvas's scroll chain, so a plain focus()
    // would scroll the root instead; scroll the canvas into view through its real ancestors.
    focusElementInPlace(el) {
        this.syncContainerBeforeFocus();
        el.focus({ preventScroll: true });
        this.canvas.scrollIntoView?.({
            block: "nearest",
            inline: "nearest",
            behavior: "instant",
        });
        // The scroll moved the canvas; re-align now rather than after the observer throttle.
        this.syncContainerGeometry();
        this.observePosition();
    }
    getSemanticOverlayContainer() {
        return this.container;
    }
    // ---- Container lifecycle ----
    // Keep the a11y tree overlay matched to the canvas's position and size:
    // 1. The canvas resized           — ResizeObserver
    // 2. The canvas's parent resized   — ResizeObserver
    // 3. The window resized            — resize event
    // 4. The canvas moved/drifted      — IntersectionObserver (see observePosition)
    attachPositionObservers() {
        this.canvasResizeObserver = new ResizeObserver(() => this.scheduleReposition());
        this.canvasResizeObserver.observe(this.canvas);
        const parent = this.canvas.parentElement;
        if (parent) {
            this.parentResizeObserver = new ResizeObserver(() => this.scheduleReposition());
            this.parentResizeObserver.observe(parent);
        }
        window.addEventListener("resize", this._onWindowResize);
        this.observePosition();
    }
    /**
     * Arms an IntersectionObserver whose root box is bounded to the canvas, so it
     * fires when the canvas moves relative to the viewport — position drift that
     * no ResizeObserver reports. Lets us re-sync the overlay container on a move
     * instead of recalculating the canvas bounding box every frame.
     */
    observePosition() {
        if (typeof IntersectionObserver === "undefined")
            return;
        this.positionObserver?.disconnect();
        this.positionObserver = null;
        const rect = this.canvas.getBoundingClientRect();
        // Can't frame a zero-area element; it will re-arm on the next reposition.
        if (!rect.width || !rect.height)
            return;
        // Shrink the viewport root box down to exactly the canvas: a negative inset
        // from each viewport edge to the matching canvas edge, in CSS shorthand
        // order (top, right, bottom, left). Rounded so sub-pixel jitter doesn't trip
        // the 1.0 threshold.
        const insetToPx = (v) => `${-Math.round(v)}px`;
        const rootMargin = [
            rect.top, // top:    viewport top → canvas top
            window.innerWidth - rect.right, // right:  viewport right → canvas right
            window.innerHeight - rect.bottom, // bottom: viewport bottom → canvas bottom
            rect.left, // left:   viewport left → canvas left
        ]
            .map(insetToPx)
            .join(" ");
        // The observer emits an initial notification for the current (contained)
        // state; ignore that and only react to a subsequent move.
        let armed = false;
        this.positionObserver = new IntersectionObserver(() => {
            if (!armed) {
                armed = true;
                return;
            }
            this.scheduleReposition();
        }, { threshold: 1.0, rootMargin });
        this.positionObserver.observe(this.canvas);
    }
    scheduleReposition() {
        // A resize/move may have changed canvas size/scale/position; force a
        // transform recompute on the next frame's update.
        this._geometryDirty = true;
        if (this.repositionTimer !== null)
            return;
        this.repositionTimer = setTimeout(() => {
            this.repositionTimer = null;
            this.syncContainerGeometry();
            // Re-arm the position observer at the canvas's new location.
            this.observePosition();
        }, 500); // Throttle to avoid rapid style recalculations
    }
    /** Returns true when the container's size changed (node transforms need recomputing). */
    syncContainerGeometry() {
        const rect = this.canvas.getBoundingClientRect();
        const { top, left } = (0,_utils_canvasOffset__WEBPACK_IMPORTED_MODULE_1__.canvasOffset)(this.canvas);
        const sizeChanged = rect.width !== this.lastCanvasPositioning.width ||
            rect.height !== this.lastCanvasPositioning.height;
        if (!sizeChanged &&
            top === this.lastCanvasPositioning.offsetTop &&
            left === this.lastCanvasPositioning.offsetLeft)
            return false;
        this.container.style.top = top + "px";
        this.container.style.left = left + "px";
        this.container.style.width = rect.width + "px";
        this.container.style.height = rect.height + "px";
        this.container.tabIndex = -1;
        this.lastCanvasPositioning.width = rect.width;
        this.lastCanvasPositioning.height = rect.height;
        this.lastCanvasPositioning.offsetTop = top;
        this.lastCanvasPositioning.offsetLeft = left;
        return sizeChanged;
    }
    /**
     * Re-align the container right before focusing one of its elements. The position
     * observer re-syncs after scrolling on a throttle; focusing an element while the
     * container is stale would make the browser scroll the page to where it sits.
     */
    syncContainerBeforeFocus() {
        if (this.syncContainerGeometry())
            this._geometryDirty = true;
    }
    createContainer(canvas) {
        const container = document.createElement("div");
        container.id = `rive-a11y-${this.instanceId}`;
        container.setAttribute("role", "region");
        container.setAttribute("aria-label", this.semanticsOptions?.riveCanvasLabel ?? "Rive animation");
        // Size to the canvas's CSS layout box, not the parent container.
        const rect = canvas.getBoundingClientRect();
        const { top, left } = (0,_utils_canvasOffset__WEBPACK_IMPORTED_MODULE_1__.canvasOffset)(this.canvas);
        container.style.cssText = [
            "position:absolute",
            `top:${top}px`,
            `left:${left}px`,
            "line-height:normal",
            "font-size:16px",
            `width:${rect.width}px`,
            `height:${rect.height}px`,
            "overflow:hidden",
            "pointer-events:none",
            // Visually hidden but still in the accessibility tree.
            // `display:none` and `visibility:hidden` would hide from AT.
            "opacity:0",
        ].join(";");
        canvas.insertAdjacentElement("afterend", container);
        return container;
    }
    /**
     * Returns what changed since the last update, or null if nothing changed.
     *
     * Callers use this to avoid recomputing the (relatively expensive)
     * artboard→canvas transform on frames where only node bounds changed in the
     * tree: the transform only needs recomputing when `layoutChanged` is true.
     */
    needsUpdate(tree) {
        const semanticChanged = tree.semanticVersion !== this.lastSemanticVersion;
        const nodeGeometryChanged = tree.geometryVersion !== this.lastGeometryVersion;
        const layoutChanged = this._geometryDirty || !this.transformContainer;
        if (!semanticChanged && !nodeGeometryChanged && !layoutChanged)
            return null;
        return { semanticChanged, nodeGeometryChanged, layoutChanged };
    }
    /**
     * Update the overlay DOM to reflect the current state of the semantic tree.
     * Call once per frame after `applyDiff` when {@link needsUpdate} reports a
     * change, when layout/transform inputs are dirty, or when a fresh
     * `forwardMat` is supplied (even if the tree versions are unchanged).
     *
     * @param tree           The in-memory semantic tree model
     * @param forwardMat     Artboard→canvas-pixel transform from `computeAlignment`,
     *                       or null to reuse the existing CSS transform on the
     *                       transform container
     * @param dpr            Device pixel ratio used for the canvas backing store
     * @param artboardBounds The artboard's own bounding rectangle
     */
    update(tree, forwardMat, dpr, artboardBounds, change) {
        let overlayChange = change ?? this.needsUpdate(tree);
        if (!overlayChange && forwardMat) {
            overlayChange = {
                semanticChanged: false,
                nodeGeometryChanged: false,
                layoutChanged: true,
            };
        }
        if (!overlayChange)
            return;
        this.performUpdate(tree, forwardMat, dpr, artboardBounds, overlayChange);
    }
    performUpdate(tree, forwardMat, dpr, artboardBounds, change) {
        const { semanticChanged, nodeGeometryChanged } = change;
        // Per-node change sets only describe the most recent applyDiff. If more
        // than one semantic version elapsed since our last update (first build,
        // or a diff we never consumed), fall back to re-applying attributes on
        // every node rather than trusting an incomplete set.
        const reapplyAllAttributes = tree.semanticVersion - this.lastSemanticVersion > 1;
        this.lastSemanticVersion = tree.semanticVersion;
        this.lastGeometryVersion = tree.geometryVersion;
        this.isUpdating = true;
        this._artboardBounds = artboardBounds;
        // Container box + artboard transform only run when a fresh forwardMat was
        // supplied (layout/transform dirty). Node-only bounds updates reuse the
        // existing CSS transform and go through updateGeometryForChangedNodes.
        // Skipping syncContainerGeometry here on semantic-only frames avoids a
        // getBoundingClientRect() reflow on every animation frame. The throttled
        // scheduleReposition() path still keeps the container aligned when the page
        // layout shifts.
        if (forwardMat) {
            this.syncContainerGeometry();
            this.syncTransformContainer(forwardMat, dpr, artboardBounds);
            // Transform is now in sync with the latest layout.
            this._geometryDirty = false;
        }
        if (semanticChanged) {
            const rootEl = this.transformContainer ?? this.container;
            const activeIds = new Set();
            this.rebuildChildren(rootEl, tree.roots, tree, 0, // parentLeft in artboard space (transform container origin)
            0, // parentTop  in artboard space
            activeIds, reapplyAllAttributes);
            const staleIds = [];
            this.elements.forEach((_el, id) => {
                if (!activeIds.has(id))
                    staleIds.push(id);
            });
            for (const id of staleIds) {
                const el = this.elements.get(id);
                if (el && el.parentNode)
                    el.parentNode.removeChild(el);
                this.elements.delete(id);
                const desc = this.descElements.get(id);
                if (desc && desc.parentNode)
                    desc.parentNode.removeChild(desc);
                this.descElements.delete(id);
            }
        }
        else if (nodeGeometryChanged) {
            this.updateGeometryForChangedNodes(tree);
        }
        // Text scaling needs layout reads; batch them into one pass after all
        // position/attribute writes so each frame forces at most one reflow.
        this.flushTextGeometry();
        this.isUpdating = false;
    }
    /** Remove the overlay from the DOM entirely. */
    destroy() {
        if (this.repositionTimer !== null) {
            clearTimeout(this.repositionTimer);
            this.repositionTimer = null;
        }
        window.removeEventListener("resize", this._onWindowResize);
        this.canvasResizeObserver?.disconnect();
        this.parentResizeObserver?.disconnect();
        this.positionObserver?.disconnect();
        if (this.container.parentNode) {
            this.container.parentNode.removeChild(this.container);
        }
        this.elements.clear();
        this.descElements.clear();
        this.pendingTextGeometry.length = 0;
    }
    // ---- Tree → DOM reconciliation ----
    /**
     * Reconcile a parent DOM element's children with an ordered list of
     * semantic node IDs. Creates, updates, and reorders elements as needed.
     *
     * Node positions are expressed in artboard-space coordinates. The CSS
     * transform on the transform container maps artboard units to CSS pixels,
     * so no per-node matrix multiplication is required here.
     *
     * @param parentArtboardLeft  Absolute artboard minX of the parent node (0 for roots)
     * @param parentArtboardTop   Absolute artboard minY of the parent node (0 for roots)
     */
    rebuildChildren(parentEl, childIds, tree, parentArtboardLeft, parentArtboardTop, activeIds, applyAllAttributes) {
        for (let i = 0; i < childIds.length; i++) {
            const nodeId = childIds[i];
            const nodeData = tree.nodeById(nodeId);
            if (!nodeData)
                continue;
            activeIds.add(nodeId);
            let el = this.elements.get(nodeId);
            const isNew = !el;
            if (!el) {
                el = this.createElement(nodeData);
                this.elements.set(nodeId, el);
            }
            // Attributes are only applied to new elements and nodes whose semantic
            // fields changed in the latest diff. Skipping redundant setAttribute
            // calls eliminates WebKit AX notifications that knock VoiceOver off its
            // current element.
            if (isNew || applyAllAttributes || tree.semanticChangedIds.has(nodeId)) {
                this.applyAttributes(el, nodeData);
            }
            this.applyPosition(el, nodeData, parentArtboardLeft, parentArtboardTop);
            // Only touch the DOM tree if the element isn't already in the correct
            // position. Moving a focused element can blur it and knock AT off the
            // current node.
            const currentChild = parentEl.children[i];
            if (currentChild !== el) {
                if (currentChild) {
                    parentEl.insertBefore(el, currentChild);
                }
                else {
                    parentEl.appendChild(el);
                }
            }
            // Reflect the runtime Focused state into DOM focus. Runs after insertion
            // so the element is attached, and skips elements that already hold focus.
            // The cheap trait/state flag checks gate the (per-node) DOM queries below,
            // so the activeElement/closest/contains walks only run for a node that is
            // actually focusable + focused — not for every node on every frame.
            if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(nodeData.traitFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Focusable) &&
                (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(nodeData.stateFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Focused)) {
                const active = document.activeElement;
                // While focus is inside one of our modal dialogs, don't pull it back
                // out to a background node.
                const focusedModal = active?.closest('[aria-modal="true"]');
                const trappedByModal = !!focusedModal &&
                    this.container.contains(focusedModal) &&
                    !focusedModal.contains(el);
                // Not while the proxy has focus (would steal the caret, drop the keyboard) nor onto
                // its aria-hidden stand-in.
                if (nodeId !== this.editingHostNodeId &&
                    active !== el &&
                    !trappedByModal &&
                    !this.isEditingHostFocused() &&
                    this.canMoveFocus()) {
                    // No scrollIntoView: this runs on semantic diffs and must not drag the page.
                    this.syncContainerBeforeFocus();
                    el.focus({ preventScroll: true });
                }
            }
            // Recurse into children with this node's absolute artboard position.
            if (nodeData.children.length > 0) {
                this.rebuildChildren(el, nodeData.children, tree, nodeData.minX, nodeData.minY, activeIds, applyAllAttributes);
            }
            // Focus a modal/alert dialog when it first appears (after children are
            // built so the focus target can be resolved from the subtree).
            if (isNew)
                this.autoFocusDialogOnAppear(el, nodeData, tree);
        }
    }
    /**
     * Reposition only the subtrees whose bounds changed in the latest diff.
     * Descendants are included because node CSS positions are parent-relative.
     */
    updateGeometryForChangedNodes(tree) {
        for (const nodeId of Array.from(tree.geometryChangedIds)) {
            const nodeData = tree.nodeById(nodeId);
            if (!nodeData)
                continue;
            let parentLeft = 0;
            let parentTop = 0;
            let parentEl = this.transformContainer ?? this.container;
            if (nodeData.parentId >= 0) {
                const parent = tree.nodeById(nodeData.parentId);
                if (parent) {
                    parentLeft = parent.minX;
                    parentTop = parent.minY;
                    parentEl = this.elements.get(nodeData.parentId) ?? parentEl;
                }
            }
            this.updateNodeGeometrySubtree(tree, nodeId, parentLeft, parentTop, parentEl);
        }
    }
    updateNodeGeometrySubtree(tree, nodeId, parentArtboardLeft, parentArtboardTop, _parentEl) {
        const nodeData = tree.nodeById(nodeId);
        if (!nodeData)
            return;
        const el = this.elements.get(nodeId);
        if (!el)
            return;
        this.applyPosition(el, nodeData, parentArtboardLeft, parentArtboardTop);
        for (const childId of nodeData.children) {
            this.updateNodeGeometrySubtree(tree, childId, nodeData.minX, nodeData.minY, el);
        }
    }
    /**
     * Whether the overlay may move focus now. Following focus already inside this
     * instance is always allowed; pulling it in from the host page is gated behind
     * allowFocusInterrupt (from the Rive class).
     */
    canMoveFocus() {
        const active = document.activeElement;
        const focusAlreadyInScope = active === this.canvas || this.container.contains(active);
        return focusAlreadyInScope || this.allowFocusInterrupt;
    }
    /**
     * Move focus into a newly appeared modal/alert dialog so screen readers
     * announce and read its content (web ATs don't auto-enter a freshly mounted
     * dialog). Skips when focus can't move (see canMoveFocus) or a descendant
     * already holds it. The dialog's aria-modal keeps focus trapped inside.
     */
    autoFocusDialogOnAppear(el, node, tree) {
        if (!isModalDialogRole(node.role, node.stateFlags))
            return;
        if (!this.canMoveFocus())
            return;
        // A descendant already holds focus — don't override it.
        const active = document.activeElement;
        if (active && active !== el && el.contains(active))
            return;
        const target = this.routeDefaultFocusTarget(node, tree) ?? el;
        if (!target.hasAttribute("tabindex"))
            target.setAttribute("tabindex", "-1");
        if (document.activeElement !== target)
            target.focus({ preventScroll: true });
    }
    /**
     * Resolve the element assistive technologies (AT) should focus on appearance. Walks the subtree
     * depth-first and returns the first focusable node's host element, else the
     * inner <span> of the first labeled leaf. Container and unlabeled nodes are
     * descended into but never focused. Returns null if nothing qualifies.
     */
    routeDefaultFocusTarget(node, tree) {
        for (const childId of node.children) {
            const child = tree.nodeById(childId);
            if (!child)
                continue;
            const childEl = this.elements.get(childId);
            // Focusable node → its host element (even if it has children).
            if (childEl && isFocusableNode(child))
                return childEl;
            // Container or unlabeled node → descend without focusing it.
            if (child.children.length > 0 || !child.label) {
                const nested = this.routeDefaultFocusTarget(child, tree);
                if (nested)
                    return nested;
                continue;
            }
            // Labeled leaf → its inner label span.
            if (childEl) {
                return childEl.querySelector(":scope > span") ?? childEl;
            }
        }
        return null;
    }
    // ---- Element creation ----
    /** Shared `id` prefix for all semantic node elements of this instance. */
    get nodeIdPrefix() {
        return `rive-${this.instanceId}-sem-`;
    }
    /** Recover the semantic node ID from an overlay element, or null. */
    nodeIdFromElement(el) {
        if (!el.id.startsWith(this.nodeIdPrefix))
            return null;
        const raw = el.id.slice(this.nodeIdPrefix.length);
        // Guard the empty string explicitly: Number("") is 0, not NaN.
        if (!raw)
            return null;
        const id = Number(raw);
        return Number.isNaN(id) ? null : id;
    }
    createElement(node) {
        const tag = tagForRole(node.role);
        const el = document.createElement(tag);
        el.id = `${this.nodeIdPrefix}${node.id}`;
        el.style.cssText = BASE_NODE_STYLE;
        if (node.role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.text) {
            // The positioned outer div is the AX element
            // VoiceOver uses for its highlight box; an inner <span> carries the text
            // without position:absolute (which would strip the span from VoiceOver's
            // bounds calculation).
            const textSpan = document.createElement("span");
            textSpan.style.cssText = SPAN_EXP;
            el.appendChild(textSpan);
        }
        this.attachActionHandlers(el, node);
        return el;
    }
    // ---- Action handlers ----
    /**
     * Wire arrow-key roving focus for a group member (tab, radio). Arrow keys
     * move focus to the next/previous member (wrapping), optionally Home/End jump
     * to first/last, and the newly focused member receives a tap action.
     */
    attachRovingNav(el, opts) {
        el.addEventListener("keydown", (e) => {
            let target = null;
            if (e.key === "ArrowRight" || e.key === "ArrowDown")
                target = "next";
            else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
                target = "prev";
            else if (opts.includeHomeEnd && e.key === "Home")
                target = "first";
            else if (opts.includeHomeEnd && e.key === "End")
                target = "last";
            if (!target)
                return;
            (0,_claimedKeyEvents__WEBPACK_IMPORTED_MODULE_0__.claimKeyEvent)(e);
            const members = opts.members();
            const idx = members.indexOf(el);
            if (idx < 0)
                return;
            const n = members.length;
            const next = target === "next" ? members[(idx + 1) % n]
                : target === "prev" ? members[(idx - 1 + n) % n]
                    : target === "first" ? members[0]
                        : members[n - 1];
            if (next && next !== el) {
                this.focusElementInPlace(next);
                const nextId = this.nodeIdFromElement(next);
                if (nextId !== null)
                    this.fireAction(nextId, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticActionType.tap);
            }
        });
    }
    attachActionHandlers(el, node) {
        const role = node.role;
        const nodeId = node.id;
        if (isClickableRole(role)) {
            el.addEventListener("click", () => {
                this.fireAction(nodeId, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticActionType.tap);
            });
            // Links activate on Enter only (Space scrolls the page per browser
            // convention). All other clickable roles accept both Enter and Space.
            const activationKeys = role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.link ? ["Enter"] : ["Enter", " "];
            el.addEventListener("keydown", (e) => {
                if (activationKeys.includes(e.key)) {
                    (0,_claimedKeyEvents__WEBPACK_IMPORTED_MODULE_0__.claimKeyEvent)(e);
                    this.fireAction(nodeId, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticActionType.tap);
                }
            });
        }
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.slider) {
            el.addEventListener("keydown", (e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowUp") {
                    (0,_claimedKeyEvents__WEBPACK_IMPORTED_MODULE_0__.claimKeyEvent)(e);
                    this.fireAction(nodeId, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticActionType.increase);
                }
                else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
                    (0,_claimedKeyEvents__WEBPACK_IMPORTED_MODULE_0__.claimKeyEvent)(e);
                    this.fireAction(nodeId, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticActionType.decrease);
                }
            });
        }
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tab) {
            this.attachRovingNav(el, {
                includeHomeEnd: true,
                members: () => {
                    const parent = el.parentElement;
                    if (!parent)
                        return [];
                    return Array.from(parent.children).filter((c) => c instanceof HTMLElement && c.getAttribute("role") === "tab");
                },
            });
        }
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.radioButton) {
            this.attachRovingNav(el, {
                includeHomeEnd: false,
                members: () => {
                    const group = el.closest('[role="radiogroup"]') ?? el.parentElement;
                    if (!group)
                        return [];
                    return Array.from(group.querySelectorAll('[role="radio"]'));
                },
            });
        }
        // Focus handler for nodes with the Focusable trait. When AT focuses an
        // element, notify the C++ runtime so it can update internal focus state
        // (visual focus rings, etc.). Gated on Focusable trait
        if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(node.traitFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Focusable)) {
            el.addEventListener("focus", () => {
                this.requestFocus(nodeId);
            });
        }
    }
    // ---- Attribute application ----
    isAriaHidden(node) {
        const role = node.role;
        const flags = node.stateFlags;
        // Hide from AT when explicitly hidden, or when an image has no accessible
        // name — a nameless role="img" is a WCAG 1.1.1 violation; treat it as
        // decorative instead.
        const isDecorativeImage = role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.image && !node.label;
        // The <input> proxy is the accessible element for the node it stands in for.
        const isEditingHostStandIn = node.id === this.editingHostNodeId;
        return ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Hidden) ||
            // Obscured text fields stay reachable (value withheld, like a native password input).
            ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Obscured) && role !== _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.textField) ||
            isDecorativeImage ||
            isEditingHostStandIn);
    }
    applyAttributes(el, node) {
        this.appliedNodes.set(el, node);
        const role = node.role;
        const flags = node.stateFlags;
        const traits = node.traitFlags;
        // Role
        const ariaRole = ariaRoleForSemantic(role);
        if (ariaRole) {
            setAttr(el, "role", ariaRole);
        }
        else {
            removeAttr(el, "role");
        }
        // Links: a bare <a> with no href has no link semantics, so set the role
        // explicitly (ariaRoleForSemantic returns null for link → native <a>).
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.link) {
            setAttr(el, "role", "link");
        }
        // Tabindex — keep the screen-reader overlay out of the browser's sequential
        // Tab order. Interactive/focusable nodes remain programmatically focusable
        // so AT/runtime focus sync can still target them when needed. List items are
        // included because Mobile Safari won't iterate them otherwise.
        if (isInteractiveRole(role) ||
            (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(traits, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Focusable) ||
            role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.listItem) {
            setAttr(el, "tabindex", "-1");
        }
        else {
            removeAttr(el, "tabindex");
        }
        // Label / value / hint
        if (node.label) {
            setAttr(el, "aria-label", node.label);
        }
        else {
            removeAttr(el, "aria-label");
        }
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.slider) {
            if (node.value) {
                // aria-valuenow must be numeric; keep the display string (e.g. "75%")
                // in aria-valuetext only.
                const numericValue = parseFloat(node.value);
                if (Number.isFinite(numericValue)) {
                    setAttr(el, "aria-valuenow", String(numericValue));
                }
                else {
                    removeAttr(el, "aria-valuenow");
                }
                setAttr(el, "aria-valuetext", node.value);
            }
            else {
                removeAttr(el, "aria-valuenow");
                removeAttr(el, "aria-valuetext");
            }
            // TODO: aria-valuemin / aria-valuemax are required by ARIA.
            // Defaulting to horizontal; vertical sliders need orientation data from C++.
            setAttr(el, "aria-orientation", "horizontal");
            setBoolAttr(el, "aria-readonly", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.ReadOnly));
        }
        else {
            removeAttr(el, "aria-valuenow");
            removeAttr(el, "aria-valuetext");
            removeAttr(el, "aria-orientation");
            removeAttr(el, "aria-readonly");
        }
        if (node.hint) {
            const descId = `rive-${this.instanceId}-desc-${node.id}`;
            let descEl = this.descElements.get(node.id);
            if (!descEl) {
                descEl = document.createElement("span");
                descEl.id = descId;
                descEl.style.cssText = DESC_SPAN_STYLE;
                this.container.appendChild(descEl);
                this.descElements.set(node.id, descEl);
            }
            if (descEl.textContent !== node.hint)
                descEl.textContent = node.hint;
            setAttr(el, "aria-describedby", descId);
        }
        else {
            removeAttr(el, "aria-describedby");
            const staleDesc = this.descElements.get(node.id);
            if (staleDesc) {
                if (staleDesc.parentNode)
                    staleDesc.parentNode.removeChild(staleDesc);
                this.descElements.delete(node.id);
            }
        }
        // Text nodes: use textContent rather than aria-label so screen readers
        // announce the text in virtual/browse mode (aria-label on a bare <span>
        // with no widget role is ignored by some AT in document browse mode).
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.text) {
            const textSpan = el.querySelector(":scope > span") ?? el;
            const text = node.label ?? "";
            if (textSpan.textContent !== text)
                textSpan.textContent = text;
            removeAttr(el, "aria-label");
            if (node.headingLevel > 0) {
                setAttr(el, "role", "heading");
                setAttr(el, "aria-level", String(node.headingLevel));
            }
            else {
                // The generic role branch above already cleared role="heading";
                // aria-level must go with it when a heading reverts to plain text.
                removeAttr(el, "aria-level");
            }
        }
        // ---- Trait-gated states ----
        // Only set the ARIA property when the trait is present. When the trait
        // is absent, remove the attribute so AT sees "not applicable" rather
        // than "false".
        if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(traits, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Expandable) && ARIA_EXPANDED_ROLES.has(role)) {
            setBoolAttr(el, "aria-expanded", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Expanded));
        }
        else {
            removeAttr(el, "aria-expanded");
        }
        // aria-selected is required on ALL tabs per ARIA spec regardless of trait;
        // for other roles it is trait-gated and guarded to ARIA_SELECTED_ROLES.
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tab) {
            setBoolAttr(el, "aria-selected", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Selected));
        }
        else if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(traits, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Selectable) && ARIA_SELECTED_ROLES.has(role)) {
            setBoolAttr(el, "aria-selected", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Selected));
        }
        else {
            removeAttr(el, "aria-selected");
        }
        if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(traits, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Checkable) && ARIA_CHECKED_ROLES.has(role)) {
            // Check state is a tri-state field, but not every checkable role
            // accepts all three values — see ARIA_MIXED_ROLES.
            const checkState = (0,_types__WEBPACK_IMPORTED_MODULE_2__.checkStateOf)(flags);
            if (checkState === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticCheckState.Mixed &&
                ARIA_MIXED_ROLES.has(role)) {
                setAttr(el, "aria-checked", "mixed");
            }
            else {
                setBoolAttr(el, "aria-checked", checkState === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticCheckState.Checked);
            }
        }
        else {
            removeAttr(el, "aria-checked");
        }
        if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(traits, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Toggleable)) {
            if (ARIA_PRESSED_ROLES.has(role)) {
                setBoolAttr(el, "aria-pressed", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Toggled));
            }
            else {
                removeAttr(el, "aria-pressed");
            }
            // switch uses aria-checked (not aria-pressed) for its on/off state.
            if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.switchControl) {
                setBoolAttr(el, "aria-checked", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Toggled));
            }
        }
        else {
            removeAttr(el, "aria-pressed");
        }
        if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(traits, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Requirable) && ARIA_REQUIRED_ROLES.has(role)) {
            setBoolAttr(el, "aria-required", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Required));
        }
        else {
            removeAttr(el, "aria-required");
        }
        if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(traits, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Enablable)) {
            setBoolAttr(el, "aria-disabled", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Disabled));
        }
        else {
            removeAttr(el, "aria-disabled");
        }
        // ---- Non-trait states ----
        if (this.isAriaHidden(node)) {
            setAttr(el, "aria-hidden", "true");
        }
        else {
            removeAttr(el, "aria-hidden");
        }
        if ((0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.LiveRegion)) {
            setAttr(el, "aria-live", "polite");
        }
        else {
            removeAttr(el, "aria-live");
        }
        // textField-specific
        // TODO: Details here may change once we implement text inputs
        if (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.textField) {
            setBoolAttr(el, "aria-readonly", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.ReadOnly));
            setBoolAttr(el, "aria-multiline", (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Multiline));
            // Surface the current field value as DOM text so screen readers can
            // announce it. Only safe when the node has no semantic children —
            // setting textContent would remove any child elements from the DOM.
            if (node.children.length === 0) {
                const value = (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Obscured) ? "" : (node.value ?? "");
                if (el.textContent !== value)
                    el.textContent = value;
            }
            else {
                // A value rendered earlier (before the node had children) must not linger,
                // least of all once the field turns Obscured.
                for (const child of Array.from(el.childNodes)) {
                    if (child.nodeType === Node.TEXT_NODE)
                        child.remove();
                }
            }
        }
        else {
            removeAttr(el, "aria-multiline");
        }
        // alertDialog is always modal per WAI-ARIA; a plain dialog only when the Modal state flag is set.
        if (isModalDialogRole(role, flags)) {
            setAttr(el, "aria-modal", "true");
        }
        else {
            removeAttr(el, "aria-modal");
        }
    }
    // ---- Positioning ----
    /**
     * Positions an element in artboard-space coordinates relative to its parent.
     *
     * Node bounds stay in raw artboard units — the CSS `transform: matrix(...)`
     * on the transform container maps artboard units to CSS pixels in one GPU
     * pass. No per-node forwardMat multiplication or DPR division needed here.
     *
     * Round to whole artboard units before comparing to avoid triggering AX
     * layout notifications from sub-unit floating-point animation jitter.
     */
    applyPosition(el, node, parentArtboardLeft, parentArtboardTop) {
        // Clamp each node's rect to the artboard viewport before computing CSS.
        // Without this, nodes whose artboard bounds exceed the artboard (e.g. a
        // scroll list container whose height is the full content, not the viewport)
        // produce CSS heights that overflow the transform container. WebKit then
        // unions all descendant AX rects and extends the container's AX origin
        // above the canvas regardless of overflow:hidden on ancestors.
        const ab = this._artboardBounds;
        const clampedMinX = Math.max(node.minX, ab.minX);
        const clampedMinY = Math.max(node.minY, ab.minY);
        const clampedMaxX = Math.min(node.maxX, ab.maxX);
        const clampedMaxY = Math.min(node.maxY, ab.maxY);
        const elLeft = clampedMinX - parentArtboardLeft;
        const elTop = clampedMinY - parentArtboardTop;
        const elWidth = Math.max(0, clampedMaxX - clampedMinX);
        const elHeight = Math.max(0, clampedMaxY - clampedMinY);
        const tx = Math.round(elLeft);
        const ty = Math.round(elTop);
        const pxWidth = Math.round(elWidth) + "px";
        const pxHeight = Math.round(elHeight) + "px";
        // Use left/top layout properties for positioning. VoiceOver reliably
        // handles layout position + a single ancestor CSS transform (the transform
        // container). Chaining CSS transforms across multiple stacking contexts
        // (transform container → node identity → item translate) caused VoiceOver
        // to compute the correct SIZE but wrong POSITION. Artboard clamping above
        // guarantees tx/ty are always ≥ 0, so the negative-top overflow problem
        // that originally prompted the switch to CSS transforms no longer applies.
        const pxLeft = tx + "px";
        const pxTop = ty + "px";
        if (el.style.left !== pxLeft)
            el.style.left = pxLeft;
        if (el.style.top !== pxTop)
            el.style.top = pxTop;
        if (el.style.width !== pxWidth)
            el.style.width = pxWidth;
        if (el.style.height !== pxHeight)
            el.style.height = pxHeight;
        // Clear any CSS transform from a previous render pass.
        if (el.style.transform)
            el.style.transform = "";
        if (node.role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.text) {
            this.pendingTextGeometry.push(el);
        }
    }
    /**
     * Scale each queued text span to fit its layout box, batched so a frame
     * pays at most one synchronous layout: all measurement-reset writes first,
     * then all rect reads, then all transform writes. Interleaving
     * write→read→write per node would force a reflow per text node instead.
     *
     * Nodes whose box size and text are unchanged since the last pass are
     * skipped entirely (their existing transform is still correct — the scale
     * is a ratio of two rects, so ancestor transform changes cancel out).
     */
    flushTextGeometry() {
        if (this.pendingTextGeometry.length === 0)
            return;
        // Phase 1 — writes: reset spans to their natural size for measurement.
        // The previous pass's scale must be cleared, or the rect reads below
        // would measure the scaled span and compound the correction.
        const toMeasure = [];
        for (const host of this.pendingTextGeometry) {
            const span = host.querySelector(":scope > span") ?? host;
            const key = `${host.style.width}|${host.style.height}|${span.textContent}`;
            if (this.textGeometryKeys.get(host) === key)
                continue;
            span.style.width = "auto";
            span.style.height = "auto";
            span.style.transformOrigin = "0 0";
            span.style.transform = "";
            toMeasure.push({ host, span, key });
        }
        this.pendingTextGeometry.length = 0;
        // Phase 2 — reads: one layout pass covers every rect measurement.
        const transforms = toMeasure.map(({ host, span }) => {
            const parentRect = host.getBoundingClientRect();
            const natural = span.getBoundingClientRect();
            if (natural.width > 0 && natural.height > 0) {
                const scaleX = parentRect.width / natural.width;
                const scaleY = parentRect.height / natural.height;
                return `scale(${scaleX}, ${scaleY})`;
            }
            return "none";
        });
        // Phase 3 — writes: apply all transforms.
        for (let i = 0; i < toMeasure.length; i++) {
            const { host, span, key } = toMeasure[i];
            span.style.transform = transforms[i];
            this.textGeometryKeys.set(host, key);
        }
    }
    // ---- Transform container ----
    /**
     * Creates (on first call) and updates the artboard-space transform container.
     *
     * The container is sized to the artboard dimensions and carries a CSS
     * `transform: matrix(...)` that maps artboard coordinates to the canvas's CSS box
     * (forwardMat in backing-store pixels, scaled by CSS size / backing-store size). All semantic
     * node elements are children of this container and use raw artboard
     * coordinates as their CSS `left/top/width/height`, so the CSS compositor
     * applies the artboard→screen mapping in one pass.
     */
    syncTransformContainer(forwardMat, dpr, artboardBounds) {
        if (!this.transformContainer) {
            const tc = document.createElement("div");
            tc.style.cssText = [
                "position:absolute",
                "top:0",
                "left:0",
                // overflow:visible — artboard viewport clamping is done per-node in
                // applyPosition
                "overflow:visible",
                "pointer-events:none",
                "transform-origin:0 0",
            ].join(";");
            this.container.appendChild(tc);
            this.transformContainer = tc;
        }
        const w = artboardBounds.maxX - artboardBounds.minX;
        const h = artboardBounds.maxY - artboardBounds.minY;
        this.transformContainer.style.width = Math.round(w) + "px";
        this.transformContainer.style.height = Math.round(h) + "px";
        // Backing-store pixels → CSS pixels. Measured rather than 1/dpr: a canvas can be
        // stretched by CSS, or have a stale backing store after a resize, and the drawn
        // content follows the CSS box either way. Equal to 1/dpr when they match.
        const cssWidth = this.lastCanvasPositioning.width;
        const cssHeight = this.lastCanvasPositioning.height;
        const fallback = 1 / (dpr || 1);
        const sx = this.canvas.width > 0 && cssWidth > 0 ? cssWidth / this.canvas.width : fallback;
        const sy = this.canvas.height > 0 && cssHeight > 0 ? cssHeight / this.canvas.height : fallback;
        const a = forwardMat.xx * sx;
        const b = forwardMat.xy * sy;
        const c = forwardMat.yx * sx;
        const d = forwardMat.yy * sy;
        const tx = forwardMat.tx * sx;
        const ty = forwardMat.ty * sy;
        this.transformContainer.style.transform =
            `matrix(${a},${b},${c},${d},${tx},${ty})`;
    }
}
// ---------------------------------------------------------------------------
// Static helpers (module-private)
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// ARIA attribute eligibility — role sets
//
// Each set lists the Rive roles for which a given ARIA attribute is valid per
// WAI-ARIA 1.2 ("Used in roles" + "Inherits into roles"). The trait-gated
// blocks in applyAttributes check these before setting an attribute so that
// C++ nodes with unexpected trait combinations never produce invalid markup.
//
// To add a new role: append it to the relevant set(s) here — no other changes
// needed in applyAttributes.
// ---------------------------------------------------------------------------
/** aria-expanded: button, link, checkbox, switch (inherits button), tab. */
const ARIA_EXPANDED_ROLES = new Set([
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.button,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.link,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.checkbox,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.switchControl,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tab,
]);
/**
 * aria-selected: tab is the only role in our current set that natively
 * supports it. Tab is also handled by an explicit unconditional branch in
 * applyAttributes (ARIA requires it there regardless of Selectable trait), but
 * the set still lists it so the constraint is visible in one place.
 */
const ARIA_SELECTED_ROLES = new Set([
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tab,
]);
/** aria-checked: checkbox, radio, switch. */
const ARIA_CHECKED_ROLES = new Set([
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.checkbox,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.radioButton,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.switchControl,
]);
/**
 * aria-checked="mixed": checkbox only. ARIA defines checkbox as three-valued
 * (true/false/mixed) but radio and switch as two-valued (true/false), so an
 * indeterminate check state degrades to false for those roles rather than
 * emitting a value they do not support.
 */
const ARIA_MIXED_ROLES = new Set([
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.checkbox,
]);
/**
 * aria-pressed: button only. switch is a button subclass in ARIA but uses
 * aria-checked (not aria-pressed) for its on/off state — it is intentionally
 * excluded here and handled separately in the Toggleable block.
 */
const ARIA_PRESSED_ROLES = new Set([
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.button,
]);
/** aria-required: checkbox, textbox, radiogroup. */
const ARIA_REQUIRED_ROLES = new Set([
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.checkbox,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.textField,
    _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.radioGroup,
]);
// ---------------------------------------------------------------------------
/** Style for visually-hidden description spans used with aria-describedby. */
const DESC_SPAN_STYLE = [
    "position:absolute",
    "width:1px",
    "height:1px",
    "overflow:hidden",
    "pointer-events:none",
    "left:-9999px",
].join(";");
const BASE_NODE_STYLE = [
    "position:absolute",
    "pointer-events:none",
    "box-sizing:border-box",
    "overflow:visible",
    "margin:0",
    "padding:0",
    "transform-origin: 0px 0px 0px",
    "border:none",
    "background:transparent",
    "color:transparent",
    // "list-style:none",
].join(";");
const SPAN_EXP = [
    "display:inline-block",
    "white-space:nowrap",
    "pointer-events:none",
].join(";");
/**
 * Attribute writers that skip same-value mutations. Even a no-op setAttribute
 * fires a mutation record, and whether AX layers dedupe those is
 * browser-specific — skipping the write is the only browser-proof guard.
 */
function setAttr(el, attr, value) {
    if (el.getAttribute(attr) !== value)
        el.setAttribute(attr, value);
}
function removeAttr(el, attr) {
    if (el.hasAttribute(attr))
        el.removeAttribute(attr);
}
function setBoolAttr(el, attr, value) {
    setAttr(el, attr, value ? "true" : "false");
}
/** Roles that receive click/Enter/Space action handlers. */
function isClickableRole(role) {
    switch (role) {
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.button:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.link:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.checkbox:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.switchControl:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tab:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.radioButton:
            return true;
        default:
            return false;
    }
}
/** Roles that receive tabindex="-1" for programmatic/AT focus (not Tab order). */
function isInteractiveRole(role) {
    switch (role) {
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.button:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.link:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.checkbox:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.switchControl:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.slider:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tab:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.radioButton:
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.textField:
            return true;
        default:
            return false;
    }
}
/**
 * A modal/alert dialog: alertDialog is always modal per WAI-ARIA, a plain
 * dialog only when the Modal state flag is set.
 */
function isModalDialogRole(role, flags) {
    return (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.alertDialog ||
        (role === _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.dialog && (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasState)(flags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticState.Modal)));
}
/** Whether a node can receive focus: an interactive role or the Focusable trait. */
function isFocusableNode(node) {
    return (isInteractiveRole(node.role) ||
        (0,_types__WEBPACK_IMPORTED_MODULE_2__.hasTrait)(node.traitFlags, _types__WEBPACK_IMPORTED_MODULE_2__.SemanticTrait.Focusable));
}
/**
 * Choose an HTML tag for a given role. Prefer native semantic elements
 * where they exist — screen readers treat them more reliably than
 * generic elements with ARIA role overrides.
 */
function tagForRole(role) {
    switch (role) {
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.link:
            return "a";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.text:
            // The outer div is the positioned AX element VoiceOver measures for its
            // highlight box. The text itself lives in a child <span> (see createElement).
            return "div";
        default:
            return "div";
    }
}
/**
 * Maps a Rive SemanticRole to an ARIA `role` attribute value.
 * Returns null for roles that don't need an explicit role attribute here
 * (e.g. text nodes use an outer div + inner span with textContent; heading
 * role is applied separately when headingLevel > 0).
 */
function ariaRoleForSemantic(role) {
    switch (role) {
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.none:
            // TODO: Role "none" removes the node from the accessibility tree. For now, setting to Group, but maybe we want to switch to "none"
            // or "presentation".
            return "group";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.button:
            return "button";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.link:
            return null; // native <a>
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.checkbox:
            return "checkbox";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.switchControl:
            return "switch";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.slider:
            return "slider";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.textField:
            return "textbox";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.image:
            return "img";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.group:
            return "group";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.list:
            return "list";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.listItem:
            return "listitem";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tab:
            return "tab";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.tabList:
            return "tablist";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.dialog:
            return "dialog";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.alertDialog:
            return "alertdialog";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.radioGroup:
            return "radiogroup";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.radioButton:
            return "radio";
        case _types__WEBPACK_IMPORTED_MODULE_2__.SemanticRole.text:
            // Text nodes use <span>; heading role is applied separately
            // when headingLevel > 0.
            return null;
        default:
            return null;
    }
}


/***/ }),
/* 13 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   claimKeyEvent: () => (/* binding */ claimKeyEvent),
/* harmony export */   isKeyEventClaimed: () => (/* binding */ isKeyEventClaimed)
/* harmony export */ });
const claimed = new WeakSet();
/**
 * Marks a key event as handled by a semantic overlay widget (and prevents its
 * default), so the Rive keyboard handler leaves it alone. A plain
 * `defaultPrevented` check can't tell these apart from host-page handlers.
 */
function claimKeyEvent(event) {
    event.preventDefault();
    claimed.add(event);
}
function isKeyEventClaimed(event) {
    return claimed.has(event);
}


/***/ }),
/* 14 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   canvasOffset: () => (/* binding */ canvasOffset)
/* harmony export */ });
/**
 * Canvas offset within its offsetParent, minus the scroll of ancestors in between (they
 * move the canvas, not absolutely positioned siblings).
 */
function canvasOffset(canvas) {
    let top = canvas.offsetTop;
    let left = canvas.offsetLeft;
    const offsetParent = canvas.offsetParent;
    if (!offsetParent)
        return { top, left };
    for (let el = canvas.parentElement; el && el !== offsetParent; el = el.parentElement) {
        top -= el.scrollTop;
        left -= el.scrollLeft;
    }
    return { top, left };
}


/***/ }),
/* 15 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AudioAssetWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.AudioAssetWrapper),
/* harmony export */   AudioWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.AudioWrapper),
/* harmony export */   BLANK_URL: () => (/* reexport safe */ _sanitizeUrl__WEBPACK_IMPORTED_MODULE_3__.BLANK_URL),
/* harmony export */   CustomFileAssetLoaderWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.CustomFileAssetLoaderWrapper),
/* harmony export */   FileAssetWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.FileAssetWrapper),
/* harmony export */   FileFinalizer: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.FileFinalizer),
/* harmony export */   FocusSessionState: () => (/* reexport safe */ _registerKeyboardInteractions__WEBPACK_IMPORTED_MODULE_1__.FocusSessionState),
/* harmony export */   FontAssetWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.FontAssetWrapper),
/* harmony export */   FontWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.FontWrapper),
/* harmony export */   GamepadInteractions: () => (/* reexport safe */ _gamepadInteractions__WEBPACK_IMPORTED_MODULE_2__.GamepadInteractions),
/* harmony export */   ImageAssetWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.ImageAssetWrapper),
/* harmony export */   ImageWrapper: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.ImageWrapper),
/* harmony export */   KeyboardInteractions: () => (/* reexport safe */ _registerKeyboardInteractions__WEBPACK_IMPORTED_MODULE_1__.KeyboardInteractions),
/* harmony export */   RiveFont: () => (/* reexport safe */ _riveFont__WEBPACK_IMPORTED_MODULE_5__.RiveFont),
/* harmony export */   createFinalization: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.createFinalization),
/* harmony export */   finalizationRegistry: () => (/* reexport safe */ _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__.finalizationRegistry),
/* harmony export */   registerTouchInteractions: () => (/* reexport safe */ _registerTouchInteractions__WEBPACK_IMPORTED_MODULE_0__.registerTouchInteractions),
/* harmony export */   sanitizeUrl: () => (/* reexport safe */ _sanitizeUrl__WEBPACK_IMPORTED_MODULE_3__.sanitizeUrl)
/* harmony export */ });
/* harmony import */ var _registerTouchInteractions__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(16);
/* harmony import */ var _registerKeyboardInteractions__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(18);
/* harmony import */ var _gamepadInteractions__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(21);
/* harmony import */ var _sanitizeUrl__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(23);
/* harmony import */ var _finalizationRegistry__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(24);
/* harmony import */ var _riveFont__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(25);








/***/ }),
/* 16 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   registerTouchInteractions: () => (/* binding */ registerTouchInteractions)
/* harmony export */ });
/* harmony import */ var _wheelMomentum__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(17);

// A detented wheel reports lines; the runtime wants pixels.
const PIXELS_PER_LINE = 16;
// ScrollPhase.update and ScrollPhase.momentum. The DOM reports no gesture
// phase, so the runtime closes the gesture once it goes quiet.
const SCROLL_PHASE_UPDATE = 1;
const SCROLL_PHASE_MOMENTUM = 3;
/**
 * Pointer state per canvas. It outlives a single registration, because Rive
 * re-registers the listeners (on play and pause) while a finger can still be
 * down, or between a right press and its context menu event.
 */
const touchStateByCanvas = new WeakMap();
/**
 * Extracts ClientCoordinates from a TouchList, respecting multi-touch vs.
 * single-touch mode. In single-touch mode, only the touch matching
 * primaryTouchId is returned (or the first touch when primaryTouchId is null).
 */
const getTouchCoordinates = (changedTouches, enableMultiTouch, primaryTouchId) => {
    const coordinates = [];
    if (enableMultiTouch) {
        for (let i = 0; i < changedTouches.length; i++) {
            const touch = changedTouches[i];
            coordinates.push({
                clientX: touch.clientX,
                clientY: touch.clientY,
                identifier: touch.identifier,
            });
        }
    }
    else {
        // In "single-touch mode", only track the primary finger identified at touchstart.
        // Search changedTouches for the touch matching the recorded primary touch identifier, or (on initial touchstart)
        // take the first available touch identifier.
        let primaryTouch = primaryTouchId !== null
            ? Array.from(changedTouches).find((t) => t.identifier === primaryTouchId) ?? null
            : changedTouches[0];
        if (primaryTouch) {
            coordinates.push({
                clientX: primaryTouch.clientX,
                clientY: primaryTouch.clientY,
                identifier: primaryTouch.identifier,
            });
        }
    }
    return coordinates;
};
/** Rive's PointerButton values, which differ from the DOM's MouseEvent.button. */
const RivePointerButton = {
    primary: 0,
    secondary: 1,
    middle: 2,
};
/**
 * The runtime's PointerButton for each DOM MouseEvent.button (left 0,
 * middle 1, right 2), which numbers middle and right the other way round.
 */
const DOM_TO_POINTER_BUTTON = [
    RivePointerButton.primary, // DOM 0: left
    RivePointerButton.middle, // DOM 1: middle
    RivePointerButton.secondary, // DOM 2: right
];
/**
 * The pointer button a press or release is for, as the runtime numbers them.
 * Touch is always primary. Null for buttons a listener can't be bound to, such
 * as back and forward.
 */
const pointerButtonOf = (event) => event instanceof MouseEvent
    ? (DOM_TO_POINTER_BUTTON[event.button] ?? null)
    : RivePointerButton.primary;
/**
 * Returns the clientX and clientY properties from touch or mouse events. Also
 * calls preventDefault() on the event if it is a touchstart or touchmove to prevent
 * scrolling the page on mobile devices
 * @param event - Either a TouchEvent or a MouseEvent
 * @param isTouchScrollEnabled - Whether touch scrolling is enabled
 * @param enableMultiTouch - Whether to process multiple simultaneous touches
 * @param primaryTouchId - When working with single touches, only process the touch
 *   with this identifier. Pass null to accept any touch (used during touchstart to
 *   capture the first finger down).
 * @returns - Coordinates of the clientX and clientY properties from the touch/mouse event
 */
const getClientCoordinates = (event, isTouchScrollEnabled, enableMultiTouch, primaryTouchId) => {
    const touchEvent = event;
    if (touchEvent.changedTouches?.length) {
        // This flag, if false, prevents touch events on the canvas default behavior
        // which may prevent scrolling if a drag motion on the canvas is performed
        if (!isTouchScrollEnabled && ["touchstart", "touchmove"].includes(event.type)) {
            event.preventDefault();
        }
        return getTouchCoordinates(touchEvent.changedTouches, enableMultiTouch, primaryTouchId);
    }
    return [
        {
            clientX: event.clientX,
            clientY: event.clientY,
            identifier: 0,
        },
    ];
};
/**
 * Registers mouse move/up/down and wheel callback handlers on the canvas to send meaningful
 * coordinates to the state machine pointer move/up/down/scroll functions based on cursor
 * interaction
 */
const registerTouchInteractions = ({ canvas, artboard, stateMachines = [], renderer, rive, fit, alignment, isTouchScrollEnabled = false, dispatchPointerExit = true, enableMultiTouch = false, layoutScaleFactor = 1.0, advanceAndDrain, wake, summonKeyboard, isTextProxyFocused, }) => {
    if (!canvas ||
        !stateMachines.length ||
        !renderer ||
        !rive ||
        !artboard ||
        typeof window === "undefined") {
        return null;
    }
    // A gesture latched before the previous listeners came down (a pause, say)
    // never reached its idle timeout, and would take the next wheel wherever
    // it lands. These instances are live here; at teardown they may not be.
    for (const stateMachine of stateMachines) {
        stateMachine.cancelScroll();
    }
    /**
     * After a touchend event, some browsers may fire synthetic mouse events
     * (mouseover, mousedown, mousemove, mouseup) if the touch interaction did not cause
     * any default action (such as scrolling).
     *
     * This is done to simulate the behavior of a mouse for applications that do not support
     * touch events.
     *
     * We're keeping track of the previous event to not send the synthetic mouse events if the
     * touch event was a click (touchstart -> touchend).
     *
     * Emulated events only occur when `isTouchScrollEnabled` is true; when false,
     * touchstart is default-prevented, which suppresses them.
     * Emulated mousedown is prevented while the proxy is focused, or it would blur it and
     * drop the keyboard.
     **/
    let _prevEventType = null;
    let _syntheticEventsActive = false;
    /**
     * primaryTouchId: when enableMultiTouch is false ("single-touch mode"),
     * we track the identifier of the first finger that touched down. All
     * subsequent touch events are filtered to this identifier so that a second
     * finger moving cannot displace the tracked pointer position. Reset to null
     * when the primary finger lifts (or touchcancel is called).
     *
     * touches: a cancel may report no position, or none at all for some
     * touches, so it ends them where they were last seen.
     */
    const _touchState = touchStateByCanvas.get(canvas) ?? {
        touches: new Map(),
        primaryTouchId: null,
        secondaryPressTaken: false,
    };
    touchStateByCanvas.set(canvas, _touchState);
    const _activeTouches = _touchState.touches;
    /**
     * A finger can lift while no listeners are registered (after stop(), say),
     * so its touchend never arrives. A touchstart or touchmove lists every
     * finger still down in `touches`; forget the rest.
     */
    const forgetLiftedTouches = ({ touches, changedTouches }) => {
        if (!touches) {
            return;
        }
        const down = new Set();
        for (let i = 0; i < touches.length; i++) {
            down.add(touches[i].identifier);
        }
        for (let i = 0; i < (changedTouches?.length ?? 0); i++) {
            down.add(changedTouches[i].identifier);
        }
        _activeTouches.forEach((_, identifier) => {
            if (!down.has(identifier)) {
                _activeTouches.delete(identifier);
            }
        });
        if (_touchState.primaryTouchId !== null &&
            !down.has(_touchState.primaryTouchId)) {
            _touchState.primaryTouchId = null;
        }
    };
    /**
     * Maps client-space points into Artboard space through the fit and alignment
     * of the canvas.
     */
    const mapToArtboard = (boundingRect, points) => {
        const forwardMatrix = rive.computeAlignment(fit, alignment, {
            minX: 0,
            minY: 0,
            maxX: boundingRect.width,
            maxY: boundingRect.height,
        }, artboard.bounds, layoutScaleFactor);
        const invertedMatrix = new rive.Mat2D();
        forwardMatrix.invert(invertedMatrix);
        const mapped = points.map(({ clientX, clientY }) => {
            const canvasX = clientX - boundingRect.left;
            const canvasY = clientY - boundingRect.top;
            const canvasCoordinatesVector = new rive.Vec2D(canvasX, canvasY);
            const transformedVector = rive.mapXY(invertedMatrix, canvasCoordinatesVector);
            const point = { x: transformedVector.x(), y: transformedVector.y() };
            transformedVector.delete();
            canvasCoordinatesVector.delete();
            return point;
        });
        invertedMatrix.delete();
        forwardMatrix.delete();
        return mapped;
    };
    const processEventCallback = (event) => {
        // Exit early out of all synthetic mouse events
        // https://stackoverflow.com/questions/9656990/how-to-prevent-simulated-mouse-events-in-mobile-browsers
        // https://stackoverflow.com/questions/25572070/javascript-touchend-versus-click-dilemma
        if (_syntheticEventsActive && event instanceof MouseEvent) {
            if (event.type === "mousedown" && isTextProxyFocused?.()) {
                event.preventDefault();
            }
            // Synthetic event finished
            if (event.type == "mouseup") {
                _syntheticEventsActive = false;
            }
            return;
        }
        // Test if it's a "touch click". This could cause the browser to send
        // synthetic mouse events.
        _syntheticEventsActive =
            isTouchScrollEnabled &&
                event.type === "touchend" &&
                _prevEventType === "touchstart";
        _prevEventType = event.type;
        const boundingRect = event.currentTarget.getBoundingClientRect();
        if (event.type === "touchstart" || event.type === "touchmove") {
            forgetLiftedTouches(event);
        }
        // On touchstart in single-touch mode, record the first new finger as the primary
        // touch if we aren't already tracking one.
        if (!enableMultiTouch && event.type === "touchstart" && _touchState.primaryTouchId === null) {
            const firstTouch = event.changedTouches?.[0];
            if (firstTouch) {
                _touchState.primaryTouchId = firstTouch.identifier;
            }
        }
        const coordinateSets = getClientCoordinates(event, isTouchScrollEnabled, enableMultiTouch, enableMultiTouch ? null : _touchState.primaryTouchId);
        const positionedSets = coordinateSets.filter((coordinateSet) => coordinateSet.clientX || coordinateSet.clientY);
        mapToArtboard(boundingRect, positionedSets).forEach((point, i) => {
            positionedSets[i].transformedX = point.x;
            positionedSets[i].transformedY = point.y;
        });
        // Only a touchstart the scene saw starts tracking a touch, so a finger
        // that single-touch mode ignored can never be ended by a cancel. Any
        // finger that lifts stops being tracked, whether or not the scene saw it.
        if (event.type === "touchend") {
            const lifted = event.changedTouches ?? [];
            for (let i = 0; i < lifted.length; i++) {
                _activeTouches.delete(lifted[i].identifier);
            }
        }
        else if (event.type === "touchstart" || event.type === "touchmove") {
            coordinateSets.forEach(({ clientX, clientY, identifier }) => {
                const tracked = _activeTouches.has(identifier);
                if (event.type === "touchstart" && !tracked) {
                    _activeTouches.set(identifier, { clientX, clientY });
                }
                else if (tracked && (clientX || clientY)) {
                    _activeTouches.set(identifier, { clientX, clientY });
                }
            });
        }
        const button = pointerButtonOf(event);
        switch (event.type) {
            /**
             * There's a 2px buffer for a hitRadius when translating the pointer coordinates
             * down to the state machine. In cases where the hitbox is about that much away
             * from the Artboard border, we don't have exact precision on determining pointer
             * exit. We're therefore adding to the translated coordinates on mouseout of a canvas
             * to ensure that we report the mouse has truly exited the hitarea.
             * https://github.com/rive-app/rive-cpp/blob/master/src/animation/state_machine_instance.cpp#L336
             *
             */
            case "mouseout":
                for (const stateMachine of stateMachines) {
                    if (dispatchPointerExit) {
                        coordinateSets.forEach((coordinateSet) => {
                            stateMachine.pointerExit(coordinateSet.transformedX, coordinateSet.transformedY, coordinateSet.identifier);
                        });
                    }
                    else {
                        coordinateSets.forEach((coordinateSet) => {
                            stateMachine.pointerMove(coordinateSet.transformedX, coordinateSet.transformedY, coordinateSet.identifier);
                        });
                    }
                }
                wake?.();
                break;
            // Pointer moving/hovering on the canvas
            case "touchmove":
            case "mouseover":
            case "mousemove": {
                for (const stateMachine of stateMachines) {
                    coordinateSets.forEach((coordinateSet) => {
                        stateMachine.pointerMove(coordinateSet.transformedX, coordinateSet.transformedY, coordinateSet.identifier);
                    });
                }
                wake?.();
                break;
            }
            // Pointer click initiated but not released yet on the canvas
            case "touchstart":
            case "mousedown": {
                if (button === null) {
                    break;
                }
                _touchState.secondaryPressTaken = false;
                for (const stateMachine of stateMachines) {
                    coordinateSets.forEach(({ transformedX, transformedY, identifier }) => {
                        // Another button's press goes only where something listens for
                        // it. Elsewhere it belongs to the browser, whose context menu
                        // can keep the release, and would hold the pointer down.
                        if (button !== RivePointerButton.primary &&
                            !stateMachine.listensToButtonAt(transformedX, transformedY, button)) {
                            return;
                        }
                        stateMachine.pointerDown(transformedX, transformedY, identifier, button);
                        _touchState.secondaryPressTaken || (_touchState.secondaryPressTaken = button === RivePointerButton.secondary);
                    });
                }
                // Advance the state machine immediately so pointer down(s) takes effect synchronously
                advanceAndDrain(0, { pointerDown: true });
                break;
            }
            // Pointer click released on the canvas
            case "touchend": {
                for (const stateMachine of stateMachines) {
                    coordinateSets.forEach((coordinateSet) => {
                        stateMachine.pointerUp(coordinateSet.transformedX, coordinateSet.transformedY, coordinateSet.identifier);
                        stateMachine.pointerExit(coordinateSet.transformedX, coordinateSet.transformedY, coordinateSet.identifier);
                    });
                }
                // Advance the state machine immediately so pointer up(s) takes effect synchronously
                advanceAndDrain(0);
                // Still inside the touch gesture — summon the keyboard if the tap focused a
                // text input
                summonKeyboard?.();
                // Release the primary touch lock once that finger lifts so the next
                // touchstart can claim a new primary finger.
                if (!enableMultiTouch &&
                    coordinateSets.some((c) => c.identifier === _touchState.primaryTouchId)) {
                    _touchState.primaryTouchId = null;
                }
                break;
            }
            case "mouseup": {
                if (button === null) {
                    break;
                }
                for (const stateMachine of stateMachines) {
                    coordinateSets.forEach((coordinateSet) => {
                        stateMachine.pointerUp(coordinateSet.transformedX, coordinateSet.transformedY, coordinateSet.identifier, button);
                    });
                }
                // Advance the state machine immediately so pointer up(s) takes effect synchronously
                advanceAndDrain(0);
                summonKeyboard?.();
                break;
            }
            default:
        }
    };
    /**
     * The browser cancels a touch when the system takes the gesture: a home
     * indicator or edge swipe, an app switch, an alert. Each cancelled touch
     * gets pointerUp then pointerExit, like a lifted finger, so anything
     * waiting for the release doesn't stay pressed. It skips the tap-only side
     * effects (keyboard, emulated mouse events). A page scroll does not cancel
     * the touch in iOS Safari or Android Chrome (it ends with a touchend), so
     * this holds with touch scrolling enabled too.
     */
    const touchCancelCallback = (event) => {
        const cancelled = new Set();
        const changedTouches = event.changedTouches ?? [];
        for (let i = 0; i < changedTouches.length; i++) {
            const { identifier, clientX, clientY } = changedTouches[i];
            // Touches the scene never saw (a secondary finger in single-touch
            // mode, or one that already ended) are not tracked.
            if (!_activeTouches.has(identifier)) {
                continue;
            }
            cancelled.add(identifier);
            if (clientX || clientY) {
                _activeTouches.set(identifier, { clientX, clientY });
            }
        }
        // A cancel can name only some of the touches, or none. `touches` lists
        // every finger still down, so end any tracked touch missing from it.
        const down = new Set();
        const touches = event.touches ?? [];
        for (let i = 0; i < touches.length; i++) {
            down.add(touches[i].identifier);
        }
        _activeTouches.forEach((_, identifier) => {
            if (!down.has(identifier)) {
                cancelled.add(identifier);
            }
        });
        if (_touchState.primaryTouchId === null ||
            cancelled.has(_touchState.primaryTouchId)) {
            _touchState.primaryTouchId = null;
        }
        if (!cancelled.size) {
            return;
        }
        const identifiers = Array.from(cancelled);
        const points = mapToArtboard(event.currentTarget.getBoundingClientRect(), identifiers.map((identifier) => _activeTouches.get(identifier)));
        identifiers.forEach((identifier) => _activeTouches.delete(identifier));
        for (const stateMachine of stateMachines) {
            identifiers.forEach((identifier, i) => {
                const { x, y } = points[i];
                stateMachine.pointerUp(x, y, identifier);
                stateMachine.pointerExit(x, y, identifier);
            });
        }
        // Advance immediately so the release takes effect synchronously
        advanceAndDrain(0);
    };
    /**
     * Keeps the browser's context menu from opening where the content listens
     * to the secondary button, so a right click there goes to Rive alone.
     * Elsewhere the menu opens as usual.
     */
    const contextMenuCallback = (event) => {
        // The press may have moved or hidden its listener before this event, so
        // a right press Rive took keeps the menu closed even with nothing there now.
        if (_touchState.secondaryPressTaken) {
            _touchState.secondaryPressTaken = false;
            event.preventDefault();
            return;
        }
        const [point] = mapToArtboard(event.currentTarget.getBoundingClientRect(), [event]);
        if (stateMachines.some((stateMachine) => stateMachine.listensToButtonAt(point.x, point.y, RivePointerButton.secondary))) {
            event.preventDefault();
        }
    };
    /**
     * Forwards wheel and trackpad scrolling to the state machines. The page keeps
     * the wheel unless a scroll view actually moves, so it still scrolls when
     * Rive has nothing to scroll or a view sits at its edge.
     */
    const wheelMomentum = new _wheelMomentum__WEBPACK_IMPORTED_MODULE_0__.WheelMomentumDetector();
    const wheelCallback = (event) => {
        // Pinch zoom arrives as a ctrl+wheel and belongs to the page. A wheel that
        // can't be cancelled is part of a sequence the page is already scrolling;
        // taking it too would move both.
        if (event.ctrlKey || !event.cancelable) {
            wheelMomentum.reset();
            return;
        }
        // Read before the deltas: Firefox reports pixels once a delta has been
        // read first.
        const deltaMode = event.deltaMode;
        let deltaX = event.deltaX;
        let deltaY = event.deltaY;
        // Shift+wheel scrolls sideways. Most browsers already report it on the x
        // axis; a vertical-only view would decline it on y.
        if (event.shiftKey && !deltaX) {
            deltaX = deltaY;
            deltaY = 0;
        }
        const boundingRect = event.currentTarget.getBoundingClientRect();
        // A page is the canvas's visible size, the nearest the host can get to the
        // scroll view's own.
        const toPixelsX = deltaMode === WheelEvent.DOM_DELTA_LINE
            ? PIXELS_PER_LINE
            : deltaMode === WheelEvent.DOM_DELTA_PAGE
                ? boundingRect.width
                : 1;
        const toPixelsY = deltaMode === WheelEvent.DOM_DELTA_LINE
            ? PIXELS_PER_LINE
            : deltaMode === WheelEvent.DOM_DELTA_PAGE
                ? boundingRect.height
                : 1;
        // The DOM reports how far to scroll; the runtime wants how far content
        // travels.
        const scrollX = -deltaX * toPixelsX;
        const scrollY = -deltaY * toPixelsY;
        if (!scrollX && !scrollY) {
            return;
        }
        // Mapping both ends of the delta keeps only the scale of the fit.
        const [position, moved] = mapToArtboard(boundingRect, [
            { clientX: event.clientX, clientY: event.clientY },
            { clientX: event.clientX + scrollX, clientY: event.clientY + scrollY },
        ]);
        // The DOM never says whether a pixel delta came from a trackpad, so it
        // counts as precise either way, as it does in the browser's own scrolling.
        const precise = deltaMode === WheelEvent.DOM_DELTA_PIXEL;
        const timeStamp = event.timeStamp / 1000;
        // Momentum bounces at the end of a scroll view; the fingers stretch it.
        let phase = SCROLL_PHASE_UPDATE;
        if (!precise) {
            wheelMomentum.reset();
        }
        else if (wheelMomentum.isMomentum(event, deltaX, deltaY)) {
            phase = SCROLL_PHASE_MOMENTUM;
        }
        // A latched state machine owns the rest of its gesture, even past its edge.
        const latched = stateMachines.filter((sm) => sm.hasScrollLatch());
        const ordered = latched.concat(stateMachines.filter((sm) => latched.indexOf(sm) === -1));
        const consumed = ordered.some((stateMachine) => stateMachine.pointerScroll(position.x, position.y, moved.x - position.x, moved.y - position.y, phase, precise, timeStamp, 0) !== 0);
        if (!consumed) {
            return;
        }
        event.preventDefault();
        // Advance now so the scroll lands on the next frame drawn.
        advanceAndDrain(0);
    };
    const callback = processEventCallback.bind(undefined);
    canvas.addEventListener("mouseover", callback);
    canvas.addEventListener("mouseout", callback);
    canvas.addEventListener("mousemove", callback);
    canvas.addEventListener("mousedown", callback);
    canvas.addEventListener("mouseup", callback);
    canvas.addEventListener("touchmove", callback, {
        passive: isTouchScrollEnabled,
    });
    canvas.addEventListener("touchstart", callback, {
        passive: isTouchScrollEnabled,
    });
    canvas.addEventListener("touchend", callback);
    canvas.addEventListener("touchcancel", touchCancelCallback);
    canvas.addEventListener("contextmenu", contextMenuCallback);
    // Not passive, or preventDefault could not keep the page from scrolling.
    canvas.addEventListener("wheel", wheelCallback, { passive: false });
    return () => {
        canvas.removeEventListener("mouseover", callback);
        canvas.removeEventListener("mouseout", callback);
        canvas.removeEventListener("mousemove", callback);
        canvas.removeEventListener("mousedown", callback);
        canvas.removeEventListener("mouseup", callback);
        canvas.removeEventListener("touchmove", callback);
        canvas.removeEventListener("touchstart", callback);
        canvas.removeEventListener("touchend", callback);
        canvas.removeEventListener("touchcancel", touchCancelCallback);
        canvas.removeEventListener("contextmenu", contextMenuCallback);
        canvas.removeEventListener("wheel", wheelCallback);
    };
};


/***/ }),
/* 17 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   WheelMomentumDetector: () => (/* binding */ WheelMomentumDetector)
/* harmony export */ });
// The runtime closes a scroll gesture after this long without events.
const GESTURE_GAP_MS = 100;
// Falls, and how far below the peak, before a stream counts as momentum.
const FALLING_EVENTS = 3;
const FALL_FROM_PEAK = 0.15;
// Rises in a row that mean fingers. One alone is two merged events.
const RISING_EVENTS = 2;
// Pixel deltas arrive rounded.
const JITTER = 1;
// Assumed slowest share momentum loses a second; a delta held longer is fingers.
const SLOWEST_DECAY = 0.6;
const HOLD_MARGIN = 1.5;
const SHORTEST_HOLD_MS = 50;
/** Tells the platform's momentum from the fingers in pixel wheel events. */
class WheelMomentumDetector {
    constructor() {
        this.lastTime = -Infinity;
        this.lastX = 0;
        this.lastY = 0;
        // The lowest delta since the last rise, and the peak it fell from.
        this.base = 0;
        this.peak = 0;
        this.falls = 0;
        this.rises = 0;
        this.heldSince = 0;
        this.momentum = false;
    }
    reset() {
        this.lastTime = -Infinity;
        this.momentum = false;
    }
    isMomentum(event, deltaX, deltaY) {
        // Browsers with WheelEvent.momentum know; the rest leave it to the deltas.
        if ("momentum" in event) {
            return event.momentum === true;
        }
        // Each axis rounds on its own, so the larger one is the size.
        const size = Math.max(Math.abs(deltaX), Math.abs(deltaY));
        const time = event.timeStamp;
        const newGesture = time - this.lastTime > GESTURE_GAP_MS ||
            deltaX * this.lastX + deltaY * this.lastY < 0;
        this.lastTime = time;
        this.lastX = deltaX;
        this.lastY = deltaY;
        if (newGesture) {
            this.restart(size, time);
            return false;
        }
        if (size > this.base + JITTER) {
            if (++this.rises >= RISING_EVENTS) {
                this.restart(size, time);
            }
            return this.momentum;
        }
        this.rises = 0;
        const longestHold = (HOLD_MARGIN * 1000) / (SLOWEST_DECAY * size);
        if (size < this.base) {
            this.falls++;
            this.base = size;
            this.heldSince = time;
        }
        else if (time - this.heldSince >
            Math.max(SHORTEST_HOLD_MS, longestHold)) {
            this.restart(size, time);
        }
        if (this.falls >= FALLING_EVENTS &&
            size <= this.peak - Math.max(2 * JITTER, FALL_FROM_PEAK * this.peak)) {
            this.momentum = true;
        }
        return this.momentum;
    }
    restart(size, time) {
        this.base = this.peak = size;
        this.falls = this.rises = 0;
        this.heldSince = time;
        this.momentum = false;
    }
}


/***/ }),
/* 18 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   FocusSessionState: () => (/* binding */ FocusSessionState),
/* harmony export */   KeyboardInteractions: () => (/* binding */ KeyboardInteractions)
/* harmony export */ });
/* harmony import */ var _keyMap__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(19);
/* harmony import */ var _semantics_claimedKeyEvents__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(13);
/* harmony import */ var _textInputProxy__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(20);



/**
 * Defaults suppressed while typing (scroll/navigate/submit). Tab is traversal's; proxy
 * Space returns earlier as a printable.
 */
const EDITING_NAV_CODES = new Set([
    "Space",
    "ArrowLeft",
    "ArrowRight",
    "ArrowUp",
    "ArrowDown",
    "Backspace",
    "Delete",
    "Home",
    "End",
    "Enter",
    "NumpadEnter",
]);
/** A keystroke that types a character (not a Ctrl/Cmd shortcut). */
function isPrintable(event) {
    return event.key.length === 1 && !event.ctrlKey && !event.metaKey;
}
function isArrowKey(key) {
    return (key === _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.left || key === _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.right || key === _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.up || key === _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.down);
}
/**
 * Alt/Ctrl/Meta arrows are browser/OS shortcuts (Alt+Left = back, Cmd+Arrow, etc.).
 * Shift is allowed: it is the spatial-navigation chord in Vivaldi/Opera.
 */
function hasShortcutModifier(event) {
    return event.altKey || event.ctrlKey || event.metaKey;
}
/**
 * Tracks the relationship between DOM focus inside this Rive focus domain (canvas or semantic overlay)
 * and Rive's internal focus for the current focus session.
 *
 * NotFocused   — DOM focus left the domain, Rive released focus internally, or Tab walked
 *                off the end of the tree. Keyboard input isn't ours, so Tab is ignored and
 *                reaches the next page element.
 * EntryPending — DOM focus is inside the domain but Rive holds no node yet, so the next Tab
 *                enters the focus tree. Set by pointer focus on the canvas, by assistive technology (AT) focus landing
 *                in the overlay, and by keyboard focus whose entry attempt found no eligible node.
 * RiveFocused  — a Rive node holds focus. Tab/Shift+Tab route to the Rive focus manager and stay
 *                inside the domain until either Rive reports focus ended (pollFocusState) or
 *                Tab walks off the edge of the tree (focusNext()/focusPrevious() returns false and
 *                Rive no longer holds focus).
 *
 * Keyboard focus on the canvas enters the tree immediately: onCanvasFocus infers direction from
 * where focus came from and goes straight to RiveFocused when a node accepts.
 */
var FocusSessionState;
(function (FocusSessionState) {
    FocusSessionState["NotFocused"] = "notFocused";
    FocusSessionState["EntryPending"] = "entryPending";
    FocusSessionState["RiveFocused"] = "riveFocused";
})(FocusSessionState || (FocusSessionState = {}));
/**
 * Manages keyboard and DOM focus interactions for Rive's focus domain (<canvas>, semantic
 * overlay, text input proxy). Owns the proxy and the text input session state.
 * Because keyboard events can apply on either part of the domain, we need to track what events we should
 * handle/intercept, and when to release focus back to the page outside of the domain.
 *
 * Tracks the canvas focus session state (focusSessionState) and routes
 * Tab/Shift+Tab to the Rive state machine's focus manager. Exposes shared
 * state as properties so the Rive render loop can read them directly.
 */
class KeyboardInteractions {
    constructor({ canvas, stateMachine, hasFocusNodes, getOverlayElement, onInput, }) {
        this.focusSessionState = FocusSessionState.NotFocused;
        /** Whether the canvas currently has browser DOM focus. */
        this.canvasHasFocus = false;
        /** After Tab exits the last Rive node, ignore keydowns until focus re-enters the focus domain. */
        this.focusDomainReleased = false;
        /** Overlay element currently wired with focusin/keydown listeners, if any. */
        this.currentOverlayElement = null;
        /** Codes whose keydown an overlay widget took, so their keyup is skipped too. */
        this.claimedKeyCodes = new Set();
        this.textInputSessionActive = false;
        /**
         * The proxy is always empty: copy Rive's selection; always preventDefault.
         */
        this.onCopy = (event) => {
            event.preventDefault();
            const selected = this.mainSm.selectedText();
            if (selected)
                event.clipboardData?.setData("text/plain", selected);
        };
        /**
         * Handles the canvas gaining browser focus. The behavior differs based on how focus was gained -
         *
         * Pointer-driven focus: the canvas now has focus but Rive holds nothing yet, so we move to EntryPending — this lets the
         * next Tab enter the focus tree even when the focus is pointer-driven
         *
         * Keyboard-driven focus: we enter the Rive focus tree immediately once canvas gains focus.
         * The direction is inferred from where focus came from: an element before the canvas in DOM order
         * means a forward Tab (focusNext), one after means a Shift+Tab (focusPrevious). :focus-visible
         * gates this so a click doesn't yank Rive focus to the first node on the focus event itself.
         */
        this.onCanvasFocus = (event) => {
            this.onInput();
            this.syncOverlayListener();
            this.canvasHasFocus = true;
            this.focusDomainReleased = false;
            if (this.isInFocusDomain(event.relatedTarget) ||
                !this.hasFocusNodes ||
                this.mainSm.focusState().hasFocus) {
                return;
            }
            this.focusSessionState = FocusSessionState.EntryPending;
            // Pointer focus waits for the user's next Tab (handled in onKeyDown). Keyboard focus enters now.
            if (!this.isKeyboardDrivenFocus())
                return;
            const forward = this.cameFromBeforeCanvas(event.relatedTarget);
            if (forward ? this.mainSm.focusNext() : this.mainSm.focusPrevious()) {
                this.focusSessionState = FocusSessionState.RiveFocused;
            }
        };
        /**
         * Marks internal state that the canvas has lost DOM focus. Do not actually clear
         * Rive focus though if:
         * 1. DOM focus is still within Rive domain (i.e., semantic overlay)
         * 2. Document just lost focus (i.e. tab switching)
         *
         * When we're not in either of those buckets, it's safe to call `clearFocus()` on the SMI.
         */
        this.onCanvasBlur = (event) => {
            this.onInput();
            // Must stay before the state reset because beginTextInputSession sets the session state and
            // then focuses the proxy, which synchronously blurs the canvas.
            if (this.inputProxy.owns(event.relatedTarget))
                return;
            this.focusSessionState = FocusSessionState.NotFocused;
            this.canvasHasFocus = false;
            if (this.blurStaysWithRive(event.relatedTarget))
                return;
            this.mainSm.clearFocus();
        };
        /**
         * Assistive technology (AT) focus landing inside the overlay is DOM focus inside the Rive focus domain, so open a
         * session even when no Rive node holds focus yet. shouldRiveHandleKeyEvent treats NotFocused
         * as authoritative, so without this the overlay's Tab keydowns reach onKeyDown and get dropped
         * at that gate — the browser would move focus out of Rive instead of to the next focus node.
         */
        this.onOverlayFocusIn = (event) => {
            if (!this.isInOverlay(event.target))
                return;
            this.onInput();
            this.focusDomainReleased = false;
            if (!this.hasFocusNodes)
                return;
            if (this.focusSessionState !== FocusSessionState.NotFocused)
                return;
            this.focusSessionState = this.mainSm.focusState().hasFocus
                ? FocusSessionState.RiveFocused
                : FocusSessionState.EntryPending;
        };
        /** Overlay listeners attach lazily, so the first focusin only ever lands here. */
        this.onFocusDomainHostFocusIn = (event) => {
            this.syncOverlayListener();
            this.onOverlayFocusIn(event);
            // Focus entering the proxy re-enters the focus domain, so clear any earlier Tab-out
            // release, or onKeyDown would drop the session's keystrokes.
            if (this.inputProxy.owns(event.target)) {
                this.focusDomainReleased = false;
            }
        };
        /**
         * Handles keydown events in the Rive focus domain. We route certain keys to different functions, with the following
         * fallback behavior:
         * 1. Tab/Shift+Tab - check if keyInput() takes this key, if not, call focusNext/Previous traversal if there are focus nodes
         * 2. Check - if a semantic overlay element's key handler claimed the event, don't intercept the key event further
         * 3. Send key to `keyInput()` on Rive state machine if applicable.
         * 4. If the keyInput returned false, and the key is directional arrow keys, call directional focus methods on state machine
         * 5. Printables: in a session the proxy's input event supplies text; otherwise textInput().
         *    A printable fires both keyInput and textInput even if a listener claims it.
         * @param event KeyboardEvent
         * @returns void
         */
        this.onKeyDown = (event) => {
            this.onInput();
            this.syncOverlayListener();
            // Keys that are part of an IME composition belong to the IME (candidate
            // navigation, commit). Safari reports the first one as keyCode 229 with
            // isComposing still false.
            if (event.isComposing || event.keyCode === 229)
                return;
            // After Tab exits the last Rive node, ignore keys until focus re-enters the focus domain.
            if (this.focusDomainReleased)
                return;
            if (!this.shouldRiveHandleKeyEvent(event))
                return;
            if (event.key === "Tab" && this.hasFocusNodes) {
                // Tab listeners are matched per phase (down/repeat/up), as in the editor, so
                // each event is offered on its own; one that isn't claimed traverses.
                if (this.mainSm.focusState().hasFocus &&
                    this.mainSm.keyInput(_keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.tab, (0,_keyMap__WEBPACK_IMPORTED_MODULE_0__.modifiersFromEvent)(event), true, event.repeat)) {
                    event.preventDefault();
                    return;
                }
                const forward = !event.shiftKey;
                const focusMoved = forward ? this.mainSm.focusNext() : this.mainSm.focusPrevious();
                const focusState = this.mainSm.focusState();
                // focusMoved is false both at a Stop edge (focus stays put) and after walking off
                // the tree (focus cleared), so hasFocus discerns Stop edge from Rive releasing focus
                if (focusMoved || focusState.hasFocus) {
                    // A Rive node holds focus — keep trapping Tab inside Rive.
                    this.focusSessionState = FocusSessionState.RiveFocused;
                    event.preventDefault();
                }
                else {
                    // No more traversable nodes — release Tab to the page.
                    if (document.activeElement !== this.canvas &&
                        this.isInFocusDomain(document.activeElement)) {
                        // The browser's default Tab starts from the focused element; from an overlay element,
                        // the nearest stop backward is the canvas itself. Start it from the
                        // canvas instead, so a Shift+Tab goes to the proper element before Rive.
                        this.canvas.focus({ preventScroll: true });
                    }
                    this.focusSessionState = FocusSessionState.NotFocused;
                    this.focusDomainReleased = true;
                    this.canvasHasFocus = false;
                }
                this.syncOverlayListener();
                return;
            }
            // A semantic overlay widget (roving radio/tab group, slider, Enter/Space activation)
            // already acted on this key at its target, so don't act on it twice.
            if ((0,_semantics_claimedKeyEvents__WEBPACK_IMPORTED_MODULE_1__.isKeyEventClaimed)(event)) {
                this.claimedKeyCodes.add(event.code);
                return;
            }
            // A new unclaimed press: drop any claim whose keyup never arrived.
            this.claimedKeyCodes.delete(event.code);
            const fromProxy = this.textInputSessionActive && this.inputProxy.owns(event.target);
            const expectsKeyboardInput = this.mainSm.focusState().expectsKeyboardInput;
            // The focused node gets first refusal (a TextInput's caret, or a keyboard listener
            // on that key). Keys with no Rive equivalent map to null and aren't dispatched.
            const key = (0,_keyMap__WEBPACK_IMPORTED_MODULE_0__.keyboardEventToRiveKey)(event);
            let consumed = key !== null &&
                this.mainSm.keyInput(key, (0,_keyMap__WEBPACK_IMPORTED_MODULE_0__.modifiersFromEvent)(event), true, event.repeat);
            // An arrow key with no consumed key input moves focus spatially. While a Rive node holds focus,
            // arrows never scroll the page
            if (!consumed && key !== null && isArrowKey(key) && !hasShortcutModifier(event)) {
                consumed =
                    this.focusInDirection(key) || this.mainSm.focusState().hasFocus;
            }
            if (isPrintable(event)) {
                // During a session the printable must reach the proxy: its input event is the
                // (IME- and dead-key-correct) text source, and C++ inserts nothing from keyInput.
                if (fromProxy)
                    return;
                // Session live but focus elsewhere in Rive: refocus the proxy so the default inserts there.
                if (this.textInputSessionActive && this.isInFocusDomain(event.target)) {
                    this.inputProxy.focus();
                    return;
                }
                if (!this.textInputSessionActive && expectsKeyboardInput) {
                    this.mainSm.textInput(event.key);
                }
            }
            // Rive consumed it, or an unmodified editing key while typing (would scroll/submit).
            const typing = fromProxy || expectsKeyboardInput;
            if (consumed ||
                (typing && !hasShortcutModifier(event) && EDITING_NAV_CODES.has(event.code))) {
                event.preventDefault();
            }
        };
        this.onKeyUp = (event) => {
            this.onInput();
            if (event.isComposing || event.keyCode === 229)
                return;
            if (this.claimedKeyCodes.delete(event.code))
                return;
            if (this.focusSessionState === FocusSessionState.NotFocused)
                return;
            const key = (0,_keyMap__WEBPACK_IMPORTED_MODULE_0__.keyboardEventToRiveKey)(event);
            if (key === null)
                return;
            this.mainSm.keyInput(key, (0,_keyMap__WEBPACK_IMPORTED_MODULE_0__.modifiersFromEvent)(event), false, false);
        };
        this.canvas = canvas;
        this.onInput = onInput ?? (() => { });
        this.mainSm = stateMachine;
        this.hasFocusNodes = hasFocusNodes;
        this.getOverlayElement = getOverlayElement;
        this.focusDomainHost = canvas.parentElement ?? document;
        canvas.addEventListener("focus", this.onCanvasFocus);
        canvas.addEventListener("blur", this.onCanvasBlur);
        canvas.addEventListener("keydown", this.onKeyDown);
        canvas.addEventListener("keyup", this.onKeyUp);
        this.focusDomainHost.addEventListener("focusin", this.onFocusDomainHostFocusIn);
        this.syncOverlayListener();
        this.inputProxy = new _textInputProxy__WEBPACK_IMPORTED_MODULE_2__.TextInputProxy({
            container: canvas.parentElement ?? document.body,
            canvas,
            textInput: (text) => {
                this.onInput();
                return this.mainSm.textInput(text);
            },
            // Proxy keystrokes go through the same handlers as the canvas.
            onKeyDown: this.onKeyDown,
            onKeyUp: this.onKeyUp,
            onCopy: this.onCopy,
            onBlur: (relatedTarget) => this.handleProxyBlur(relatedTarget),
        });
    }
    isTextInputSessionActive() {
        return this.textInputSessionActive;
    }
    /** Session active and the proxy holds DOM focus. */
    isEditingHostFocused() {
        return this.textInputSessionActive && this.inputProxy.hasDomFocus();
    }
    /** @param focusProxy move DOM focus to the proxy; false leaves it where it is. */
    beginTextInputSession(focusProxy) {
        this.textInputSessionActive = true;
        this.focusSessionState = FocusSessionState.RiveFocused;
        if (focusProxy)
            this.inputProxy.focus();
    }
    /** @param fromBlur focus is already leaving; don't park it on the canvas. */
    endTextInputSession(fromBlur = false) {
        if (!this.textInputSessionActive)
            return;
        this.textInputSessionActive = false;
        this.inputProxy.endSession();
        if (fromBlur || !this.inputProxy.hasDomFocus())
            return;
        // Nothing took DOM focus from the proxy (e.g. semantics is off). Park it on the
        // canvas so keys keep reaching Rive; onCanvasFocus ignores focus from the input proxy.
        this.canvas.focus({ preventScroll: true });
    }
    /** Must run synchronously in the pointer gesture or mobile keyboards won't open. */
    summonForPointer() {
        if (this.textInputSessionActive)
            this.inputProxy.focus();
        else
            this.beginTextInputSession(true);
    }
    /** The text-input proxy, for the semantics layer to decorate while editing. */
    get editingHost() {
        return this.inputProxy;
    }
    handleProxyBlur(relatedTarget) {
        this.onInput();
        // Teardown already in progress (endTextInputSession blurred the proxy).
        if (!this.textInputSessionActive)
            return;
        // Still in Rive or the document blurred: keep the session (pollFocusState tears down).
        if (this.blurStaysWithRive(relatedTarget))
            return;
        // Blurred out of Rive entirely: release C++ focus and end the session.
        this.mainSm.clearFocus();
        this.endTextInputSession(true);
        this.focusSessionState = FocusSessionState.NotFocused;
    }
    /**
     * Set the FocusSessionState. Useful for invoking a Rive "blur" without actually blurring from the <canvas>. This
     * helps put the DOM focus state on the canvas rather than the <body>, so the user doesn't lose the spot in page navigation
     *
     * @param state FocusSessionState enum
     */
    setFocusSessionState(state) {
        this.focusSessionState = state;
    }
    /**
     * Called by pollFocusState on the Rive instance when it observes hasFocus=true. Rive acquired
     * focus internally (e.g. via a listener action or state transition) without a DOM focus event,
     * so mark the session RiveFocused. This cannot resurrect a session that a DOM blur ended,
     * because onCanvasBlur clears Rive's focus alongside it.
     */
    notifyRiveFocused() {
        this.focusSessionState = FocusSessionState.RiveFocused;
    }
    /** Blur into the focus domain, or the whole document losing focus (tab/window switch). */
    blurStaysWithRive(relatedTarget) {
        return (this.isInFocusDomain(relatedTarget) ||
            (relatedTarget === null && !document.hasFocus()));
    }
    /** Arrow keys map to directional focus; anything else is not a focus move. */
    focusInDirection(key) {
        switch (key) {
            case _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.left:
                return this.mainSm.focusLeft();
            case _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.right:
                return this.mainSm.focusRight();
            case _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.up:
                return this.mainSm.focusUp();
            case _keyMap__WEBPACK_IMPORTED_MODULE_0__.Key.down:
                return this.mainSm.focusDown();
            default:
                return false;
        }
    }
    /**
     * Determine if Rive should handle keyboard input. If session state is `NotFocused` - no.
     * DOM focus stays parked on the canvas after Rive releases focus internally, and that Tab
     * has to reach the page rather than re-enter the tree.
     *
     * Otherwise, the event still has to belong to Rive:
     * 1. If the current DOM focus is in Rive domain (canvas or semantic overlay)
     * 2. If the target for the key input is for the semantic overlay, or the canvas
     */
    shouldRiveHandleKeyEvent(event) {
        if (this.focusSessionState === FocusSessionState.NotFocused)
            return false;
        const inFocusDomain = this.isInFocusDomain(document.activeElement) ||
            this.isInOverlay(event.target);
        const eventOnCanvas = event.target === this.canvas;
        return inFocusDomain || this.canvasHasFocus || eventOnCanvas;
    }
    /** DOM that counts as inside Rive for focus: canvas, overlay subtree, text-input proxy. */
    isInFocusDomain(target) {
        if (target === this.canvas)
            return true;
        if (this.inputProxy.owns(target))
            return true;
        return this.isInOverlay(target);
    }
    /** Overlay only (excludes the canvas) — the accessibility overlay subtree. */
    isInOverlay(target) {
        if (!(target instanceof Node))
            return false;
        return this.getOverlayElement?.()?.contains(target) ?? false;
    }
    syncOverlayListener() {
        const nextOverlayElement = this.getOverlayElement?.() ?? null;
        if (nextOverlayElement === this.currentOverlayElement)
            return;
        this.currentOverlayElement?.removeEventListener("focusin", this.onOverlayFocusIn);
        this.currentOverlayElement?.removeEventListener("keydown", this.onKeyDown);
        this.currentOverlayElement?.removeEventListener("keyup", this.onKeyUp);
        this.currentOverlayElement = nextOverlayElement;
        this.currentOverlayElement?.addEventListener("focusin", this.onOverlayFocusIn);
        // Bubble phase, so a semantic widget's own key handler runs first and can claim
        // the key via claimKeyEvent (see onKeyDown).
        this.currentOverlayElement?.addEventListener("keydown", this.onKeyDown);
        this.currentOverlayElement?.addEventListener("keyup", this.onKeyUp);
    }
    /**
     * Whether the canvas currently matches :focus-visible — the browser's heuristic for keyboard-
     * (vs pointer-) driven focus. For older browser versions that don't support this selector, return false
     * so that we don't incorrectly assume pointer vs keyboard focus. Next tab would enter the focus tree in those edge cases.
     */
    isKeyboardDrivenFocus() {
        try {
            return this.canvas.matches(":focus-visible");
        }
        catch {
            return false;
        }
    }
    cameFromBeforeCanvas(from) {
        if (!from)
            return true;
        const position = this.canvas.compareDocumentPosition(from);
        if (position & Node.DOCUMENT_POSITION_PRECEDING)
            return true;
        if (position & Node.DOCUMENT_POSITION_FOLLOWING)
            return false;
        return true;
    }
    cleanup() {
        this.canvas.removeEventListener("focus", this.onCanvasFocus);
        this.canvas.removeEventListener("blur", this.onCanvasBlur);
        this.canvas.removeEventListener("keydown", this.onKeyDown);
        this.canvas.removeEventListener("keyup", this.onKeyUp);
        this.claimedKeyCodes.clear();
        this.focusDomainHost.removeEventListener("focusin", this.onFocusDomainHostFocusIn);
        this.currentOverlayElement?.removeEventListener("focusin", this.onOverlayFocusIn);
        this.currentOverlayElement?.removeEventListener("keydown", this.onKeyDown);
        this.currentOverlayElement?.removeEventListener("keyup", this.onKeyUp);
        // Removing a focused element drops focus to <body> with no blur; park on the canvas.
        if (this.inputProxy.hasDomFocus()) {
            this.canvas.focus({ preventScroll: true });
        }
        this.inputProxy.cleanup();
        this.textInputSessionActive = false;
    }
}


/***/ }),
/* 19 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   Key: () => (/* binding */ Key),
/* harmony export */   KeyModifiers: () => (/* binding */ KeyModifiers),
/* harmony export */   keyboardEventToRiveKey: () => (/* binding */ keyboardEventToRiveKey),
/* harmony export */   modifiersFromEvent: () => (/* binding */ modifiersFromEvent)
/* harmony export */ });
/*
 * Maps DOM keyboard events to the GLFW-style key codes and modifier bitmask
 * that StateMachineInstance.keyInput() expects. Values mirror `enum class Key`
 * and `enum class KeyModifiers` in rive-runtime focusable.hpp;
 * they are stable GLFW codes, so they live here as constants instead of an
 * embind enum.
 */
const Key = {
    space: 32,
    apostrophe: 39, // '
    comma: 44, // ,
    minus: 45, // -
    period: 46, // .
    slash: 47, // /
    key0: 48,
    key1: 49,
    key2: 50,
    key3: 51,
    key4: 52,
    key5: 53,
    key6: 54,
    key7: 55,
    key8: 56,
    key9: 57,
    semicolon: 59, // ;
    equal: 61, // =
    a: 65,
    b: 66,
    c: 67,
    d: 68,
    e: 69,
    f: 70,
    g: 71,
    h: 72,
    i: 73,
    j: 74,
    k: 75,
    l: 76,
    m: 77,
    n: 78,
    o: 79,
    p: 80,
    q: 81,
    r: 82,
    s: 83,
    t: 84,
    u: 85,
    v: 86,
    w: 87,
    x: 88,
    y: 89,
    z: 90,
    leftBracket: 91, // [
    backslash: 92, // \
    rightBracket: 93, // ]
    graveAccent: 96, // `
    world1: 161, // non-US #1
    world2: 162, // non-US #2
    escape: 256,
    enter: 257,
    tab: 258,
    backspace: 259,
    insert: 260,
    deleteKey: 261,
    right: 262,
    left: 263,
    down: 264,
    up: 265,
    pageUp: 266,
    pageDown: 267,
    home: 268,
    end: 269,
    capsLock: 280,
    scrollLock: 281,
    numLock: 282,
    printScreen: 283,
    pause: 284,
    f1: 290,
    f2: 291,
    f3: 292,
    f4: 293,
    f5: 294,
    f6: 295,
    f7: 296,
    f8: 297,
    f9: 298,
    f10: 299,
    f11: 300,
    f12: 301,
    f13: 302,
    f14: 303,
    f15: 304,
    f16: 305,
    f17: 306,
    f18: 307,
    f19: 308,
    f20: 309,
    f21: 310,
    f22: 311,
    f23: 312,
    f24: 313,
    f25: 314,
    kp0: 320,
    kp1: 321,
    kp2: 322,
    kp3: 323,
    kp4: 324,
    kp5: 325,
    kp6: 326,
    kp7: 327,
    kp8: 328,
    kp9: 329,
    kpDecimal: 330,
    kpDivide: 331,
    kpMultiply: 332,
    kpSubtract: 333,
    kpAdd: 334,
    kpEnter: 335,
    kpEqual: 336,
    leftShift: 340,
    leftControl: 341,
    leftAlt: 342,
    leftSuper: 343,
    rightShift: 344,
    rightControl: 345,
    rightAlt: 346,
    rightSuper: 347,
    menu: 348,
};
const KeyModifiers = {
    none: 0,
    shift: 1 << 0,
    ctrl: 1 << 1,
    alt: 1 << 2,
    meta: 1 << 3,
};
// Physical key (KeyboardEvent.code) to Rive key, by US-QWERTY position.
const CODE_TO_KEY = {
    // Modifiers are keys too (the editor sends them), and are also in the bitmask.
    ShiftLeft: Key.leftShift,
    ShiftRight: Key.rightShift,
    ControlLeft: Key.leftControl,
    ControlRight: Key.rightControl,
    AltLeft: Key.leftAlt,
    AltRight: Key.rightAlt,
    MetaLeft: Key.leftSuper,
    MetaRight: Key.rightSuper,
    KeyA: Key.a,
    KeyB: Key.b,
    KeyC: Key.c,
    KeyD: Key.d,
    KeyE: Key.e,
    KeyF: Key.f,
    KeyG: Key.g,
    KeyH: Key.h,
    KeyI: Key.i,
    KeyJ: Key.j,
    KeyK: Key.k,
    KeyL: Key.l,
    KeyM: Key.m,
    KeyN: Key.n,
    KeyO: Key.o,
    KeyP: Key.p,
    KeyQ: Key.q,
    KeyR: Key.r,
    KeyS: Key.s,
    KeyT: Key.t,
    KeyU: Key.u,
    KeyV: Key.v,
    KeyW: Key.w,
    KeyX: Key.x,
    KeyY: Key.y,
    KeyZ: Key.z,
    Digit0: Key.key0,
    Digit1: Key.key1,
    Digit2: Key.key2,
    Digit3: Key.key3,
    Digit4: Key.key4,
    Digit5: Key.key5,
    Digit6: Key.key6,
    Digit7: Key.key7,
    Digit8: Key.key8,
    Digit9: Key.key9,
    Numpad0: Key.kp0,
    Numpad1: Key.kp1,
    Numpad2: Key.kp2,
    Numpad3: Key.kp3,
    Numpad4: Key.kp4,
    Numpad5: Key.kp5,
    Numpad6: Key.kp6,
    Numpad7: Key.kp7,
    Numpad8: Key.kp8,
    Numpad9: Key.kp9,
    NumpadDecimal: Key.kpDecimal,
    NumpadDivide: Key.kpDivide,
    NumpadMultiply: Key.kpMultiply,
    NumpadSubtract: Key.kpSubtract,
    NumpadAdd: Key.kpAdd,
    NumpadEnter: Key.kpEnter,
    NumpadEqual: Key.kpEqual,
    Minus: Key.minus,
    Equal: Key.equal,
    BracketLeft: Key.leftBracket,
    BracketRight: Key.rightBracket,
    Backslash: Key.backslash,
    Semicolon: Key.semicolon,
    Quote: Key.apostrophe,
    Backquote: Key.graveAccent,
    Comma: Key.comma,
    Period: Key.period,
    Slash: Key.slash,
    IntlBackslash: Key.world1,
    IntlRo: Key.world2,
    Space: Key.space,
    Enter: Key.enter,
    Tab: Key.tab,
    Backspace: Key.backspace,
    Insert: Key.insert,
    Delete: Key.deleteKey,
    Escape: Key.escape,
    ArrowRight: Key.right,
    ArrowLeft: Key.left,
    ArrowDown: Key.down,
    ArrowUp: Key.up,
    PageUp: Key.pageUp,
    PageDown: Key.pageDown,
    Home: Key.home,
    End: Key.end,
    CapsLock: Key.capsLock,
    ScrollLock: Key.scrollLock,
    NumLock: Key.numLock,
    PrintScreen: Key.printScreen,
    Pause: Key.pause,
    ContextMenu: Key.menu,
    F1: Key.f1,
    F2: Key.f2,
    F3: Key.f3,
    F4: Key.f4,
    F5: Key.f5,
    F6: Key.f6,
    F7: Key.f7,
    F8: Key.f8,
    F9: Key.f9,
    F10: Key.f10,
    F11: Key.f11,
    F12: Key.f12,
    F13: Key.f13,
    F14: Key.f14,
    F15: Key.f15,
    F16: Key.f16,
    F17: Key.f17,
    F18: Key.f18,
    F19: Key.f19,
    F20: Key.f20,
    F21: Key.f21,
    F22: Key.f22,
    F23: Key.f23,
    F24: Key.f24,
    F25: Key.f25,
};
// Unshifted characters (event.key, lowercased) that name a Rive key.
const CHAR_TO_KEY = (() => {
    const map = {
        " ": Key.space,
        "'": Key.apostrophe,
        ",": Key.comma,
        "-": Key.minus,
        ".": Key.period,
        "/": Key.slash,
        ";": Key.semicolon,
        "=": Key.equal,
        "[": Key.leftBracket,
        "\\": Key.backslash,
        "]": Key.rightBracket,
        "`": Key.graveAccent,
    };
    for (let c = 0; c < 26; c++)
        map[String.fromCharCode(97 + c)] = Key.a + c;
    for (let d = 0; d <= 9; d++)
        map[String(d)] = Key.key0 + d;
    return map;
})();
// Non-printable event.key values; each shares its name with its code.
const NAMED_KEYS = new Set([
    "Enter",
    "Tab",
    "Backspace",
    "Insert",
    "Delete",
    "Escape",
    "ArrowRight",
    "ArrowLeft",
    "ArrowDown",
    "ArrowUp",
    "PageUp",
    "PageDown",
    "Home",
    "End",
    "CapsLock",
    "ScrollLock",
    "NumLock",
    "PrintScreen",
    "Pause",
    "ContextMenu",
    ...Array.from({ length: 25 }, (_, i) => `F${i + 1}`),
]);
/**
 * Maps a KeyboardEvent to a Rive key, or null if Rive has no equivalent.
 *
 * Resolves the logical key: what the user's layout labels the key, ignoring
 * Shift, so a listener on "A" fires on AZERTY's A too. `event.key` is preferred;
 * `event.code` is the fallback when `key` isn't a plain unshifted character
 * (shifted symbols, Option/AltGr output, non-Latin letters, dead keys).
 * Digit-row and numpad keys skip the character lookup so AZERTY's digit row
 * still reports digits and numpad digits stay distinct from the digit row.
 */
function keyboardEventToRiveKey(event) {
    const { code, key } = event;
    if (NAMED_KEYS.has(key)) {
        // NumpadEnter reports key "Enter"; keep it distinct.
        return code === "NumpadEnter" ? Key.kpEnter : CODE_TO_KEY[key] ?? null;
    }
    if (!code.startsWith("Digit") && !code.startsWith("Numpad") && key) {
        const fromChar = CHAR_TO_KEY[key.toLowerCase()];
        if (fromChar !== undefined)
            return fromChar;
    }
    return CODE_TO_KEY[code] ?? null;
}
function modifiersFromEvent(event) {
    let modifiers = KeyModifiers.none;
    if (event.shiftKey)
        modifiers |= KeyModifiers.shift;
    if (event.ctrlKey)
        modifiers |= KeyModifiers.ctrl;
    if (event.altKey)
        modifiers |= KeyModifiers.alt;
    if (event.metaKey)
        modifiers |= KeyModifiers.meta;
    return modifiers;
}


/***/ }),
/* 20 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   TextInputProxy: () => (/* binding */ TextInputProxy)
/* harmony export */ });
/* harmony import */ var _canvasOffset__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(14);

// 16px: the smallest font size at which iOS Safari doesn't zoom on focus
const FONT_SIZE_PX = 16;
/** Capture-critical attributes decorate() must not touch. */
const PROTECTED_ATTRS = new Set([
    "type",
    "value",
    "style",
    "tabindex",
    "autocapitalize",
    "autocomplete",
    "autocorrect",
    "spellcheck",
]);
/**
 * Invisible per-instance <input> capturing IME/dead-key/paste text; focusable inside a
 * gesture to raise mobile keyboards. Always empty: C++ owns value and caret. Decorated
 * for AT only while it holds DOM focus.
 */
class TextInputProxy {
    constructor(params) {
        // True between compositionstart/compositionend; we never commit mid-composition.
        this.composing = false;
        // Names set by decorate(), removed by resetDecoration().
        this.decoratedKeys = new Set();
        // Last written left/top, to skip no-op style writes.
        this.lastLeft = NaN;
        this.lastTop = NaN;
        /** Re-sync before input: the canvas may have scrolled since the session began. */
        this.reposition = () => this.positionOverCanvas();
        this.onCompositionStart = () => {
            this.composing = true;
        };
        this.onCompositionEnd = () => {
            this.composing = false;
            // The composed text is now committed in element.value; forward it here. A
            // trailing `input` event (order varies by browser) then sees an empty field.
            this.commit();
        };
        this.onInput = () => {
            if (this.composing)
                return;
            this.commit();
        };
        // An <input type=text> strips line breaks from its value, so forward the clipboard
        // text directly. Core's single-line fields strip them themselves.
        this.onPaste = (event) => {
            const text = event.clipboardData?.getData("text/plain");
            if (!text)
                return;
            event.preventDefault();
            this.params.textInput(text.replace(/\r\n?/g, "\n"));
        };
        this.onBlur = (event) => {
            this.params.onBlur(event.relatedTarget);
        };
        this.params = params;
        this.element = this.createElement();
        this.positionOverCanvas();
        // Order vs. the overlay is unspecified; fine, Tab release starts from the canvas.
        this.params.container.appendChild(this.element);
    }
    // Registered first so it runs before the key handler inserts or moves the caret.
    listeners() {
        return [
            ["keydown", this.reposition],
            ["beforeinput", this.reposition],
            ["keydown", this.params.onKeyDown],
            ["keyup", this.params.onKeyUp],
            ["input", this.onInput],
            ["compositionstart", this.onCompositionStart],
            ["compositionend", this.onCompositionEnd],
            ["paste", this.onPaste],
            ["copy", this.params.onCopy],
            ["blur", this.onBlur],
        ];
    }
    createElement() {
        const el = document.createElement("input");
        el.type = "text";
        // Focusable but never in native tab order (Rive drives traversal synthetically),
        // and invisible without display:none (which would forbid focus).
        el.tabIndex = -1;
        el.setAttribute("aria-hidden", "true");
        // Always empty, so autocapitalize/autocorrect would misfire.
        el.setAttribute("autocapitalize", "off");
        el.setAttribute("autocomplete", "off");
        el.setAttribute("autocorrect", "off");
        el.spellcheck = false;
        // Over the canvas (not display:none) so iOS doesn't scroll-jump on keyboard open.
        // font-size must stay 16px or iOS Safari zooms on focus.
        el.style.cssText =
            "position:absolute;width:1px;height:1px;padding:0;margin:0;border:0;" +
                "outline:none;opacity:0;background:transparent;color:transparent;" +
                "caret-color:transparent;overflow:hidden;resize:none;z-index:0;" +
                // Focused programmatically only; must not swallow clicks
                "pointer-events:none;" +
                `font-size:${FONT_SIZE_PX}px;line-height:1;`;
        for (const [type, listener] of this.listeners())
            el.addEventListener(type, listener);
        return el;
    }
    positionOverCanvas() {
        // Track the canvas (browsers scroll to the caret); clamp on-screen, one caret line box
        // (FONT_SIZE_PX) from the far edges, or the root scrolls to reveal it.
        let { top, left } = (0,_canvasOffset__WEBPACK_IMPORTED_MODULE_0__.canvasOffset)(this.params.canvas);
        if (window.innerHeight > 0) {
            const r = this.params.canvas.getBoundingClientRect();
            top += clamp(r.top, 0, window.innerHeight - FONT_SIZE_PX) - r.top;
            left += clamp(r.left, 0, window.innerWidth - FONT_SIZE_PX) - r.left;
        }
        if (left !== this.lastLeft) {
            this.element.style.left = `${left}px`;
            this.lastLeft = left;
        }
        if (top !== this.lastTop) {
            this.element.style.top = `${top}px`;
            this.lastTop = top;
        }
    }
    /**
     * Forward the field's text to Rive and clear it.
     *
     * TODO: iOS won't autorepeat Backspace in an empty field (needs a text mirror).
     * */
    commit() {
        const text = this.element.value;
        if (!text)
            return;
        this.element.value = "";
        this.params.textInput(text);
    }
    /** Clear any transient value and decoration. Does not blur the element. */
    endSession() {
        this.element.value = "";
        // Browsers fire compositionend on blur, but a stuck flag would drop every
        // keystroke of the next session.
        this.composing = false;
        // Also covers blur-out, which bypasses the overlay.
        this.resetDecoration();
    }
    /** Must be called synchronously inside a gesture on iOS to raise the keyboard. */
    focus() {
        // Reposition first: iOS scrolls the focused input into view when the keyboard opens.
        this.positionOverCanvas();
        this.element.focus({ preventScroll: true });
    }
    hasDomFocus() {
        return document.activeElement === this.element;
    }
    owns(target) {
        return target === this.element;
    }
    /** See EditingHost.decorate. */
    decorate(attrs) {
        // aria-hidden outranks every attribute set below, so it must come off before this
        // element can stand in as the accessible element for the focused node.
        this.element.removeAttribute("aria-hidden");
        for (const [name, value] of Object.entries(attrs)) {
            // Never override capture attrs.
            if (PROTECTED_ATTRS.has(name.toLowerCase()))
                continue;
            if (value === null) {
                this.element.removeAttribute(name);
                this.decoratedKeys.delete(name);
            }
            else {
                // Skip no-op writes: setting an attribute to the value it already has still
                // emits a mutation, and assistive tech is focused on this element mid-edit.
                if (this.element.getAttribute(name) !== value) {
                    this.element.setAttribute(name, value);
                }
                this.decoratedKeys.add(name);
            }
        }
    }
    /**
     * type=password for obscured fields so AT doesn't echo keys.
     * TODO: source "type" from Core, not semantics.
     */
    setSecure(secure) {
        const type = secure ? "password" : "text";
        if (this.element.type !== type)
            this.element.type = type;
    }
    /** Drop all decoration and return to the AT-invisible baseline. */
    resetDecoration() {
        this.setSecure(false);
        this.decoratedKeys.forEach((name) => this.element.removeAttribute(name));
        this.decoratedKeys.clear();
        this.element.setAttribute("aria-hidden", "true");
    }
    cleanup() {
        for (const [type, listener] of this.listeners()) {
            this.element.removeEventListener(type, listener);
        }
        this.element.remove();
    }
}
function clamp(v, min, max) {
    return Math.min(Math.max(v, min), Math.max(min, max));
}


/***/ }),
/* 21 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   GamepadInteractions: () => (/* binding */ GamepadInteractions)
/* harmony export */ });
/* harmony import */ var _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(22);

// Standard mapping: 17 buttons, 4 stick axes, plus triggers mirrored onto axes 4/5.
const STANDARD_BUTTON_COUNT = 17;
const STANDARD_STICK_AXIS_COUNT = 4;
const LEFT_TRIGGER_BUTTON = 6;
const RIGHT_TRIGGER_BUTTON = 7;
// Consecutive rejected batches before giving up on a state machine.
const MAX_SUBMIT_FAILURES = 3;
function zeros(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
        out.push(0);
    }
    return out;
}
function restState(pad) {
    return {
        deviceId: pad.deviceId,
        mapping: pad.mapping,
        buttons: zeros(pad.buttons.length),
        axes: zeros(pad.axes.length),
    };
}
function readNavigatorGamepads() {
    if (typeof navigator === "undefined" || !navigator.getGamepads) {
        return [];
    }
    try {
        return Array.prototype.slice.call(navigator.getGamepads());
    }
    catch {
        // Permissions-Policy or insecure-origin SecurityError.
        return [];
    }
}
function readButtons(pad, count) {
    const buttons = [];
    for (let i = 0; i < count; i++) {
        buttons.push(pad.buttons[i] ? pad.buttons[i].value : 0);
    }
    return buttons;
}
function toPadState(deviceId, pad) {
    if (pad.mapping !== "standard") {
        // Unknown layout: sent as reported, up to the core's caps.
        return {
            deviceId,
            mapping: _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__.GamepadMappingKind.Unknown,
            buttons: readButtons(pad, Math.min(pad.buttons.length, _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__.GAMEPAD_MAX_BUTTONS)),
            axes: pad.axes.slice(0, _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__.GAMEPAD_MAX_AXES),
        };
    }
    const buttons = readButtons(pad, STANDARD_BUTTON_COUNT);
    const axes = [];
    for (let i = 0; i < STANDARD_STICK_AXIS_COUNT; i++) {
        axes.push(pad.axes[i] ?? 0);
    }
    axes.push(buttons[LEFT_TRIGGER_BUTTON], buttons[RIGHT_TRIGGER_BUTTON]);
    return { deviceId, mapping: _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__.GamepadMappingKind.Standard, buttons, axes };
}
/**
 * Page-wide gamepad reader shared by every Rive instance: one `getGamepads()` per frame,
 * device ids allocated once (monotonic from 1, never reused), and a single window listener.
 */
class GamepadSource {
    constructor() {
        // One per subscribed instance; the window listener lives while any remain.
        this.connectListeners = new Set();
        this.hasPads = false;
        this.nextDeviceId = 1;
        this.slots = {};
        this.cachedTime = NaN;
        this.cached = [];
        this.onConnected = () => {
            this.hasPads = true;
            this.connectListeners.forEach((listener) => listener());
        };
    }
    subscribe(onConnected) {
        this.connectListeners.add(onConnected);
        if (this.connectListeners.size > 1 || typeof window === "undefined") {
            return;
        }
        window.addEventListener("gamepadconnected", this.onConnected);
        // The event doesn't re-fire for pads exposed before we started listening.
        this.hasPads = readNavigatorGamepads().some((pad) => !!pad);
    }
    unsubscribe(onConnected) {
        this.connectListeners.delete(onConnected);
        if (this.connectListeners.size > 0 || typeof window === "undefined") {
            return;
        }
        window.removeEventListener("gamepadconnected", this.onConnected);
        this.hasPads = false;
        this.cachedTime = NaN;
        this.cached = [];
    }
    /** A pad was connected at the last read, or has connected since. */
    get hasConnectedPads() {
        return this.hasPads;
    }
    /** Current pads; cached per rAF timestamp so instances share one read. */
    read(time) {
        if (!this.hasPads) {
            return [];
        }
        if (time === this.cachedTime) {
            return this.cached;
        }
        const pads = [];
        // Rebuilt each read so emptied slots drop out.
        const slots = {};
        const gamepads = readNavigatorGamepads();
        for (let i = 0; i < gamepads.length; i++) {
            const pad = gamepads[i];
            if (!pad || !pad.connected) {
                continue;
            }
            const prev = this.slots[pad.index];
            const slot = prev && prev.id === pad.id
                ? prev
                : { deviceId: this.nextDeviceId++, id: pad.id };
            slots[pad.index] = slot;
            pads.push(toPadState(slot.deviceId, pad));
        }
        this.slots = slots;
        this.hasPads = pads.length > 0;
        this.cachedTime = time;
        this.cached = pads;
        return pads;
    }
}
const gamepadSource = new GamepadSource();
/**
 * Per-Rive-instance gamepad bridge driving a single state machine. Tracks what that state
 * machine has been sent and submits only the difference, so after a pause it catches up
 * without duplicate connected events.
 */
class GamepadInteractions {
    constructor(params) {
        this.params = params;
        this.encoder = new _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__.GamepadBatchEncoder();
        // deviceId -> values last sent to `stateMachine`.
        this.lastSentPads = new Map();
        this.submitFailures = 0;
        gamepadSource.subscribe(params.onPadConnected);
    }
    /** Whether pads need reading each frame: one is connected, or one still has to be disconnected. */
    get isPolling() {
        return (this.submitFailures < MAX_SUBMIT_FAILURES &&
            (gamepadSource.hasConnectedPads || this.lastSentPads.size > 0));
    }
    /**
     * Poll, diff and submit one batch. Call once per frame before advancing.
     * @returns true when a batch was sent to the state machine
     */
    handleGamepadInputs(time, stateMachine) {
        if (!stateMachine) {
            return false;
        }
        if (stateMachine !== this.stateMachine) {
            // A new state machine knows no devices yet; resend connected records.
            this.stateMachine = stateMachine;
            this.lastSentPads.clear();
            this.submitFailures = 0;
        }
        if (!this.isPolling) {
            return false;
        }
        let pads = gamepadSource.read(time);
        if (this.params.requireFocus && !this.params.isFocusWithin()) {
            // Keep devices connected but release everything they hold.
            pads = pads.map(restState);
        }
        this.encoder.begin();
        this.encodeDiff(pads);
        if (this.encoder.isEmpty) {
            return false;
        }
        if (stateMachine.submitGamepadsFromBuffer(this.encoder.end())) {
            this.submitFailures = 0;
            return true;
        }
        // The core stops at the first bad record, so resend connected records next
        // frame rather than updates for devices it may never have seen.
        this.lastSentPads.clear();
        if (++this.submitFailures >= MAX_SUBMIT_FAILURES) {
            console.error("[Rive] Gamepad input was rejected by the state machine " +
                `${MAX_SUBMIT_FAILURES} times in a row; gamepad input is disabled for it.`);
        }
        return false;
    }
    dispose() {
        this.stateMachine = undefined;
        this.lastSentPads.clear();
        gamepadSource.unsubscribe(this.params.onPadConnected);
    }
    /** Writes records that bring `lastSentPads` up to `pads`, updating it as it goes. */
    encodeDiff(pads) {
        const present = {};
        for (let i = 0; i < pads.length; i++) {
            const pad = pads[i];
            present[pad.deviceId] = true;
            let prev = this.lastSentPads.get(pad.deviceId);
            if (!prev) {
                // Connect at rest so inputs already held fire as updates.
                prev = restState(pad);
                this.encoder.connected(pad.deviceId, pad.mapping, prev.buttons, prev.axes);
                this.lastSentPads.set(pad.deviceId, prev);
            }
            this.encodeChanges(pad.deviceId, _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__.GamepadChangeKind.Button, prev.buttons, pad.buttons);
            this.encodeChanges(pad.deviceId, _gamepadBatchEncoder__WEBPACK_IMPORTED_MODULE_0__.GamepadChangeKind.Axis, prev.axes, pad.axes);
        }
        this.lastSentPads.forEach((_, deviceId) => {
            if (!present[deviceId]) {
                this.encoder.disconnected(deviceId);
                this.lastSentPads.delete(deviceId);
            }
        });
    }
    encodeChanges(deviceId, kind, prev, next) {
        for (let i = 0; i < next.length; i++) {
            const value = next[i];
            if (value !== prev[i]) {
                this.encoder.update(deviceId, kind, i, value);
                prev[i] = value;
            }
        }
    }
}


/***/ }),
/* 22 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   GAMEPAD_BATCH_VERSION: () => (/* binding */ GAMEPAD_BATCH_VERSION),
/* harmony export */   GAMEPAD_MAX_AXES: () => (/* binding */ GAMEPAD_MAX_AXES),
/* harmony export */   GAMEPAD_MAX_BUTTONS: () => (/* binding */ GAMEPAD_MAX_BUTTONS),
/* harmony export */   GamepadBatchEncoder: () => (/* binding */ GamepadBatchEncoder),
/* harmony export */   GamepadChangeKind: () => (/* binding */ GamepadChangeKind),
/* harmony export */   GamepadMappingKind: () => (/* binding */ GamepadMappingKind),
/* harmony export */   GamepadRecordType: () => (/* binding */ GamepadRecordType)
/* harmony export */ });
/** Must match `rive::kGamepadBatchWireVersion` (runtime/include/rive/input/gamepad_batch.hpp). */
const GAMEPAD_BATCH_VERSION = 2;
const GAMEPAD_MAX_BUTTONS = 32;
const GAMEPAD_MAX_AXES = 16;
// Byte sizes of the wire fields/records.
const VERSION_SIZE = 4; // u32
const VALUE_SIZE = 4; // f32 button/axis value
// type(1) + deviceId(4) + mapping(1) + nButtons(1) + nAxes(1) + padding(1); values follow
const CONNECTED_HEADER_SIZE = 9;
// type(1) + deviceId(4) + nChanges(1) + kind(1) + index(1) + value(4)
// Always 12B because we send one change per event, but we could revisit to send larger updates.
const UPDATE_RECORD_SIZE = 12;
// type(1) + deviceId(4)
const DISCONNECTED_RECORD_SIZE = 5;
/** C++ `rive::GamepadRecordType`. */
var GamepadRecordType;
(function (GamepadRecordType) {
    GamepadRecordType[GamepadRecordType["Connected"] = 0] = "Connected";
    GamepadRecordType[GamepadRecordType["Update"] = 1] = "Update";
    GamepadRecordType[GamepadRecordType["Disconnected"] = 2] = "Disconnected";
})(GamepadRecordType || (GamepadRecordType = {}));
/** C++ `rive::GamepadInputChangeKind`. */
var GamepadChangeKind;
(function (GamepadChangeKind) {
    GamepadChangeKind[GamepadChangeKind["Button"] = 0] = "Button";
    GamepadChangeKind[GamepadChangeKind["Axis"] = 1] = "Axis";
})(GamepadChangeKind || (GamepadChangeKind = {}));
/** C++ `rive::GamepadMappingKind`. */
var GamepadMappingKind;
(function (GamepadMappingKind) {
    GamepadMappingKind[GamepadMappingKind["Standard"] = 0] = "Standard";
    GamepadMappingKind[GamepadMappingKind["Unknown"] = 1] = "Unknown";
})(GamepadMappingKind || (GamepadMappingKind = {}));
/**
 * Builds buffer to send to the state machine for gamepad input connection/updates/disconnect.
 *
 * Each `update` record carries a single change: the core
 * applies and dispatches records in order, so N single-change records in one batch behave like
 * N separate submits.
 *
 * `end()` returns a view into a reused scratch buffer, valid until the next `begin()`.
 */
class GamepadBatchEncoder {
    constructor(initialCapacity = 256) {
        this.offset = 0;
        this.buffer = new ArrayBuffer(initialCapacity);
        this.view = new DataView(this.buffer);
        this.bytes = new Uint8Array(this.buffer);
    }
    begin() {
        this.offset = 0;
        this.ensure(VERSION_SIZE);
        this.writeU32(GAMEPAD_BATCH_VERSION);
    }
    /** True when no records were written since `begin()`. */
    get isEmpty() {
        return this.offset <= VERSION_SIZE;
    }
    /** Set up buffer size/initialized values for a connected device */
    connected(deviceId, mapping, buttonValues, axes) {
        const nButtons = Math.min(buttonValues.length, GAMEPAD_MAX_BUTTONS);
        const nAxes = Math.min(axes.length, GAMEPAD_MAX_AXES);
        this.ensure(CONNECTED_HEADER_SIZE + (nButtons + nAxes) * VALUE_SIZE);
        this.writeU8(GamepadRecordType.Connected);
        this.writeI32(deviceId);
        this.writeU8(mapping);
        this.writeU8(nButtons);
        this.writeU8(nAxes);
        this.writeU8(0); // padding
        for (let i = 0; i < nButtons; i++) {
            this.writeF32(buttonValues[i]);
        }
        for (let i = 0; i < nAxes; i++) {
            this.writeF32(axes[i]);
        }
    }
    /**  */
    update(deviceId, kind, index, value) {
        this.ensure(UPDATE_RECORD_SIZE);
        this.writeU8(GamepadRecordType.Update);
        this.writeI32(deviceId);
        this.writeU8(1); // one change per record
        this.writeU8(kind);
        this.writeU8(index);
        this.writeF32(value);
    }
    disconnected(deviceId) {
        this.ensure(DISCONNECTED_RECORD_SIZE);
        this.writeU8(GamepadRecordType.Disconnected);
        this.writeI32(deviceId);
    }
    end() {
        return this.bytes.subarray(0, this.offset);
    }
    /** ---------------- Helper/private methods ---------------- */
    // The below write* methods write a value to the buffer and increment the offset position in our central buffer
    writeU8(value) {
        this.view.setUint8(this.offset, value);
        this.offset += 1;
    }
    writeU32(value) {
        this.view.setUint32(this.offset, value, true);
        this.offset += 4;
    }
    writeI32(value) {
        this.view.setInt32(this.offset, value, true);
        this.offset += 4;
    }
    writeF32(value) {
        this.view.setFloat32(this.offset, value, true);
        this.offset += 4;
    }
    // Increase the byte buffer size if necessary
    ensure(additional) {
        const required = this.offset + additional;
        if (required <= this.buffer.byteLength) {
            return;
        }
        let capacity = this.buffer.byteLength * 2;
        while (capacity < required) {
            capacity *= 2;
        }
        const grown = new ArrayBuffer(capacity);
        const grownBytes = new Uint8Array(grown);
        grownBytes.set(this.bytes.subarray(0, this.offset));
        this.buffer = grown;
        this.view = new DataView(grown);
        this.bytes = grownBytes;
    }
}


/***/ }),
/* 23 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   BLANK_URL: () => (/* binding */ BLANK_URL),
/* harmony export */   sanitizeUrl: () => (/* binding */ sanitizeUrl)
/* harmony export */ });
// Reference: https://github.com/braintree/sanitize-url/tree/main
const invalidProtocolRegex = /^([^\w]*)(javascript|data|vbscript)/im;
const htmlEntitiesRegex = /&#(\w+)(^\w|;)?/g;
const htmlCtrlEntityRegex = /&(newline|tab);/gi;
const ctrlCharactersRegex = /[\u0000-\u001F\u007F-\u009F\u2000-\u200D\uFEFF]/gim;
const urlSchemeRegex = /^.+(:|&colon;)/gim;
const relativeFirstCharacters = [".", "/"];
const BLANK_URL = "about:blank";
function isRelativeUrlWithoutProtocol(url) {
    return relativeFirstCharacters.indexOf(url[0]) > -1;
}
// adapted from https://stackoverflow.com/a/29824550/2601552
function decodeHtmlCharacters(str) {
    const removedNullByte = str.replace(ctrlCharactersRegex, "");
    return removedNullByte.replace(htmlEntitiesRegex, (match, dec) => {
        return String.fromCharCode(dec);
    });
}
function sanitizeUrl(url) {
    if (!url) {
        return BLANK_URL;
    }
    const sanitizedUrl = decodeHtmlCharacters(url)
        .replace(htmlCtrlEntityRegex, "")
        .replace(ctrlCharactersRegex, "")
        .trim();
    if (!sanitizedUrl) {
        return BLANK_URL;
    }
    if (isRelativeUrlWithoutProtocol(sanitizedUrl)) {
        return sanitizedUrl;
    }
    const urlSchemeParseResults = sanitizedUrl.match(urlSchemeRegex);
    if (!urlSchemeParseResults) {
        return sanitizedUrl;
    }
    const urlScheme = urlSchemeParseResults[0];
    if (invalidProtocolRegex.test(urlScheme)) {
        return BLANK_URL;
    }
    return sanitizedUrl;
}


/***/ }),
/* 24 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   AudioAssetWrapper: () => (/* binding */ AudioAssetWrapper),
/* harmony export */   AudioWrapper: () => (/* binding */ AudioWrapper),
/* harmony export */   CustomFileAssetLoaderWrapper: () => (/* binding */ CustomFileAssetLoaderWrapper),
/* harmony export */   FileAssetWrapper: () => (/* binding */ FileAssetWrapper),
/* harmony export */   FileFinalizer: () => (/* binding */ FileFinalizer),
/* harmony export */   FontAssetWrapper: () => (/* binding */ FontAssetWrapper),
/* harmony export */   FontWrapper: () => (/* binding */ FontWrapper),
/* harmony export */   ImageAssetWrapper: () => (/* binding */ ImageAssetWrapper),
/* harmony export */   ImageWrapper: () => (/* binding */ ImageWrapper),
/* harmony export */   createFinalization: () => (/* binding */ createFinalization),
/* harmony export */   finalizationRegistry: () => (/* binding */ finalizationRegistry)
/* harmony export */ });
class FileFinalizer {
    constructor(file, session = null) {
        this.selfUnref = false;
        this._file = file;
        this._session = session;
    }
    unref() {
        if (this._file) {
            this._file.unref();
        }
        // After the file, never before: the file's resources belong to the session.
        if (this._session) {
            this._session.delete();
            this._session = null;
        }
    }
    // Disarms the GC path for a file cleanup() already released.
    release() {
        this._file = null;
        this._session = null;
    }
}
class ObjectFinalizer {
    constructor(finalizableObject) {
        this._finalizableObject = finalizableObject;
    }
    unref() {
        this._finalizableObject.unref();
    }
}
class AssetWrapper {
    constructor() {
        this.selfUnref = false;
    }
    unref() { }
}
class ImageWrapper extends AssetWrapper {
    constructor(image, decoded = Promise.resolve()) {
        super();
        this._nativeImage = image;
        this.decoded = decoded;
    }
    get nativeImage() {
        return this._nativeImage;
    }
    unref() {
        if (this.selfUnref) {
            this._nativeImage.unref();
        }
    }
}
class AudioWrapper extends AssetWrapper {
    constructor(audio) {
        super();
        this._nativeAudio = audio;
    }
    get nativeAudio() {
        return this._nativeAudio;
    }
    unref() {
        if (this.selfUnref) {
            this._nativeAudio.unref();
        }
    }
}
class FontWrapper extends AssetWrapper {
    constructor(font) {
        super();
        this._nativeFont = font;
    }
    get nativeFont() {
        return this._nativeFont;
    }
    unref() {
        if (this.selfUnref) {
            this._nativeFont.unref();
        }
    }
}
class CustomFileAssetLoaderWrapper {
    constructor(runtime, loaderCallback, session = null) {
        this._assetLoaderCallback = loaderCallback;
        this._session = session;
        this.assetLoader = new runtime.CustomFileAssetLoader({
            loadContents: this.loadContents.bind(this),
        });
    }
    loadContents(asset, bytes) {
        let assetWrapper;
        if (asset.isImage) {
            assetWrapper = new ImageAssetWrapper(asset, this._session);
        }
        else if (asset.isAudio) {
            assetWrapper = new AudioAssetWrapper(asset, this._session);
        }
        else if (asset.isFont) {
            assetWrapper = new FontAssetWrapper(asset, this._session);
        }
        else {
            return false;
        }
        return this._assetLoaderCallback(assetWrapper, bytes);
    }
}
/**
 * Rive class representing a FileAsset with relevant metadata fields to describe
 * an asset associated wtih the Rive File
 */
class FileAssetWrapper {
    constructor(nativeAsset, session = null) {
        this._nativeFileAsset = nativeAsset;
        this._session = session;
    }
    decode(bytes) {
        // The session travels with the asset so a deferred file's assets are
        // session-typed without the caller needing to know the file's rendering mode.
        this._nativeFileAsset.decode(bytes, this._session);
    }
    get name() {
        return this._nativeFileAsset.name;
    }
    get fileExtension() {
        return this._nativeFileAsset.fileExtension;
    }
    get uniqueFilename() {
        return this._nativeFileAsset.uniqueFilename;
    }
    get isAudio() {
        return this._nativeFileAsset.isAudio;
    }
    get isImage() {
        return this._nativeFileAsset.isImage;
    }
    get isFont() {
        return this._nativeFileAsset.isFont;
    }
    get cdnUuid() {
        return this._nativeFileAsset.cdnUuid;
    }
    get nativeFileAsset() {
        return this._nativeFileAsset;
    }
}
/**
 * Rive class extending the FileAsset that exposes a `setRenderImage()` API with a
 * decoded Image (via the `decodeImage()` API) to set a new Image on the Rive FileAsset
 */
class ImageAssetWrapper extends FileAssetWrapper {
    setRenderImage(image) {
        this._nativeFileAsset.setRenderImage(image.nativeImage);
    }
}
/**
 * Rive class extending the FileAsset that exposes a `setAudioSource()` API with a
 * decoded Audio (via the `decodeAudio()` API) to set a new Audio on the Rive FileAsset
 */
class AudioAssetWrapper extends FileAssetWrapper {
    setAudioSource(audio) {
        this._nativeFileAsset.setAudioSource(audio.nativeAudio);
    }
}
/**
 * Rive class extending the FileAsset that exposes a `setFont()` API with a
 * decoded Font (via the `decodeFont()` API) to set a new Font on the Rive FileAsset
 */
class FontAssetWrapper extends FileAssetWrapper {
    setFont(font) {
        this._nativeFileAsset.setFont(font.nativeFont);
    }
}
class FakeFinalizationRegistry {
    constructor(_) { }
    register(object) {
        object.selfUnref = true;
    }
    unregister(_) { }
}
const MyFinalizationRegistry = typeof FinalizationRegistry !== "undefined"
    ? FinalizationRegistry
    : FakeFinalizationRegistry;
const finalizationRegistry = new MyFinalizationRegistry((ob) => {
    ob?.unref();
});
const createFinalization = (target, finalizable) => {
    const finalizer = new ObjectFinalizer(finalizable);
    finalizationRegistry.register(target, finalizer);
};



/***/ }),
/* 25 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   RiveFont: () => (/* binding */ RiveFont)
/* harmony export */ });
/* harmony import */ var _runtimeLoader__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(5);
/* harmony import */ var _fallbackFontFetch__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(26);


// Class to manage fallback fonts for Rive.
class RiveFont {
    // Class is never instantiated
    constructor() { }
    /**
     * Set a callback to dynamically set a list of fallback fonts based on the missing glyph and/or style of the default font.
     * Set null to clear the callback.
     * @param fontCallback Callback to set a list of fallback fonts.
     */
    static setFallbackFontCallback(fontCallback) {
        RiveFont._fallbackFontCallback = fontCallback ?? null;
        RiveFont._wireFallbackProc();
    }
    /**
     * @experimental Fetch a font for text that no font in the file, and no font
     * from the fallback font callback, can draw, as iOS and Android do with the
     * system's fonts. Pass `true` for the defaults, `false` or `null` to stop.
     *
     * The fonts are Noto's, picked by the missing character and, for Chinese,
     * Japanese and Korean, by the text's language or else the system languages
     * (see {@link RiveFont.setSystemLanguages}). Only the slice of a font
     * holding that character is fetched, at the weight nearest the text's.
     * Until it arrives the text draws without those characters; a font stays
     * loaded once fetched.
     *
     * Requests go to jsDelivr unless `url` names another host, so they need a
     * network and a content security policy that allows `connect-src` there.
     *
     * Off by default.
     */
    static setFallbackFontFetch(options) {
        // Setting the callback again has every text reshape with the fonts that
        // arrived.
        RiveFont._fallbackFontFetch = options
            ? new _fallbackFontFetch__WEBPACK_IMPORTED_MODULE_1__.FallbackFontFetch(options === true ? {} : options, RiveFont._wireFallbackProc)
            : null;
        RiveFont._wireFallbackProc();
    }
    /**
     * Set the preferred languages (BCP 47 tags, most preferred first) that text
     * without a `language` of its own shapes and falls back with, like
     * `navigator.languages` is for a page. Pass nothing to follow
     * `navigator.languages`, which is also what happens until this is called,
     * including when the browser's languages change.
     * @param languages The languages to use, or nothing for the browser's.
     */
    static setSystemLanguages(languages) {
        _runtimeLoader__WEBPACK_IMPORTED_MODULE_0__.RuntimeLoader.setSystemLanguages(languages ?? null);
    }
    // Get the pointer value to the Embind Font object from FontWrapper
    static _fontToPtr(fontWrapper) {
        if (fontWrapper == null)
            return null;
        const embindFont = fontWrapper.nativeFont;
        // Zero is a font that did not decode, which is no font to fall back to.
        return embindFont?.ptr?.() || null;
    }
    static _getFallbackPtr(fonts, index) {
        if (index < 0 || index >= fonts.length)
            return null;
        return RiveFont._fontToPtr(fonts[index]);
    }
    // What the user's callback gives for this request, if anything.
    static _callbackFontPtr(missingGlyph, fallbackFontIndex, weight, languages) {
        const fontsReturned = RiveFont._fallbackFontCallback?.(missingGlyph, weight, languages);
        if (Array.isArray(fontsReturned)) {
            return RiveFont._getFallbackPtr(fontsReturned, fallbackFontIndex);
        }
        // A single font is given to Rive the first time only; asked again, there
        // are no more fallbacks of the user's to try.
        return fallbackFontIndex === 0 ? RiveFont._fontToPtr(fontsReturned) : null;
    }
    // Gives Rive its fallback font callback once WASM is ready: the user's
    // callback first, then a fetched font for what it has nothing for.
    static _wireFallbackProc() {
        _runtimeLoader__WEBPACK_IMPORTED_MODULE_0__.RuntimeLoader.getInstance((rive) => {
            const fetched = RiveFont._fallbackFontFetch;
            if (!RiveFont._fallbackFontCallback && !fetched) {
                rive.setFallbackFontCallback(null);
                return;
            }
            rive.setFallbackFontCallback(((missingGlyph, fallbackFontIndex, weight, languages, cluster) => RiveFont._callbackFontPtr(missingGlyph, fallbackFontIndex, weight, languages ?? []) ??
                fetched
                    ?.font(missingGlyph, weight, languages ?? [], cluster ?? [])
                    ?.ptr() ??
                null));
        });
    }
}
RiveFont._fallbackFontCallback = null;
RiveFont._fallbackFontFetch = null;


/***/ }),
/* 26 */
/***/ ((__unused_webpack_module, __webpack_exports__, __webpack_require__) => {

"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   FallbackFontFetch: () => (/* binding */ FallbackFontFetch)
/* harmony export */ });
/* harmony import */ var _runtimeLoader__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(5);

const defaultUrl = "https://cdn.jsdelivr.net/npm/@rive-app/{family}@1";
// "e01-e5b,25cc" as flat [first, last] pairs.
function parseRanges(text) {
    const ranges = [];
    for (const range of text.split(",")) {
        const [first, last = first] = range.split("-");
        ranges.push(parseInt(first, 16), parseInt(last, 16));
    }
    return ranges;
}
// { name: "e01-e5b,25cc" }, as fonts.json and index.json list codepoints.
function parseNamed(named) {
    return Object.keys(named).map((name) => [name, parseRanges(named[name])]);
}
function inRanges(ranges, codepoint) {
    for (let i = 0; i < ranges.length; i += 2) {
        if (codepoint >= ranges[i] && codepoint <= ranges[i + 1]) {
            return true;
        }
    }
    return false;
}
// `name`, then the rest of `families`.
function first(name, families) {
    return [name].concat(families.filter((other) => other !== name));
}
function hasSubtags(tag, subtags) {
    return (tag[0] === subtags[0] && subtags.every((subtag) => tag.includes(subtag)));
}
// One Han codepoint is drawn differently by each family, so the first
// language that names one decides, as it does on iOS and Android.
function hanOrder(index, languages) {
    for (const language of languages) {
        const tag = language.toLowerCase().split(/[-_]/);
        for (const [subtags, family] of index.hanLanguages) {
            if (hasSubtags(tag, subtags)) {
                return first(family, index.han);
            }
        }
    }
    return index.han;
}
function candidates(index, missing, languages, cluster) {
    const block = index.blocks.find(([, ranges]) => inRanges(ranges, missing));
    const families = !block
        ? []
        : block[0] === "han"
            ? hanOrder(index, languages)
            : block[0].split(" ");
    const text = families.filter((name) => name !== index.emojiFamily);
    if (cluster.includes(0xfe0e)) {
        // Asked to draw as text, so in colour only where no text font has it.
        return text.length < families.length
            ? text.concat(index.emojiFamily)
            : text;
    }
    return cluster.some((codepoint) => inRanges(index.emoji, codepoint))
        ? first(index.emojiFamily, families)
        : families;
}
// The subset with `missing` that has the most of its cluster: an emoji
// sequence only joins up in a font that has every part of it.
function subsetOf(family, missing, cluster) {
    const key = `${missing} ${cluster}`;
    let index = family.found.get(key);
    if (index === undefined) {
        index = -1;
        let most = -1;
        family.subsets.forEach(([, ranges], at) => {
            const count = inRanges(ranges, missing)
                ? cluster.filter((codepoint) => inRanges(ranges, codepoint)).length
                : -1;
            if (count > most) {
                most = count;
                index = at;
            }
        });
        family.found.set(key, index);
    }
    return index;
}
// Promise chains below, as an async function or an array spread adds its ES5
// helpers to this file, a third of its size.
function fetchOk(url) {
    // The font host has no need to learn which page drew the text.
    return fetch(url, { referrerPolicy: "no-referrer" }).then((response) => {
        if (!response.ok) {
            throw new Error(`${url} answered ${response.status}`);
        }
        return response;
    });
}
function fetchJson(url) {
    return fetchOk(url).then((response) => response.json());
}
function fetchIndex(url) {
    return fetchJson(url).then((json) => ({
        blocks: parseNamed(json.blocks),
        han: [].concat(json.han || []),
        hanLanguages: Object.keys(json.hanLanguages).map((tag) => [tag.split("-"), json.hanLanguages[tag]]),
        emojiFamily: json.emojiFamily,
        emoji: parseRanges(json.emoji),
    }));
}
function fetchFamily(url) {
    return fetchJson(url).then(({ weights, subsets }) => {
        if (!Array.isArray(weights) || !weights.length) {
            throw new Error(`${url} lists no weights`);
        }
        return { weights, subsets: parseNamed(subsets), found: new Map() };
    });
}
function fetchFont(url) {
    return fetchOk(url)
        .then((response) => response.arrayBuffer())
        .then((bytes) => new Promise((resolve) => _runtimeLoader__WEBPACK_IMPORTED_MODULE_0__.RuntimeLoader.getInstance((rive) => rive.decodeFont(new Uint8Array(bytes), resolve, null))))
        .then((font) => {
        if (!font.ptr()) {
            throw new Error(`${url} is not a font`);
        }
        return font;
    });
}
/**
 * @internal Finds a font for text nothing else can draw: the Noto families
 * the index lists for the missing codepoint, then the one slice of a family
 * with that codepoint, each fetched on first use.
 */
class FallbackFontFetch {
    constructor(options, 
    // Called when a fetch settles, as another font may now be given.
    changed) {
        this.options = options;
        this.changed = changed;
    }
    // Null while a fetch is on its way, and when no family has `missing`.
    font(missing, weight, languages, cluster) {
        const index = this.load(`${this.url("index")}/index.json`, fetchIndex);
        if (typeof index === "string") {
            return null;
        }
        for (const name of candidates(index, missing, languages, cluster)) {
            const url = this.url(name);
            const family = this.load(`${url}/fonts.json`, fetchFamily);
            if (family === "loading") {
                return null;
            }
            if (family === "failed") {
                continue;
            }
            const subset = subsetOf(family, missing, cluster);
            if (subset < 0) {
                continue;
            }
            const nearest = family.weights.reduce((best, other) => Math.abs(other - weight) < Math.abs(best - weight) ? other : best);
            const font = this.load(`${url}/${family.subsets[subset][0]}-${nearest}.ttf`, fetchFont);
            if (font !== "failed") {
                return font === "loading" ? null : font;
            }
        }
        return null;
    }
    url(name) {
        return (this.options.url ?? defaultUrl).replace(/\{family\}/g, `noto-${name}`);
    }
    load(url, request) {
        const fetched = FallbackFontFetch.fetched;
        let entry = fetched.get(url);
        if (entry === undefined) {
            entry = "loading";
            fetched.set(url, entry);
            // Called in an executor, so a fetch that throws fails like any other.
            new Promise((resolve) => resolve(request(url)))
                .catch((error) => {
                if (!FallbackFontFetch.warned) {
                    FallbackFontFetch.warned = true;
                    console.warn("[Rive] A fallback font could not be fetched, so some text " +
                        "may not draw.", error);
                }
                return "failed";
            })
                .then((loaded) => {
                fetched.set(url, loaded);
                this.changed();
            });
        }
        return entry;
    }
}
FallbackFontFetch.warned = false;
// By URL and for the life of the page, so turning this on again fetches
// nothing twice.
FallbackFontFetch.fetched = new Map();


/***/ })
/******/ 	]);
/************************************************************************/
/******/ 	// The module cache
/******/ 	var __webpack_module_cache__ = {};
/******/ 	
/******/ 	// The require function
/******/ 	function __webpack_require__(moduleId) {
/******/ 		// Check if module is in cache
/******/ 		var cachedModule = __webpack_module_cache__[moduleId];
/******/ 		if (cachedModule !== undefined) {
/******/ 			return cachedModule.exports;
/******/ 		}
/******/ 		// Create a new module (and put it into the cache)
/******/ 		var module = __webpack_module_cache__[moduleId] = {
/******/ 			// no module.id needed
/******/ 			// no module.loaded needed
/******/ 			exports: {}
/******/ 		};
/******/ 	
/******/ 		// Execute the module function
/******/ 		__webpack_modules__[moduleId](module, module.exports, __webpack_require__);
/******/ 	
/******/ 		// Return the exports of the module
/******/ 		return module.exports;
/******/ 	}
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/compat get default export */
/******/ 	(() => {
/******/ 		// getDefaultExport function for compatibility with non-harmony modules
/******/ 		__webpack_require__.n = (module) => {
/******/ 			var getter = module && module.__esModule ?
/******/ 				() => (module['default']) :
/******/ 				() => (module);
/******/ 			__webpack_require__.d(getter, { a: getter });
/******/ 			return getter;
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/define property getters */
/******/ 	(() => {
/******/ 		// define getter functions for harmony exports
/******/ 		__webpack_require__.d = (exports, definition) => {
/******/ 			for(var key in definition) {
/******/ 				if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 					Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 				}
/******/ 			}
/******/ 		};
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	(() => {
/******/ 		__webpack_require__.o = (obj, prop) => (Object.prototype.hasOwnProperty.call(obj, prop))
/******/ 	})();
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	(() => {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = (exports) => {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	})();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// This entry needs to be wrapped in an IIFE because it needs to be in strict mode.
(() => {
"use strict";
__webpack_require__.r(__webpack_exports__);
/* harmony export */ __webpack_require__.d(__webpack_exports__, {
/* harmony export */   Alignment: () => (/* binding */ Alignment),
/* harmony export */   DataEnum: () => (/* binding */ DataEnum),
/* harmony export */   DataType: () => (/* binding */ DataType),
/* harmony export */   DeprecationKeys: () => (/* binding */ DeprecationKeys),
/* harmony export */   DrawOptimizationOptions: () => (/* binding */ DrawOptimizationOptions),
/* harmony export */   EventType: () => (/* binding */ EventType),
/* harmony export */   Fit: () => (/* binding */ Fit),
/* harmony export */   Layout: () => (/* binding */ Layout),
/* harmony export */   LoopType: () => (/* binding */ LoopType),
/* harmony export */   Rive: () => (/* binding */ Rive),
/* harmony export */   RiveEventType: () => (/* binding */ RiveEventType),
/* harmony export */   RiveFile: () => (/* binding */ RiveFile),
/* harmony export */   RiveFont: () => (/* reexport safe */ _utils__WEBPACK_IMPORTED_MODULE_5__.RiveFont),
/* harmony export */   RuntimeLoader: () => (/* reexport safe */ _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader),
/* harmony export */   SemanticMode: () => (/* reexport safe */ _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticMode),
/* harmony export */   StateMachineInput: () => (/* binding */ StateMachineInput),
/* harmony export */   StateMachineInputType: () => (/* binding */ StateMachineInputType),
/* harmony export */   Testing: () => (/* binding */ Testing),
/* harmony export */   ViewModel: () => (/* binding */ ViewModel),
/* harmony export */   ViewModelInstance: () => (/* binding */ ViewModelInstance),
/* harmony export */   ViewModelInstanceArtboard: () => (/* binding */ ViewModelInstanceArtboard),
/* harmony export */   ViewModelInstanceAssetFont: () => (/* binding */ ViewModelInstanceAssetFont),
/* harmony export */   ViewModelInstanceAssetImage: () => (/* binding */ ViewModelInstanceAssetImage),
/* harmony export */   ViewModelInstanceBoolean: () => (/* binding */ ViewModelInstanceBoolean),
/* harmony export */   ViewModelInstanceColor: () => (/* binding */ ViewModelInstanceColor),
/* harmony export */   ViewModelInstanceEnum: () => (/* binding */ ViewModelInstanceEnum),
/* harmony export */   ViewModelInstanceList: () => (/* binding */ ViewModelInstanceList),
/* harmony export */   ViewModelInstanceNumber: () => (/* binding */ ViewModelInstanceNumber),
/* harmony export */   ViewModelInstanceString: () => (/* binding */ ViewModelInstanceString),
/* harmony export */   ViewModelInstanceTrigger: () => (/* binding */ ViewModelInstanceTrigger),
/* harmony export */   ViewModelInstanceValue: () => (/* binding */ ViewModelInstanceValue),
/* harmony export */   XRUnavailableError: () => (/* reexport safe */ _xr__WEBPACK_IMPORTED_MODULE_1__.XRUnavailableError),
/* harmony export */   decodeAudio: () => (/* binding */ decodeAudio),
/* harmony export */   decodeFont: () => (/* binding */ decodeFont),
/* harmony export */   decodeImage: () => (/* binding */ decodeImage)
/* harmony export */ });
/* harmony import */ var _animation__WEBPACK_IMPORTED_MODULE_0__ = __webpack_require__(1);
/* harmony import */ var _xr__WEBPACK_IMPORTED_MODULE_1__ = __webpack_require__(3);
/* harmony import */ var _xr_driver__WEBPACK_IMPORTED_MODULE_2__ = __webpack_require__(4);
/* harmony import */ var _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__ = __webpack_require__(5);
/* harmony import */ var _semantics__WEBPACK_IMPORTED_MODULE_4__ = __webpack_require__(9);
/* harmony import */ var _utils__WEBPACK_IMPORTED_MODULE_5__ = __webpack_require__(15);






class RiveError extends Error {
    constructor() {
        super(...arguments);
        this.isHandledError = true;
    }
}



// #regions helpers
const resolveErrorMessage = (error) => error && error.isHandledError
    ? error.message
    : "Problem loading file; may be corrupt!";
// #region layout
// Fit options for the canvas
var Fit;
(function (Fit) {
    Fit["Cover"] = "cover";
    Fit["Contain"] = "contain";
    Fit["Fill"] = "fill";
    Fit["FitWidth"] = "fitWidth";
    Fit["FitHeight"] = "fitHeight";
    Fit["None"] = "none";
    Fit["ScaleDown"] = "scaleDown";
    Fit["Layout"] = "layout";
})(Fit || (Fit = {}));
// Alignment options for the canvas
var Alignment;
(function (Alignment) {
    Alignment["Center"] = "center";
    Alignment["TopLeft"] = "topLeft";
    Alignment["TopCenter"] = "topCenter";
    Alignment["TopRight"] = "topRight";
    Alignment["CenterLeft"] = "centerLeft";
    Alignment["CenterRight"] = "centerRight";
    Alignment["BottomLeft"] = "bottomLeft";
    Alignment["BottomCenter"] = "bottomCenter";
    Alignment["BottomRight"] = "bottomRight";
})(Alignment || (Alignment = {}));
// Drawing optimization options
var DrawOptimizationOptions;
(function (DrawOptimizationOptions) {
    DrawOptimizationOptions["AlwaysDraw"] = "alwaysDraw";
    DrawOptimizationOptions["DrawOnChanged"] = "drawOnChanged";
})(DrawOptimizationOptions || (DrawOptimizationOptions = {}));
// Alignment options for Rive animations in a HTML canvas
class Layout {
    constructor(params) {
        this.fit = params?.fit ?? Fit.Contain;
        this.alignment = params?.alignment ?? Alignment.Center;
        this.layoutScaleFactor = params?.layoutScaleFactor ?? 1;
        this.minX = params?.minX ?? 0;
        this.minY = params?.minY ?? 0;
        this.maxX = params?.maxX ?? 0;
        this.maxY = params?.maxY ?? 0;
    }
    // Alternative constructor to build a Layout from an interface/object
    static new({ fit, alignment, minX, minY, maxX, maxY, }) {
        warnOnce(DeprecationKeys.legacyConstructors, "This function is deprecated: please use `new Layout({})` instead");
        return new Layout({ fit, alignment, minX, minY, maxX, maxY });
    }
    /**
     * Makes a copy of the layout, replacing any specified parameters
     */
    copyWith({ fit, alignment, layoutScaleFactor, minX, minY, maxX, maxY, }) {
        return new Layout({
            fit: fit ?? this.fit,
            alignment: alignment ?? this.alignment,
            layoutScaleFactor: layoutScaleFactor ?? this.layoutScaleFactor,
            minX: minX ?? this.minX,
            minY: minY ?? this.minY,
            maxX: maxX ?? this.maxX,
            maxY: maxY ?? this.maxY,
        });
    }
    // Returns fit for the Wasm runtime format
    runtimeFit(rive) {
        if (this.cachedRuntimeFit)
            return this.cachedRuntimeFit;
        let fit;
        if (this.fit === Fit.Cover)
            fit = rive.Fit.cover;
        else if (this.fit === Fit.Contain)
            fit = rive.Fit.contain;
        else if (this.fit === Fit.Fill)
            fit = rive.Fit.fill;
        else if (this.fit === Fit.FitWidth)
            fit = rive.Fit.fitWidth;
        else if (this.fit === Fit.FitHeight)
            fit = rive.Fit.fitHeight;
        else if (this.fit === Fit.ScaleDown)
            fit = rive.Fit.scaleDown;
        else if (this.fit === Fit.Layout)
            fit = rive.Fit.layout;
        else
            fit = rive.Fit.none;
        this.cachedRuntimeFit = fit;
        return fit;
    }
    // Returns alignment for the Wasm runtime format
    runtimeAlignment(rive) {
        if (this.cachedRuntimeAlignment)
            return this.cachedRuntimeAlignment;
        let alignment;
        if (this.alignment === Alignment.TopLeft)
            alignment = rive.Alignment.topLeft;
        else if (this.alignment === Alignment.TopCenter)
            alignment = rive.Alignment.topCenter;
        else if (this.alignment === Alignment.TopRight)
            alignment = rive.Alignment.topRight;
        else if (this.alignment === Alignment.CenterLeft)
            alignment = rive.Alignment.centerLeft;
        else if (this.alignment === Alignment.CenterRight)
            alignment = rive.Alignment.centerRight;
        else if (this.alignment === Alignment.BottomLeft)
            alignment = rive.Alignment.bottomLeft;
        else if (this.alignment === Alignment.BottomCenter)
            alignment = rive.Alignment.bottomCenter;
        else if (this.alignment === Alignment.BottomRight)
            alignment = rive.Alignment.bottomRight;
        else
            alignment = rive.Alignment.center;
        this.cachedRuntimeAlignment = alignment;
        return alignment;
    }
}
// #endregion
// #region runtime

// #endregion
// #region state machines
/**
 * @deprecated State machine inputs are deprecated and will be removed in a
 * future major version: please use data binding properties instead. See
 * {@link https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs}
 * for how to migrate.
 */
var StateMachineInputType;
(function (StateMachineInputType) {
    StateMachineInputType[StateMachineInputType["Number"] = 56] = "Number";
    StateMachineInputType[StateMachineInputType["Trigger"] = 58] = "Trigger";
    StateMachineInputType[StateMachineInputType["Boolean"] = 59] = "Boolean";
})(StateMachineInputType || (StateMachineInputType = {}));
/**
 * An input for a state machine
 * @deprecated State machine inputs are deprecated and will be removed in a
 * future major version: please use data binding properties instead. See
 * {@link https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs}
 * for how to migrate.
 */
class StateMachineInput {
    constructor(type, runtimeInput, onChange) {
        this.type = type;
        this.runtimeInput = runtimeInput;
        this.onChange = onChange;
    }
    /**
     * Returns the name of the input
     */
    get name() {
        return this.runtimeInput.name;
    }
    /**
     * Returns the current value of the input
     */
    get value() {
        return this.runtimeInput.value;
    }
    /**
     * Sets the value of the input
     */
    set value(value) {
        this.runtimeInput.value = value;
        this.onChange?.();
    }
    /**
     * Fires a trigger; does nothing on Number or Boolean input types
     */
    fire() {
        if (this.type === StateMachineInputType.Trigger) {
            this.runtimeInput.fire();
            this.onChange?.();
        }
    }
    /**
     * Deletes the input
     */
    delete() {
        this.runtimeInput = null;
    }
}
/**
 * @deprecated Subscribing to Rive Events at runtime is deprecated and will be removed in a future major
 * version: please use data binding instead. See
 * {@link https://rive.app/docs/runtimes/web/rive-events} for how to migrate.
 */
var RiveEventType;
(function (RiveEventType) {
    RiveEventType[RiveEventType["General"] = 128] = "General";
    RiveEventType[RiveEventType["OpenUrl"] = 131] = "OpenUrl";
})(RiveEventType || (RiveEventType = {}));
class BaseArtboard {
    constructor(_isBindableArtboard) {
        this.isBindableArtboard = false;
        this.isBindableArtboard = _isBindableArtboard;
    }
}
class Artboard extends BaseArtboard {
    constructor(artboard, _file) {
        super(false);
        this.nativeArtboard = artboard;
        this.file = _file;
    }
}
class BindableArtboard extends BaseArtboard {
    constructor(artboard) {
        super(true);
        this.selfUnref = false;
        this.nativeArtboard = artboard;
    }
    set viewModel(value) {
        this.nativeViewModel = value.nativeInstance;
    }
    destroy() {
        if (this.selfUnref) {
            this.nativeArtboard.unref();
            this.nativeViewModel?.unref();
        }
    }
}
class StateMachine {
    /**
     * Whether this state machine has focus nodes
     */
    get hasFocusNodes() {
        return this.instance.hasFocusNodes();
    }
    /**
     * @constructor
     * @param stateMachine runtime state machine object
     * @param instance runtime state machine instance object
     */
    constructor(stateMachine, runtime, playing, artboard, onInputChange) {
        this.stateMachine = stateMachine;
        this.playing = playing;
        this.artboard = artboard;
        this.onInputChange = onInputChange;
        /**
         * Caches the inputs from the runtime
         */
        this.inputs = [];
        this.instance = new runtime.StateMachineInstance(stateMachine, artboard);
        this.initInputs(runtime);
    }
    get name() {
        return this.stateMachine.name;
    }
    /**
     * Returns a list of state names that have changed on this frame
     */
    get statesChanged() {
        const names = [];
        for (let i = 0; i < this.instance.stateChangedCount(); i++) {
            names.push(this.instance.stateChangedNameByIndex(i));
        }
        return names;
    }
    /**
     * Advances the state machine instance by a given time.
     * @param time - the time to advance the animation by in seconds
     */
    advance(time) {
        this.instance.advance(time);
    }
    /**
     * Advances the state machine instance by a given time and apply changes to artboard.
     * @param time - the time to advance the animation by in seconds
     * @returns false once the state machine has nothing left to animate
     */
    advanceAndApply(time) {
        return this.instance.advanceAndApply(time);
    }
    /**
     * Enables semantic tree tracking for this state machine instance.
     */
    enableSemantics() {
        this.instance.enableSemantics();
    }
    /**
     * Returns the incremental semantic diff since the last call, or null
     * if semantics is not enabled or nothing changed.
     */
    drainSemanticsDiff() {
        return this.instance.drainSemanticsDiff();
    }
    /**
     * Fire a semantic action (tap, increase, decrease) on a node.
     * @param nodeId - The semantic node ID to target
     * @param actionType - 0 = tap, 1 = increase, 2 = decrease
     */
    fireSemanticAction(nodeId, actionType) {
        this.onInputChange?.();
        this.instance.fireSemanticAction(nodeId, actionType);
    }
    /**
     * When tools that enable accessible experiences traverse elements with focus,
     * we should call this method to focus the semantic node. It will also trigger
     * focus on any Focus listeners for this node
     * @param nodeId ID of the Semantic Node to focus
     * @returns boolean - True if focus was set, false otherwise
     */
    focusSemanticNode(nodeId) {
        this.onInputChange?.();
        return this.instance.focusSemanticNode(nodeId);
    }
    /**
     * Returns the number of events reported from the last advance call
     * @returns Number of events reported
     */
    reportedEventCount() {
        return this.instance.reportedEventCount();
    }
    /**
     * Returns a RiveEvent object emitted from the last advance call at the given index
     * of a list of potentially multiple events. If an event at the index is not found,
     * undefined is returned.
     * @param i index of the event reported in a list of potentially multiple events
     * @returns RiveEvent or extended RiveEvent object returned, or undefined
     */
    reportedEventAt(i) {
        return this.instance.reportedEventAt(i);
    }
    /**
     * Fetches references to the state machine's inputs and caches them
     * @param runtime an instance of the runtime; needed for the SMIInput types
     */
    initInputs(runtime) {
        // Fetch the inputs from the runtime if we don't have them
        for (let i = 0; i < this.instance.inputCount(); i++) {
            const input = this.instance.input(i);
            this.inputs.push(this.mapRuntimeInput(input, runtime));
        }
    }
    /**
     * Maps a runtime input to it's appropriate type
     * @param input
     */
    mapRuntimeInput(input, runtime) {
        if (input.type === runtime.SMIInput.bool) {
            return new StateMachineInput(StateMachineInputType.Boolean, input.asBool(), this.onInputChange);
        }
        else if (input.type === runtime.SMIInput.number) {
            return new StateMachineInput(StateMachineInputType.Number, input.asNumber(), this.onInputChange);
        }
        else if (input.type === runtime.SMIInput.trigger) {
            return new StateMachineInput(StateMachineInputType.Trigger, input.asTrigger(), this.onInputChange);
        }
    }
    /**
     * Deletes the backing Wasm state machine instance; once this is called, this
     * state machine is no more.
     */
    cleanup() {
        this.inputs.forEach((input) => {
            input.delete();
        });
        this.inputs.length = 0;
        this.instance.delete();
    }
    bindViewModelInstance(viewModelInstance) {
        if (viewModelInstance.runtimeInstance != null) {
            this.instance.bindViewModelInstance(viewModelInstance.runtimeInstance);
        }
    }
    /**
     * Get metadata about the state of focus if applicable for this state machine.
     * @returns FocusState - { hasFocus: boolean, expectsKeyboardInput: boolean, expectsTextInput: boolean }
     */
    focusState() {
        return this.instance.focusState();
    }
    /**
     * Clear focus from the Rive focus node tree.
     */
    clearFocus() {
        this.onInputChange?.();
        this.instance.clearFocus();
    }
}
// #endregion
// #region animator
/**
 * Manages animation
 */
class Animator {
    /**
     * Constructs a new animator
     * @constructor
     * @param runtime Rive runtime; needed to instance animations & state machines
     * @param artboard the artboard that holds all animations and state machines
     * @param animations optional list of animations
     * @param stateMachines optional list of state machines
     */
    constructor(runtime, artboard, eventManager, animations = [], stateMachines = []) {
        this.runtime = runtime;
        this.artboard = artboard;
        this.eventManager = eventManager;
        this.animations = animations;
        this.stateMachines = stateMachines;
    }
    /**
     * Adds animations and state machines by their names. If names are shared
     * between animations & state machines, then the first one found will be
     * created. Best not to use the same names for these in your Rive file.
     * @param animatable the name(s) of animations and state machines to add
     * @returns a list of names of the playing animations and state machines
     */
    add(animatables, playing, fireEvent = true, semanticsActive = false) {
        animatables = mapToStringArray(animatables);
        // If animatables is empty, play or pause everything
        if (animatables.length === 0) {
            this.animations.forEach((a) => (a.playing = playing));
            this.stateMachines.forEach((m) => (m.playing = playing));
        }
        else {
            // Play/pause already instanced items, or create new instances
            const instancedAnimationNames = this.animations.map((a) => a.name);
            const instancedMachineNames = this.stateMachines.map((m) => m.name);
            for (let i = 0; i < animatables.length; i++) {
                const aIndex = instancedAnimationNames.indexOf(animatables[i]);
                const mIndex = instancedMachineNames.indexOf(animatables[i]);
                if (aIndex >= 0 || mIndex >= 0) {
                    if (aIndex >= 0) {
                        // Animation is instanced, play/pause it
                        this.animations[aIndex].playing = playing;
                    }
                    else {
                        // State machine is instanced, play/pause it
                        this.stateMachines[mIndex].playing = playing;
                    }
                }
                else {
                    // Try to create a new animation instance
                    const anim = this.artboard.animationByName(animatables[i]);
                    if (anim) {
                        const newAnimation = new _animation__WEBPACK_IMPORTED_MODULE_0__.Animation(anim, this.artboard, this.runtime, playing);
                        // Display the first frame of the specified animation
                        newAnimation.advance(0);
                        newAnimation.apply(1.0);
                        this.animations.push(newAnimation);
                    }
                    else {
                        // Try to create a new state machine instance
                        const sm = this.artboard.stateMachineByName(animatables[i]);
                        if (sm) {
                            const newStateMachine = new StateMachine(sm, this.runtime, playing, this.artboard, this.onInputChange);
                            if (semanticsActive) {
                                newStateMachine.enableSemantics();
                            }
                            this.stateMachines.push(newStateMachine);
                        }
                    }
                }
            }
        }
        // Fire play/paused events for animations
        if (fireEvent) {
            if (playing) {
                this.eventManager.fire({
                    type: EventType.Play,
                    data: this.playing,
                });
            }
            else {
                this.eventManager.fire({
                    type: EventType.Pause,
                    data: this.paused,
                });
            }
        }
        return playing ? this.playing : this.paused;
    }
    /**
     * Adds linear animations by their names.
     * @param animatables the name(s) of animations to add
     * @param playing whether animations should play on instantiation
     */
    initLinearAnimations(animatables, playing, isFallingBackFromStateMachines = false) {
        // Play/pause already instanced items, or create new instances
        // This validation is kept to maintain compatibility with current behavior.
        // But given that it this is called during artboard initialization
        // it should probably be safe to remove.
        const instancedAnimationNames = this.animations.map((a) => a.name);
        for (let i = 0; i < animatables.length; i++) {
            const aIndex = instancedAnimationNames.indexOf(animatables[i]);
            if (aIndex >= 0) {
                this.animations[aIndex].playing = playing;
            }
            else {
                // Try to create a new animation instance
                const anim = this.artboard.animationByName(animatables[i]);
                if (anim) {
                    const newAnimation = new _animation__WEBPACK_IMPORTED_MODULE_0__.Animation(anim, this.artboard, this.runtime, playing);
                    // Display the first frame of the specified animation
                    newAnimation.advance(0);
                    newAnimation.apply(1.0);
                    this.animations.push(newAnimation);
                }
                else if (isFallingBackFromStateMachines) { // Throw LoadError if we cannot load the state machine name at all
                    const smInitializationMessage = `State Machine with name ${animatables[i]} not found`;
                    throw new RiveError(smInitializationMessage);
                }
                else {
                    console.error(`Animation with name ${animatables[i]} not found.`);
                }
            }
        }
    }
    /**
     * Adds state machines by their names.
     * @param animatables the name(s) of state machines to add
     * @param playing whether state machines should play on instantiation
     */
    initStateMachines(animatables, playing, semanticsActive) {
        // Play/pause already instanced items, or create new instances
        // This validation is kept to maintain compatibility with current behavior.
        // But given that it this is called during artboard initialization
        // it should probably be safe to remove.
        const instancedStateMachineNames = this.stateMachines.map((a) => a.name);
        for (let i = 0; i < animatables.length; i++) {
            const aIndex = instancedStateMachineNames.indexOf(animatables[i]);
            if (aIndex >= 0) {
                this.stateMachines[aIndex].playing = playing;
            }
            else {
                // Try to create a new state machine instance
                const sm = this.artboard.stateMachineByName(animatables[i]);
                if (sm) {
                    const newStateMachine = new StateMachine(sm, this.runtime, playing, this.artboard, this.onInputChange);
                    if (semanticsActive) {
                        newStateMachine.enableSemantics();
                    }
                    this.stateMachines.push(newStateMachine);
                }
                else {
                    console.warn(`State Machine with name ${animatables[i]} not found. Falling back to find an animation with the same name.`);
                    // TODO: Remove this fallback in next major release as it complicates initialization.
                    // In order to maintain compatibility with current behavior, if a state machine is not found
                    // we look for an animation with the same name
                    this.initLinearAnimations([animatables[i]], playing, true);
                }
            }
        }
    }
    /**
     * Play the named animations/state machines
     * @param animatables the names of the animations/machines to play; plays all if empty
     * @returns a list of the playing items
     */
    play(animatables) {
        return this.add(animatables, true);
    }
    /**
     * Advance state machines if they are paused after initialization
     */
    advanceIfPaused() {
        this.stateMachines.forEach((sm) => {
            if (!sm.playing) {
                sm.advanceAndApply(0);
            }
        });
    }
    /**
     * Pauses named animations and state machines, or everything if nothing is
     * specified
     * @param animatables names of the animations and state machines to pause
     * @returns a list of names of the animations and state machines paused
     */
    pause(animatables) {
        return this.add(animatables, false);
    }
    /**
     * Set time of named animations
     * @param animations names of the animations to scrub
     * @param value time scrub value, a floating point number to which the playhead is jumped
     * @returns a list of names of the animations that were scrubbed
     */
    scrub(animatables, value) {
        const forScrubbing = this.animations.filter((a) => animatables.includes(a.name));
        forScrubbing.forEach((a) => (a.scrubTo = value));
        return forScrubbing.map((a) => a.name);
    }
    /**
     * Returns a list of names of all animations and state machines currently
     * playing
     */
    get playing() {
        return this.animations
            .filter((a) => a.playing)
            .map((a) => a.name)
            .concat(this.stateMachines.filter((m) => m.playing).map((m) => m.name));
    }
    /**
     * Returns a list of names of all animations and state machines currently
     * paused
     */
    get paused() {
        return this.animations
            .filter((a) => !a.playing)
            .map((a) => a.name)
            .concat(this.stateMachines.filter((m) => !m.playing).map((m) => m.name));
    }
    /**
     * Stops and removes all named animations and state machines
     * @param animatables animations and state machines to remove
     * @returns a list of names of removed items
     */
    stop(animatables) {
        animatables = mapToStringArray(animatables);
        // If nothing's specified, wipe them out, all of them
        let removedNames = [];
        // Stop everything
        if (animatables.length === 0) {
            removedNames = this.animations
                .map((a) => a.name)
                .concat(this.stateMachines.map((m) => m.name));
            // Clean up before emptying the arrays
            this.animations.forEach((a) => a.cleanup());
            this.stateMachines.forEach((m) => m.cleanup());
            // Empty out the arrays
            this.animations.splice(0, this.animations.length);
            this.stateMachines.splice(0, this.stateMachines.length);
        }
        else {
            // Remove only the named animations/state machines
            const animationsToRemove = this.animations.filter((a) => animatables.includes(a.name));
            animationsToRemove.forEach((a) => {
                a.cleanup();
                this.animations.splice(this.animations.indexOf(a), 1);
            });
            const machinesToRemove = this.stateMachines.filter((m) => animatables.includes(m.name));
            machinesToRemove.forEach((m) => {
                m.cleanup();
                this.stateMachines.splice(this.stateMachines.indexOf(m), 1);
            });
            removedNames = animationsToRemove
                .map((a) => a.name)
                .concat(machinesToRemove.map((m) => m.name));
        }
        this.eventManager.fire({
            type: EventType.Stop,
            data: removedNames,
        });
        // Return the list of animations removed
        return removedNames;
    }
    /**
     * Returns true if at least one animation is active
     */
    get isPlaying() {
        return (this.animations.reduce((acc, curr) => acc || curr.playing, false) ||
            this.stateMachines.reduce((acc, curr) => acc || curr.playing, false));
    }
    /**
     * Returns true if all animations are paused and there's at least one animation
     */
    get isPaused() {
        return (!this.isPlaying &&
            (this.animations.length > 0 || this.stateMachines.length > 0));
    }
    /**
     * Returns true if there are no playing or paused animations/state machines
     */
    get isStopped() {
        return this.animations.length === 0 && this.stateMachines.length === 0;
    }
    /**
     * If there are no animations or state machines, add the first one found
     * @returns the name of the animation or state machine instanced
     */
    atLeastOne(playing, fireEvent = true, semanticsActive = false) {
        let instancedName;
        if (this.animations.length === 0 && this.stateMachines.length === 0) {
            if (this.artboard.animationCount() > 0) {
                // Warn only when the v3 default would actually change what plays
                if (this.artboard.stateMachineCount() > 0) {
                    warnOnce(DeprecationKeys.defaultStateMachine, "No `stateMachine` was specified, so the artboard's first linear animation is playing by default. " +
                        "In the next major version, the artboard's state machine will be played by default instead when one exists. " +
                        "Pass the `stateMachine` parameter to adopt that behavior now.");
                }
                // Add the first animation
                this.add([(instancedName = this.artboard.animationByIndex(0).name)], playing, fireEvent);
            }
            else if (this.artboard.stateMachineCount() > 0) {
                // Add the first state machine
                this.add([(instancedName = this.artboard.stateMachineByIndex(0).name)], playing, fireEvent, semanticsActive);
            }
        }
        return instancedName;
    }
    /**
     * Checks if any animations have looped and if so, fire the appropriate event
     */
    handleLooping() {
        for (const animation of this.animations.filter((a) => a.playing)) {
            // Emit if the animation looped
            if (animation.loopValue === 0 && animation.loopCount) {
                animation.loopCount = 0;
                // This is a one-shot; if it has ended, delete the instance
                this.stop(animation.name);
            }
            else if (animation.loopValue === 1 && animation.loopCount) {
                this.eventManager.fire({
                    type: EventType.Loop,
                    data: { animation: animation.name, type: LoopType.Loop },
                });
                animation.loopCount = 0;
            }
            // Wasm indicates a loop at each time the animation
            // changes direction, so a full loop/lap occurs every
            // two loop counts
            else if (animation.loopValue === 2 && animation.loopCount > 1) {
                this.eventManager.fire({
                    type: EventType.Loop,
                    data: { animation: animation.name, type: LoopType.PingPong },
                });
                animation.loopCount = 0;
            }
        }
    }
    /**
     * Checks if states have changed in state machines and fires a statechange
     * event
     */
    handleStateChanges() {
        const statesChanged = [];
        for (const stateMachine of this.stateMachines.filter((sm) => sm.playing)) {
            statesChanged.push(...stateMachine.statesChanged);
        }
        if (statesChanged.length > 0) {
            this.eventManager.fire({
                type: EventType.StateChange,
                data: statesChanged,
            });
        }
    }
    handleAdvancing(time) {
        this.eventManager.fire({
            type: EventType.Advance,
            data: time,
        });
    }
}
// #endregion
// #region events
/**
 * Supported event types triggered in Rive
 */
var EventType;
(function (EventType) {
    EventType["Load"] = "load";
    EventType["LoadError"] = "loaderror";
    EventType["Play"] = "play";
    EventType["Pause"] = "pause";
    EventType["Stop"] = "stop";
    /**
     * @deprecated Loop events are deprecated and will be removed in a future
     * major version: they are only reported for linear animation playback, which
     * is deprecated. Use a state machine to control playback and data binding to
     * react to changes instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide} for how
     * to migrate.
     */
    EventType["Loop"] = "loop";
    EventType["Draw"] = "draw";
    EventType["Advance"] = "advance";
    /**
     * @deprecated Subscribing to state change events at runtime is deprecated
     * and will be removed in a future major version: use data binding (view model
     * property observers) or state machine actions to react to changes from your
     * graphic instead. See
     * {@link https://rive.app/docs/editor/state-machine/states#actions} for more details.
     */
    EventType["StateChange"] = "statechange";
    /**
     * @deprecated Subscribing to Rive Events at runtime is deprecated and will be removed in a future
     * major version: please use data binding instead. See
     * {@link https://rive.app/docs/runtimes/web/rive-events} for how to migrate.
     */
    EventType["RiveEvent"] = "riveevent";
    EventType["AudioStatusChange"] = "audiostatuschange";
})(EventType || (EventType = {}));
const riveEventsDeprecationWarning = "Subscribing to Rive Events at runtime is deprecated and will be removed in a future major version: " +
    "please use data binding instead. See " +
    "https://rive.app/docs/runtimes/web/rive-events for how to migrate.";
const stateMachineInputsDeprecationWarning = "State machine inputs are deprecated and will be removed in a future major version: " +
    "please use data binding properties instead. See " +
    "https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs for how to migrate.";
const textRunsDeprecationWarning = "Text run APIs are deprecated and will be removed in a future major version: " +
    "please use data binding instead. See " +
    "https://rive.app/docs/editor/data-binding/migration-guide#updating-text-runs-at-runtime for how to migrate.";
const loopEventsDeprecationWarning = "Loop events are deprecated and will be removed in a future major version: " +
    "they are only reported for linear animation playback, which is deprecated. " +
    "Use a state machine to control playback and data binding to react to changes instead. See " +
    "https://rive.app/docs/editor/data-binding/migration-guide for how to migrate.";
const stateChangeEventsDeprecationWarning = "Subscribing to state change events at runtime is deprecated and will be removed in a future major version: " +
    "use data binding (view model property observers) or state machine actions to react to " +
    "changes from your graphic instead. See " +
    "https://rive.app/docs/editor/state-machine/states#actions for how to migrate.";
/**
 * The deprecations this runtime warns about. Each warning prints its own id, so
 * the value can be copied straight out of the console into
 * {@link Rive.suppressDeprecationWarnings}.
 */
const DeprecationKeys = {
    animationNames: "animation-names",
    animationsParam: "animations-param",
    defaultStateMachine: "default-state-machine",
    legacyConstructors: "legacy-constructors",
    legacyUnsubscribe: "legacy-unsubscribe",
    loopEvents: "loop-events",
    namesArray: "names-array",
    riveEvents: "rive-events",
    scrub: "scrub",
    stateChangeEvents: "state-change-events",
    stateMachineInputs: "state-machine-inputs",
    stateMachinesParam: "state-machines-param",
    textRuns: "text-runs",
};
// Derived from `DeprecationKeys`
const deprecationIds = new Set(Object.keys(DeprecationKeys).map((name) => DeprecationKeys[name]));
// Deprecations that a consumer has opted out of. Kept at module scope so
// `warnOnce` can read it without referencing the `Rive` class
const suppressedDeprecations = new Set();
/** @internal Backing store for `Rive.suppressDeprecationWarnings`. */
const setSuppressedDeprecations = (ids) => {
    suppressedDeprecations.clear();
    if (!Array.isArray(ids)) {
        console.warn("[Rive] `suppressDeprecationWarnings` expects an array of deprecation ids, " +
            `received ${typeof ids}. Nothing was suppressed.`);
        return;
    }
    for (const id of ids) {
        if (deprecationIds.has(id)) {
            suppressedDeprecations.add(id);
        }
    }
};
// Deprecation warnings already emitted; each is logged at most once per page
// session to avoid flooding the console when many instances are created.
const emittedWarnings = new Set();
/**
 * Logs a deprecation warning at most once per page session, unless its id has
 * been passed to `Rive.suppressDeprecationWarnings`.
 */
const warnOnce = (id, message) => {
    if (suppressedDeprecations.has(id)) {
        return;
    }
    const key = `${id}:${message}`;
    if (emittedWarnings.has(key)) {
        return;
    }
    emittedWarnings.add(key);
    console.warn(`[Rive: ${id}] ${message}\n` +
        `To suppress this warning, set Rive.suppressDeprecationWarnings = ["${id}"]`);
};
/**
 * Warns that a playback-control method received an array of names; the next
 * major version restricts these parameters to a single string, since playing
 * multiple animations or state machines at once will not be supported.
 */
const warnIfNamesArray = (names, methodName) => {
    if (Array.isArray(names)) {
        warnOnce(DeprecationKeys.namesArray, `Passing an array of names to \`${methodName}()\` is deprecated: in the next major version this parameter will be a single string, and playing multiple animations or state machines at once will not be supported.`);
    }
};
/**
 * Warns that a playback-control method received linear animation names;
 * name-based control remains supported for state machines only, so
 * user-specified linear animation names are going away in a future major
 * version.
 */
const warnDeprecatedAnimationNames = (methodName) => {
    warnOnce(DeprecationKeys.animationNames, `Passing linear animation names to \`${methodName}()\` is deprecated and will be removed in a future major version: ` +
        "Pass a single state machine name to control playback instead.");
};
/**
 * Looping types: one-shot, loop, and ping-pong
 * @deprecated Loop events are deprecated and will be removed in a future major
 * version: they are only reported for linear animation playback, which is
 * deprecated. Use a state machine to control playback and data binding to
 * react to changes instead.
 */
var LoopType;
(function (LoopType) {
    LoopType["OneShot"] = "oneshot";
    LoopType["Loop"] = "loop";
    LoopType["PingPong"] = "pingpong";
})(LoopType || (LoopType = {}));
// Manages Rive events and listeners
class EventManager {
    constructor(listeners = []) {
        this.listeners = listeners;
    }
    // Gets listeners of specified type
    getListeners(type) {
        return this.listeners.filter((e) => e.type === type);
    }
    // Adds a listener
    add(listener) {
        if (!this.listeners.includes(listener)) {
            this.listeners.push(listener);
        }
    }
    /**
     * Removes a listener
     * @param listener the listener with the callback to be removed
     */
    remove(listener) {
        // We can't simply look for the listener as it'll be a different instance to
        // one originally subscribed. Find all the listeners of the right type and
        // then check their callbacks which should match.
        for (let i = 0; i < this.listeners.length; i++) {
            const currentListener = this.listeners[i];
            if (currentListener.type === listener.type) {
                if (currentListener.callback === listener.callback) {
                    this.listeners.splice(i, 1);
                    break;
                }
            }
        }
    }
    /**
     * Clears all listeners of specified type, or every listener if no type is
     * specified
     * @param type the type of listeners to clear, or all listeners if not
     * specified
     */
    removeAll(type) {
        if (!type) {
            this.listeners.splice(0, this.listeners.length);
        }
        else {
            this.listeners
                .filter((l) => l.type === type)
                .forEach((l) => this.remove(l));
        }
    }
    // Fires an event
    fire(event) {
        const eventListeners = this.getListeners(event.type);
        eventListeners.forEach((listener) => listener.callback(event));
    }
}
// Manages a queue of tasks
class TaskQueueManager {
    constructor(eventManager) {
        this.eventManager = eventManager;
        this.queue = [];
    }
    // Adds a task top the queue
    add(task) {
        this.queue.push(task);
    }
    // Processes all tasks in the queue
    process() {
        while (this.queue.length > 0) {
            const task = this.queue.shift();
            if (task?.action) {
                task.action();
            }
            if (task?.event) {
                this.eventManager.fire(task.event);
            }
        }
    }
}
// #endregion
// #region Audio
var SystemAudioStatus;
(function (SystemAudioStatus) {
    SystemAudioStatus[SystemAudioStatus["AVAILABLE"] = 0] = "AVAILABLE";
    SystemAudioStatus[SystemAudioStatus["UNAVAILABLE"] = 1] = "UNAVAILABLE";
})(SystemAudioStatus || (SystemAudioStatus = {}));
// Class to handle audio context availability and status changes
class AudioManager extends EventManager {
    constructor() {
        super(...arguments);
        this._started = false;
        this._enabled = false;
        this._status = SystemAudioStatus.UNAVAILABLE;
    }
    async delay(time) {
        return new Promise((resolve) => setTimeout(resolve, time));
    }
    async timeout() {
        return new Promise((_, reject) => setTimeout(reject, 50));
    }
    // Alerts animations on status changes and removes the listeners to avoid alerting twice.
    reportToListeners() {
        this.fire({ type: EventType.AudioStatusChange });
        this.removeAll();
    }
    /**
     * The audio context has been resolved.
     * Alert any listeners that we can now play audio.
     * Rive will now play audio at the configured volume.
     */
    async enableAudio() {
        if (!this._enabled) {
            this._enabled = true;
            this._status = SystemAudioStatus.AVAILABLE;
            this.reportToListeners();
        }
    }
    /**
     * Check if we are able to play audio.
     *
     * We currently check the audio context, when resume() returns before a timeout we know that the
     * audio context is running and we can enable audio.
     */
    async testAudio() {
        if (this._status === SystemAudioStatus.UNAVAILABLE &&
            this._audioContext !== null) {
            // if the audio context is not available, it will never resume,
            // so the timeout will throw after 50ms and a new cycle will start
            try {
                await Promise.race([this._audioContext.resume(), this.timeout()]);
                this.enableAudio();
            }
            catch {
                // we expect the promise race to timeout, which we ignore.
            }
        }
    }
    /**
     * Establish audio for use with rive.
     * We both test if we can use audio intermittently and listen for user interaction.
     * The aim is to enable audio playback as soon as the browser allows this.
     */
    async _establishAudio() {
        if (!this._started) {
            this._started = true;
            // If window doesn't exist we assume they are not in a browser context
            // so audio will not be blocked
            if (typeof window == "undefined") {
                this.enableAudio();
            }
            else {
                this._audioContext = new AudioContext();
                this.listenForUserAction();
                while (this._status === SystemAudioStatus.UNAVAILABLE) {
                    await this.testAudio();
                    await this.delay(1000);
                }
            }
        }
    }
    listenForUserAction() {
        // NOTE: AudioContexts are ready immediately if requested in a ui callback
        // we *could* re request one in this listener.
        const _clickListener = async () => {
            // note this has "better" results than calling `await this.testAudio()`
            // as we force audio to be enabled in the current thread, rather than chancing
            // the thread to be passed over for some other async context
            this.enableAudio();
        };
        // NOTE: we should test this on mobile/pads
        document.addEventListener("pointerdown", _clickListener, {
            once: true,
        });
    }
    /**
     * Establish the audio context for rive, this lets rive know that we can play audio.
     */
    async establishAudio() {
        this._establishAudio();
    }
    get systemVolume() {
        if (this._status === SystemAudioStatus.UNAVAILABLE) {
            // We do an immediate test to avoid depending on the delay of the running test
            this.testAudio();
            return 0;
        }
        return 1;
    }
    get status() {
        return this._status;
    }
}
const audioManager = new AudioManager();
class FakeResizeObserver {
    observe() { }
    unobserve() { }
    disconnect() { }
}
const MyResizeObserver = globalThis.ResizeObserver || FakeResizeObserver;
/**
 * This class takes care of any observers that will be attached to an animation.
 * It should be treated as a singleton because observers are much more performant
 * when used for observing multiple elements by a single instance.
 */
class ObjectObservers {
    constructor() {
        this._elementsMap = new Map();
        /**
         * Resize observers trigger both when the element changes its size and also when the
         * element is added or removed from the document.
         */
        this._onObservedEntry = (entry) => {
            const observed = this._elementsMap.get(entry.target);
            // An entry queued before remove() can still arrive after it.
            if (observed) {
                observed.onResize(entry.target.clientWidth == 0 || entry.target.clientHeight == 0);
            }
            else {
                this._resizeObserver.unobserve(entry.target);
            }
        };
        this._onObserved = (entries) => {
            entries.forEach(this._onObservedEntry);
        };
        this._resizeObserver = new MyResizeObserver(this._onObserved);
    }
    // Adds an observable element
    add(element, onResize) {
        let observed = {
            onResize,
            element,
        };
        this._elementsMap.set(element, observed);
        this._resizeObserver.observe(element);
        return observed;
    }
    // Removes an observable element
    remove(observed) {
        this._resizeObserver.unobserve(observed.element);
        this._elementsMap.delete(observed.element);
    }
}
const observers = new ObjectObservers();
// #endregion
// #region Rive
let nextRiveInstanceId = 0;
// Instances whose requestAnimationFrame stopped because they settled.
const settledInstances = new Set();
// Live instances created with enableSettling.
let settlingEnabledInstanceCount = 0;
// Bumped by every asset change. The change has no owning instance to wake, so
// draw() compares this to its frame-start value and doesn't settle if it moved.
let assetGeneration = 0;
/**
 * Resolves which animation/state machine names playback should start with.
 * The `stateMachine` parameter takes priority; the deprecated plural
 * `animations`/`stateMachines` parameters apply only when it
 * is not provided.
 */
const resolveStartingPlayback = ({ stateMachine, animations, stateMachines, }) => {
    if (animations !== undefined) {
        warnOnce(DeprecationKeys.animationsParam, "The `animations` parameter is deprecated and will be removed in a future major version: please use the `stateMachine` parameter to play a state machine instead.");
    }
    if (stateMachines !== undefined) {
        warnOnce(DeprecationKeys.stateMachinesParam, "The `stateMachines` parameter is deprecated: please use `stateMachine` with a single state machine name instead.");
    }
    if (stateMachine) {
        return {
            startingAnimationNames: [],
            startingStateMachineNames: [stateMachine],
        };
    }
    return {
        startingAnimationNames: mapToStringArray(animations),
        startingStateMachineNames: mapToStringArray(stateMachines),
    };
};
class RiveFile {
    constructor(params) {
        // Allow the runtime to automatically load assets hosted in Rive's runtime.
        this.enableRiveAssetCDN = true;
        // Decode parts of the file on first use instead of at import.
        this.deferDecoding = false;
        // When true, emits performance.mark/measure entries during RiveFile load.
        this.enablePerfMarks = false;
        this.referenceCount = 0;
        this.destroyed = false;
        this.selfUnref = false;
        this.bindableArtboards = [];
        // Deferred rendering was requested; the session may still be null if this
        // build has no deferred support.
        this.deferred = false;
        // The session this file imported through, null when immediate. Owned here:
        // it has to outlive the file, so it is deleted after the file is released.
        this.session = null;
        this.xr = false;
        // Attaching is once per session: a detached session can never replay again,
        // so a claimed file re-imports for the next instance implicitly. Mirrors the native
        // latch (WebGL2DeferredSession::everBound, C2DDeferredSession::claim).
        this._sessionClaimed = false;
        // Releasing this file has to be deterministic once a session owns its
        // resources, so the finalizer is disarmed rather than left to GC.
        this.fileFinalizer = null;
        this.boundElsewhereWarned = false;
        this.src = params.src;
        this.buffer = params.buffer;
        this.xr = !!params.xr;
        if (this.xr)
            _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.setXRCompatible(true);
        this.deferred = !!params.enableGPUCanvas || this.xr;
        if (params.assetLoader)
            this.assetLoader = params.assetLoader;
        this.enableRiveAssetCDN =
            typeof params.enableRiveAssetCDN == "boolean"
                ? params.enableRiveAssetCDN
                : true;
        this.deferDecoding = !!params.deferDecoding;
        this.cloud = params.cloud && (0,_runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.cloudOptions)(params.cloud);
        this.enablePerfMarks = !!params.enablePerfMarks;
        if (this.enablePerfMarks)
            _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.enablePerfMarks = true;
        // New event management system
        this.eventManager = new EventManager();
        if (params.onLoad)
            this.on(EventType.Load, params.onLoad);
        if (params.onLoadError)
            this.on(EventType.LoadError, params.onLoadError);
    }
    releaseFile() {
        // Release here rather than leaving it to the finalization registry. The
        // native file frees GL-backed resources when its last reference goes, and
        // callers reach this with the renderer's context current; a finalizer runs
        // with none, so those deletes would silently do nothing.
        this.fileFinalizer?.release();
        this.file?.unref();
        this.fileFinalizer = null;
        this.file = null;
    }
    releaseSession() {
        // Known limitation: cleanup() on a file an instance is still drawing
        // deletes the session under it. A RiveFile's creator holds no reference of
        // its own, so their cleanup() can take the count to zero.
        this.session?.delete();
        this.session = null;
    }
    releaseBindableArtboards() {
        this.bindableArtboards.forEach((bindableArtboard) => bindableArtboard.destroy());
    }
    async initData() {
        if (this.src && !this.buffer) {
            try {
                this.buffer = await loadRiveFile(this.src);
            }
            catch (error) {
                if (error instanceof Error) {
                    throw error;
                }
                throw new RiveError(RiveFile.fileLoadErrorMessage);
            }
        }
        if (this.destroyed) {
            return;
        }
        if (this.deferred && this.session === null) {
            this.session = RiveFile.makeDeferredSession(this.runtime);
            // Before the import, so the file's scripts find a headset.
            if (this.xr) {
                this.session?.enableXR?.();
            }
        }
        let loader;
        if (this.assetLoader) {
            // The session reaches out of band assets through here: a resource made
            // by any other factory is dropped when this file draws.
            const loaderWrapper = new _utils__WEBPACK_IMPORTED_MODULE_5__.CustomFileAssetLoaderWrapper(this.runtime, this.assetLoader, this.session);
            loader = loaderWrapper.assetLoader;
        }
        // Load the Rive file
        if (this.enablePerfMarks)
            performance.mark('rive:file-load:start');
        try {
            this.file = await this.runtime.load(new Uint8Array(this.buffer), loader, this.enableRiveAssetCDN, this.session, this.deferDecoding, _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.addFileCloud(this.runtime, this.cloud ?? null));
        }
        catch (error) {
            // The finalizer that would reclaim the session is only registered once
            // the import succeeds, so a failed load has to release it here.
            this.releaseSession();
            throw error;
        }
        if (this.enablePerfMarks) {
            performance.mark('rive:file-load:end');
            performance.measure('rive:file-load', 'rive:file-load:start', 'rive:file-load:end');
        }
        if (this.destroyed) {
            this.releaseFile();
            this.releaseSession();
            return;
        }
        if (this.file === null) {
            // A malformed file resolves to null rather than rejecting. Release the
            // session now: a finalizer for a file that does not exist would keep it
            // alive until GC, or for as long as the caller holds the failed RiveFile.
            this.releaseSession();
            this.fireLoadError(RiveFile.fileLoadErrorMessage);
            return;
        }
        // The finalizer carries the session too: a RiveFile that becomes
        // unreachable without cleanup() would otherwise unref its file on GC and
        // strand the session, which nothing else reclaims.
        const fileFinalizer = new _utils__WEBPACK_IMPORTED_MODULE_5__.FileFinalizer(this.file, this.session);
        this.fileFinalizer = fileFinalizer;
        _utils__WEBPACK_IMPORTED_MODULE_5__.finalizationRegistry.register(this, fileFinalizer);
        this.eventManager.fire({
            type: EventType.Load,
            data: this,
        });
    }
    async loadRiveFileBytes() {
        if (this.enablePerfMarks)
            performance.mark('rive:fetch-riv:start');
        const bufferPromise = this.src
            ? loadRiveFile(this.src)
            : Promise.resolve(this.buffer);
        if (this.enablePerfMarks && this.src) {
            bufferPromise.then(() => {
                performance.mark('rive:fetch-riv:end');
                performance.measure('rive:fetch-riv', 'rive:fetch-riv:start', 'rive:fetch-riv:end');
            });
        }
        return bufferPromise;
    }
    async loadRuntime() {
        if (this.enablePerfMarks)
            performance.mark('rive:await-wasm:start');
        const runtimePromise = _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.awaitInstance();
        if (this.enablePerfMarks) {
            runtimePromise.then(() => {
                performance.mark('rive:await-wasm:end');
                performance.measure('rive:await-wasm', 'rive:await-wasm:start', 'rive:await-wasm:end');
            });
        }
        return runtimePromise;
    }
    async init() {
        // If no source file url specified, it's a bust
        if (!this.src && !this.buffer) {
            this.fireLoadError(RiveFile.missingErrorMessage);
            return;
        }
        try {
            // Kick off the .riv file fetch and WASM module init simultaneously —
            // they have no dependency on each other so both can be in-flight at once.
            const [bufferResolved, runtimeResolved] = await Promise.all([this.loadRiveFileBytes(), this.loadRuntime()]);
            if (this.destroyed) {
                return;
            }
            // .riv file buffer and WASM runtime instance
            this.buffer = bufferResolved;
            this.runtime = runtimeResolved;
            if (this.enablePerfMarks)
                performance.mark('rive:init-data:start');
            await this.initData();
            if (this.enablePerfMarks) {
                performance.mark('rive:init-data:end');
                performance.measure('rive:init-data', 'rive:init-data:start', 'rive:init-data:end');
            }
        }
        catch (error) {
            this.fireLoadError(error instanceof Error ? error.message : RiveFile.fileLoadErrorMessage);
        }
    }
    fireLoadError(message) {
        this.eventManager.fire({
            type: EventType.LoadError,
            data: message,
        });
        throw new RiveError(message);
    }
    /**
     * Subscribe to Rive-generated events
     * @param type the type of event to subscribe to
     * @param callback callback to fire when the event occurs
     */
    on(type, callback) {
        this.eventManager.add({
            type: type,
            callback: callback,
        });
    }
    /**
     * Unsubscribes from a Rive-generated event
     * @param type the type of event to unsubscribe from
     * @param callback the callback to unsubscribe
     */
    off(type, callback) {
        this.eventManager.remove({
            type: type,
            callback: callback,
        });
    }
    cleanup() {
        this.referenceCount -= 1;
        if (this.referenceCount <= 0) {
            this.removeAllRiveEventListeners();
            this.releaseFile();
            this.releaseBindableArtboards();
            // Everything imported through the session is gone; the session can go.
            this.releaseSession();
            this.destroyed = true;
        }
    }
    // Deferred is only compiled into some runtime builds, so feature detect it
    // and degrade to an immediate import rather than failing the load.
    static makeDeferredSession(runtime) {
        const session = runtime.makeDeferredSession?.() ?? null;
        if (session === null && !RiveFile.deferredUnsupportedWarned) {
            RiveFile.deferredUnsupportedWarned = true;
            console.warn("Rive: `enableGPUCanvas: true` was ignored because this runtime build has no GPU Canvas support; importing in immediate mode. Use a @rive-app/webgl2 or @rive-app/canvas build with deferred rendering compiled in.");
        }
        return session;
    }
    /**
     * @internal The deferred session this file imported through, or null if it
     * was imported in immediate mode.
     */
    get deferredSession() {
        return this.session;
    }
    /**
     * @internal Whether deferred was asked for, even when this build could not
     * honor it and imported immediate.
     */
    get deferredRequested() {
        return this.deferred;
    }
    /** @internal The session of a file imported with `xr`, for its XR driver. */
    get xrSession() {
        return this.xr ? this.session : null;
    }
    /**
     * @internal Whether this file's session has ever been attached to a renderer.
     * Attaching is once per session, so a claimed file re-imports for the next
     * instance even after the renderer it was bound to is gone.
     */
    get sessionClaimed() {
        return this._sessionClaimed;
    }
    /**
     * @internal Marks this file's session as spent. There is no matching release:
     * a session that has been attached can never replay for another renderer.
     */
    claimSession() {
        this._sessionClaimed = true;
    }
    /**
     * @internal One warning per file however many instances collide on it.
     */
    warnBoundElsewhereOnce() {
        if (this.boundElsewhereWarned) {
            return;
        }
        this.boundElsewhereWarned = true;
        console.warn("Rive: this deferred RiveFile is already bound to another Rive instance's canvas, and a deferred session cannot span canvases. Re-importing the file for this instance (an extra parse of the retained buffer, no extra network request).");
    }
    /**
     * @internal Re-imports this file from its retained buffer into a mode of its
     * own. The copy is owned by whoever asked for it and never joins this file's
     * reference count.
     */
    async reimport(deferred) {
        const copy = new RiveFile({
            buffer: this.buffer,
            assetLoader: this.assetLoader,
            enableRiveAssetCDN: this.enableRiveAssetCDN,
            deferDecoding: this.deferDecoding,
            cloud: this.cloud,
            enablePerfMarks: this.enablePerfMarks,
            enableGPUCanvas: deferred,
            xr: deferred && this.xr,
        });
        await copy.init();
        return copy;
    }
    /**
     * Unsubscribes all Rive listeners from an event type, or everything if no type is
     * given
     * @param type the type of event to unsubscribe from, or all types if
     * undefined
     */
    removeAllRiveEventListeners(type) {
        this.eventManager.removeAll(type);
    }
    getInstance() {
        if (this.file !== null) {
            this.referenceCount += 1;
            return this.file;
        }
    }
    destroyIfUnused() {
        if (this.referenceCount <= 0) {
            this.cleanup();
        }
    }
    createBindableArtboard(nativeBindableArtboard) {
        if (nativeBindableArtboard != null) {
            const bindableArtboard = new BindableArtboard(nativeBindableArtboard);
            (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(bindableArtboard, bindableArtboard.nativeArtboard);
            this.bindableArtboards.push(bindableArtboard);
            return bindableArtboard;
        }
        return null;
    }
    /**
     * @deprecated This function is deprecated. For better stability and memory management
     * use `getBindableArtboard()` instead.
     * @param {string} name - The name of the artboard.
     * @returns {Artboard} The artboard to bind to.
     */
    getArtboard(name) {
        const nativeArtboard = this.file.artboardByName(name);
        if (nativeArtboard != null) {
            return new Artboard(nativeArtboard, this);
        }
    }
    getBindableArtboard(name) {
        const nativeArtboard = this.file.bindableArtboardByName(name);
        return this.createBindableArtboard(nativeArtboard);
    }
    getDefaultBindableArtboard() {
        const nativeArtboard = this.file.bindableArtboardDefault();
        return this.createBindableArtboard(nativeArtboard);
    }
    internalBindableArtboardFromArtboard(artboard) {
        const nativeBindableArtboard = this.file.internalBindableArtboardFromArtboard(artboard);
        return this.createBindableArtboard(nativeBindableArtboard);
    }
    viewModelByName(name) {
        const viewModel = this.file.viewModelByName(name);
        if (viewModel !== null) {
            return new ViewModel(viewModel);
        }
        return null;
    }
    /**
     * @returns the names of the file's global view models, in file order.
     */
    globalViewModelNames() {
        return this.file.globalViewModelNames();
    }
}
// Error message for missing source or buffer
RiveFile.missingErrorMessage = "Rive source file or data buffer required";
// Error message for file load error
RiveFile.fileLoadErrorMessage = "The file failed to load";
// Deferred support is per build, so the warning is per page, not per file.
RiveFile.deferredUnsupportedWarned = false;
class Rive {
    /**
     * Deprecation warnings to silence, by {@link DeprecationId}. Each warning
     * prints the id needed to silence it, so you can copy it out of the console.
     *
     * ```ts
     * Rive.suppressDeprecationWarnings = ["rive-events", "text-runs"];
     * ```
     *
     * Assigning replaces the whole list.
     * There is no option to silence everything
     */
    static get suppressDeprecationWarnings() {
        return Object.freeze(Array.from(suppressedDeprecations));
    }
    static set suppressDeprecationWarnings(ids) {
        setSuppressedDeprecations(ids);
    }
    // Canvas pixels per CSS pixel: the device pixel ratio, times the renderer's
    // shrink while the canvas keeps the size it was shrunk to.
    get canvasPixelRatio() {
        const limited = this._sizeLimitedCanvas;
        const scale = limited &&
            limited.width === this.canvas?.width &&
            limited.height === this.canvas?.height
            ? limited.scale
            : 1;
        return this._devicePixelRatioUsed * scale;
    }
    constructor(params) {
        // Tracks if a Rive file is loaded
        this.loaded = false;
        // Tracks if a Rive file is destroyed
        this.destroyed = false;
        // Reference of an object that handles any observers for the animation
        this._observed = null;
        /**
         * Tracks if a Rive file is loaded; we need this in addition to loaded as some
         * commands (e.g. contents) can be called as soon as the file is loaded.
         * However, playback commands need to be queued and run in order once initial
         * animations and autoplay has been sorted out. This applies to play, pause,
         * and start.
         */
        this.readyForPlaying = false;
        // Deferred rendering was requested for this instance. The file it renders
        // has the final say, since a file's mode is fixed at import.
        this.deferredRenderer = false;
        this.xr = false;
        this._xrDriver = null;
        this._xrPointer = null;
        // Set for the one draw that starts or follows the end of an XR session.
        this._xrSessionChanged = false;
        // Whether a deferred instance may hand its canvas to the replay worker.
        this.useReplayWorker = true;
        // Decides the context attributes on every init(); cleared if the renderer can't inkbleed.
        this._inkbleedCapable = false;
        this._inkbleed = false;
        // Whether this instance imported the file in `riveFile` (true) or the caller
        // supplied it (false). Only a file we imported may be released without a
        // matching getInstance(): a caller's file is theirs however this init ends.
        this.ownsRiveFile = false;
        // Runtime artboard
        this.artboard = null;
        // place to clear up pointer/touch event listeners
        this.eventCleanup = null;
        // Manages keyboard and DOM-focus interactions for the canvas.
        this._keyboardInteractions = null;
        // Polls game controllers and forwards input to the first playing state machine.
        this._gamepadInteractions = null;
        this.shouldDisableRiveListeners = false;
        this.shouldDisableGamepad = false;
        this._gamepadOptions = {
            requireFocus: false,
        };
        this.automaticallyHandleEvents = false;
        this.dispatchPointerExit = true;
        // Allow all pointers to be passed to the runtime
        this.enableMultiTouch = false;
        // Allow the runtime to automatically load assets hosted in Rive's runtime.
        this.enableRiveAssetCDN = true;
        // Forwarded to the file this instance imports itself.
        this.deferDecoding = false;
        this.semanticsMode = _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticMode.Disabled;
        this.semanticsOptions = {
            riveCanvasLabel: "Rive animation",
        };
        /** True when this instance may drain semantics and render the overlay. */
        this._semanticsActive = false;
        // Keep a local value of the set volume to update it asynchronously
        this._volume = 1;
        // Keep a local value of the set width to update it asynchronously
        this._artboardWidth = undefined;
        // Keep a local value of the set height to update it asynchronously
        this._artboardHeight = undefined;
        // Keep a local value of the device pixel ratio used in rendering and canvas/artboard resizing
        this._devicePixelRatioUsed = 1;
        // The canvas size the renderer shrank the canvas to, and by how much.
        this._sizeLimitedCanvas = null;
        // Whether the canvas element's size is 0
        this._hasZeroSize = false;
        // Whether a draw operation needs to be forced
        this._needsRedraw = false;
        // Canvas width and height. Values are lazily updated so they might
        // not be in sync with current canvas size.
        this._currentCanvasWidth = 0;
        this._currentCanvasHeight = 0;
        // Audio event listener
        this._audioEventListener = null;
        // draw method bound to the class
        this._boundDraw = null;
        // Page visibility handler — prevents state machine advancing / rAF from being invoked with large time delta
        // when the browser tab is switched back to after being hidden.
        this._pageVisibilityHandler = null;
        // True only when the page visibility handler itself cancelled an active frame.
        // Set by stopRendering(), cleared by startRendering(). Prevents the
        // visibilitychange handler from restarting a rendering loop the caller intentionally stopped.
        this._explicitlyStoppedRendering = false;
        this._enableSettling = false;
        // Bumped by every wake. draw() compares it to its frame-start value and
        // doesn't settle if a wake happened mid-frame (e.g. from a callback), since
        // that change wasn't advanced.
        this._wakeGeneration = 0;
        // Registered on bound view model instances so their writes restart this instance's loop.
        this._wakeFromViewModel = () => this.wake();
        this._viewModelInstance = null;
        // User-provided global view model instances, keyed by their global view
        // model's name. Globals not present here are still driven by the default
        // instances the runtime seeds; the getter only surfaces instances the user
        // has explicitly set.
        this._globalViewModelInstances = new Map();
        this._dataEnums = null;
        this._tabIndex = null;
        this._prevHasFocus = false;
        this._prevWantsTextInputSession = false;
        // Pointer-down defers the proxy focus: mousedown's default would refocus the canvas and
        // touchstart isn't user activation; pointer-up focuses it.
        this._inPointerDownDrain = false;
        this._focusOptions = {
            allowFocusInterrupt: false,
        };
        // Tracks the semantic tree for the given graphic
        this._semanticTree = null;
        this._accessibilityOverlay = null;
        /**
         * True when an input to the accessibility overlay's artboard→canvas transform
         * (layout fit/alignment/bounds, devicePixelRatio, or layout scale) has changed
         * and the matrix must be recomputed on the next overlay update. Avoids calling
         * computeAlignment every frame when only the semantic tree changed.
         */
        this._overlayTransformDirty = true;
        // Module-level counter for unique instance IDs for semantic overlay containers
        this._instanceId = `${nextRiveInstanceId++}`;
        this.drawOptimization = DrawOptimizationOptions.DrawOnChanged;
        // When true, emits performance.mark/measure entries for load and render.
        this.enablePerfMarks = false;
        // Durations to generate a frame for the last second. Used for performance profiling.
        this.durations = [];
        this.frameTimes = [];
        this.frameCount = 0;
        this.isTouchScrollEnabled = false;
        this.onCanvasResize = (hasZeroSize) => {
            const toggledDisplay = this._hasZeroSize !== hasZeroSize;
            this._hasZeroSize = hasZeroSize;
            if (!hasZeroSize) {
                if (toggledDisplay) {
                    this.resizeDrawingSurfaceToCanvas();
                }
            }
            else if (!this._layout.maxX || !this._layout.maxY) {
                this.resizeToCanvas();
            }
        };
        this.isEditingHostFocused = () => this._keyboardInteractions?.isEditingHostFocused() ?? false;
        this.isFocusWithinCanvas = () => {
            if (typeof document === "undefined") {
                return false;
            }
            // Inside a shadow root, document.activeElement is the shadow host.
            const root = this.canvas instanceof HTMLCanvasElement ? this.canvas.getRootNode() : null;
            const active = (typeof ShadowRoot !== "undefined" && root instanceof ShadowRoot
                ? root.activeElement
                : null) ?? document.activeElement;
            if (!active) {
                return false;
            }
            // Canvas, overlay and the text input proxy.
            if (this._keyboardInteractions) {
                return this._keyboardInteractions.isInFocusDomain(active);
            }
            if (active === this.canvas) {
                return true;
            }
            const overlay = this._accessibilityOverlay?.getSemanticOverlayContainer() ?? null;
            return !!overlay && overlay.contains(active);
        };
        // rAF time of the last frame; 0 makes the next frame start the clock.
        this.lastRenderTime = 0;
        // Tracks the current animation frame request
        this.frameRequestId = null;
        /**
         * Used be draw to track when a second of active rendering time has passed.
         * Used for debugging purposes
         */
        this.renderSecondTimer = 0;
        this._boundDraw = this.draw.bind(this);
        if (typeof document !== 'undefined') {
            this._pageVisibilityHandler = this._onPageVisibilityChange.bind(this);
            document.addEventListener('visibilitychange', this._pageVisibilityHandler);
        }
        this.canvas = params.canvas;
        if (params.canvas.constructor === HTMLCanvasElement) {
            this._observed = observers.add(this.canvas, this.onCanvasResize);
        }
        this._currentCanvasWidth = this.canvas.width;
        this._currentCanvasHeight = this.canvas.height;
        this.src = params.src;
        this.buffer = params.buffer;
        this.riveFile = params.riveFile;
        this.layout = params.layout ?? new Layout();
        this.shouldDisableRiveListeners = !!params.shouldDisableRiveListeners;
        this.shouldDisableGamepad = !!params.shouldDisableGamepad;
        this._gamepadOptions = params.gamepadOptions ?? this._gamepadOptions;
        this.isTouchScrollEnabled = !!params.isTouchScrollEnabled;
        if (params.automaticallyHandleEvents) {
            warnOnce(DeprecationKeys.riveEvents, "The `automaticallyHandleEvents` parameter is deprecated. " +
                riveEventsDeprecationWarning);
        }
        this.automaticallyHandleEvents = !!params.automaticallyHandleEvents;
        this.dispatchPointerExit =
            params.dispatchPointerExit === false
                ? params.dispatchPointerExit
                : this.dispatchPointerExit;
        this.enableMultiTouch = !!params.enableMultiTouch;
        this.drawOptimization = params.drawingOptions ?? this.drawOptimization;
        this._enableSettling = !!params.enableSettling;
        if (this._enableSettling) {
            settlingEnabledInstanceCount++;
        }
        this.enableRiveAssetCDN =
            params.enableRiveAssetCDN === undefined
                ? true
                : params.enableRiveAssetCDN;
        this.deferDecoding = !!params.deferDecoding;
        this.cloud = params.cloud && (0,_runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.cloudOptions)(params.cloud);
        this.enablePerfMarks = !!params.enablePerfMarks;
        if (this.enablePerfMarks)
            _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.enablePerfMarks = true;
        this._focusOptions = params.focusOptions ?? this._focusOptions;
        this._tabIndex = params.tabIndex ?? null;
        this.xr = !!params.xr;
        if (this.xr)
            _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.setXRCompatible(true);
        this.deferredRenderer = !!params.enableGPUCanvas || this.xr;
        this.useReplayWorker = (params.useReplayWorker ?? true) && !this.xr;
        this._inkbleedCapable = !!params.enableInkbleed;
        this._inkbleed = this._inkbleedCapable;
        // New event management system
        this.eventManager = new EventManager();
        if (params.onLoad)
            this.on(EventType.Load, params.onLoad);
        if (params.onLoadError)
            this.on(EventType.LoadError, params.onLoadError);
        if (params.onPlay)
            this.on(EventType.Play, params.onPlay);
        if (params.onPause)
            this.on(EventType.Pause, params.onPause);
        if (params.onStop)
            this.on(EventType.Stop, params.onStop);
        if (params.onLoop)
            this.on(EventType.Loop, params.onLoop);
        if (params.onStateChange)
            this.on(EventType.StateChange, params.onStateChange);
        if (params.onAdvance)
            this.on(EventType.Advance, params.onAdvance);
        /**
         * @deprecated Use camelCase'd versions instead.
         */
        if (params.onload && !params.onLoad)
            this.on(EventType.Load, params.onload);
        if (params.onloaderror && !params.onLoadError)
            this.on(EventType.LoadError, params.onloaderror);
        if (params.onplay && !params.onPlay)
            this.on(EventType.Play, params.onplay);
        if (params.onpause && !params.onPause)
            this.on(EventType.Pause, params.onpause);
        if (params.onstop && !params.onStop)
            this.on(EventType.Stop, params.onstop);
        if (params.onloop && !params.onLoop)
            this.on(EventType.Loop, params.onloop);
        if (params.onstatechange && !params.onStateChange)
            this.on(EventType.StateChange, params.onstatechange);
        /**
         * Asset loading
         */
        if (params.assetLoader)
            this.assetLoader = params.assetLoader;
        // Hook up the task queue
        this.taskQueue = new TaskQueueManager(this.eventManager);
        this.init({
            src: this.src,
            buffer: this.buffer,
            riveFile: this.riveFile,
            autoplay: params.autoplay,
            autoBind: params.autoBind,
            stateMachine: params.stateMachine,
            animations: params.animations,
            stateMachines: params.stateMachines,
            artboard: params.artboard,
            useOffscreenRenderer: params.useOffscreenRenderer,
            tabIndex: params.tabIndex,
            semanticsMode: params.semanticsMode,
            semanticsOptions: params.semanticsOptions,
            enableGPUCanvas: this.deferredRenderer,
        });
    }
    get viewModelCount() {
        return this.file.viewModelCount();
    }
    // Alternative constructor to build a Rive instance from an interface/object
    static new(params) {
        warnOnce(DeprecationKeys.legacyConstructors, "This function is deprecated: please use `new Rive({})` instead");
        return new Rive(params);
    }
    /**
     * @experimental Turns on semantics and the accessibility overlay for this
     * instance. Idempotent; safe to call before or after load. Use this to drive
     * a consumer-controlled accessibility toggle when constructed with the
     * default {@link SemanticMode.Disabled}.
     */
    enableSemantics() {
        this.wake();
        this.semanticsMode = _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticMode.Enabled;
        this.activateSemantics();
    }
    activateSemantics() {
        if (this._semanticsActive || this.semanticsMode === _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticMode.Disabled) {
            return;
        }
        this._semanticsActive = true;
        this.syncSemanticsOnStateMachines();
    }
    syncSemanticsOnStateMachines() {
        if (!this._semanticsActive || !this.animator) {
            return;
        }
        for (const stateMachine of this.animator.stateMachines) {
            stateMachine.enableSemantics();
        }
    }
    /**
     * Tears down the semantic tree and accessibility overlay. The overlay captures the
     * active state machine in its action closures, so it must not outlive the
     * instances it points at (reset/load delete them)
     */
    cleanupSemantics() {
        this._semanticTree = null;
        if (this._accessibilityOverlay) {
            this._accessibilityOverlay.destroy();
            this._accessibilityOverlay = null;
        }
    }
    // Event handler for when audio context becomes available
    onSystemAudioChanged() {
        this.volume = this._volume;
    }
    // Initializes the Rive object either from constructor or load()
    init({ src, buffer, riveFile, stateMachine, animations, stateMachines, artboard, autoplay = false, useOffscreenRenderer = false, autoBind = false, tabIndex, semanticsMode, semanticsOptions, enableGPUCanvas, }) {
        if (this.destroyed) {
            return;
        }
        // Validated before any state changes, so a call with no source leaves a
        // running instance untouched.
        if (!src && !buffer && !riveFile) {
            throw new RiveError(Rive.missingErrorMessage);
        }
        // Reload releases the outgoing file in the same order cleanup() uses:
        // artboard, then the renderer's session, then the file. The artboard goes
        // first because it holds an rcp<File> and its resources came from the
        // session about to be released. stop() has already deleted the animation
        // and state machine instances; reload deliberately skips cleanupInstances(),
        // which would also drop the event listeners load() keeps in place.
        if (this.artboard) {
            // Free GPU-backed resources with their own context current. No-op on
            // the canvas2d build.
            this.renderer?.bindContext?.();
            this.animator?.stop();
            this.artboard.delete();
            this.artboard = null;
        }
        // Detach before the session is deleted: the handle dies with it.
        if (this.renderer) {
            this.renderer.detachSession?.();
        }
        this.releaseCurrentRiveFile(/* isTeardown */ false);
        this.src = src;
        this.buffer = buffer;
        this.riveFile = riveFile;
        // initData flips this if it ends up importing the file itself.
        this.ownsRiveFile = false;
        // Sticky across reloads so a constructor-set flag survives; an explicit
        // `false` still turns it off.
        this.deferredRenderer = enableGPUCanvas ?? this.deferredRenderer;
        this._tabIndex = tabIndex ?? null;
        this.semanticsMode = semanticsMode ?? _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticMode.Disabled;
        this.semanticsOptions = semanticsOptions ?? this.semanticsOptions;
        // Names of the animations and state machines that should be initialized
        const { startingAnimationNames, startingStateMachineNames } = resolveStartingPlayback({
            stateMachine,
            animations,
            stateMachines,
        });
        // Ensure loaded is marked as false if loading new file
        this.loaded = false;
        this.readyForPlaying = false;
        this.lastRenderTime = 0;
        // Ensure the runtime is loaded. On WebGPU, also wait for a device, which
        // is replaced asynchronously after the last one was lost; a failure
        // surfaces when the renderer is made.
        _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.awaitInstance()
            .then((runtime) => runtime.initWebGPU
            ? runtime.initWebGPU().then(() => runtime, () => runtime)
            : runtime)
            .then((runtime) => {
            if (this.destroyed) {
                return;
            }
            this.runtime = runtime;
            runtime.onAssetChange = Rive.wakeSettledInstances;
            this.removeRiveListeners();
            // load() reinitializes without cleanupInstances(); drop any stale overlay
            // bound to the previous file's state machines (no-op on first construct).
            this.cleanupSemantics();
            this.deleteRiveRenderer();
            // Read before making the renderer: a WebGPU canvas with no size comes
            // back from it 1x1.
            const unsized = !(this.canvas.width || this.canvas.height);
            // Get the canvas where you want to render the animation and create a renderer
            if (this.enablePerfMarks)
                performance.mark('rive:make-renderer:start');
            try {
                // Always immediate at creation; a deferred file attaches its session
                // to this renderer once the file has loaded.
                this.renderer = this.runtime.makeRenderer(this.canvas, useOffscreenRenderer, {
                    inkbleed: this._inkbleedCapable,
                    xr: this.xr,
                    // An immediate file would only re-import for the worker.
                    replayWorker: this.deferredRenderer &&
                        (this.riveFile?.deferredRequested ?? true) &&
                        this.useReplayWorker,
                    onCanvasSizeLimited: (width, height) => this.followRendererResize(width, height),
                    // Draws notice a restored context, so one has to be scheduled.
                    onContextRestored: () => {
                        this.removeFromSettledInstances();
                        if (!this._explicitlyStoppedRendering) {
                            this.scheduleRendering();
                        }
                    },
                });
                if (!this.renderer) {
                    throw new Error("Renderer is null, cannot render Rive on the canvas.");
                }
            }
            catch (e) {
                console.error(e);
                throw new RiveError(this.runtime.initWebGPU
                    ? "Unable to create the renderer, your environment may not support WebGPU. Try the @rive-app/webgl2 runtime as an alternative."
                    : "Unable to create the renderer, your environment may not support WebGL. Try the @rive-app/canvas runtime as an alternative.");
            }
            if (this._inkbleedCapable) {
                this.applyInkbleed();
            }
            if (this.enablePerfMarks) {
                performance.mark('rive:make-renderer:end');
                performance.measure('rive:make-renderer', 'rive:make-renderer:start', 'rive:make-renderer:end');
            }
            // Initial size adjustment based on devicePixelRatio if no width/height are
            // specified explicitly
            if (unsized) {
                this.resizeDrawingSurfaceToCanvas();
            }
            // Load Rive data from a source uri or a data buffer
            this.initData(artboard, startingAnimationNames, startingStateMachineNames, autoplay, autoBind)
                .then((hasInitialized) => {
                if (hasInitialized) {
                    return this.setupRiveListeners();
                }
            })
                .catch((e) => {
                // initData already catches RiveErrors for load issues like artboard/state machine initialization
                // failures, so just console error and catch here so we don't double-fire the LoadError event
                console.error(e);
            });
        })
            .catch((e) => {
            this.eventManager.fire({ type: EventType.LoadError, data: e.message });
        });
    }
    /**
     * Setup Rive Listeners on the canvas
     * @param riveListenerOptions - Enables TouchEvent events on the canvas. Set to true to allow
     * touch scrolling on the canvas element on touch-enabled devices
     * i.e. { isTouchScrollEnabled: true }
     */
    setupRiveListeners(riveListenerOptions) {
        if (this.eventCleanup) {
            this.eventCleanup();
        }
        this.cleanupKeyboardInteractions();
        if (!this.shouldDisableRiveListeners) {
            const playingStateMachines = this.animator.stateMachines.filter((sm) => sm.playing);
            const activeStateMachines = playingStateMachines
                .filter((sm) => this.runtime.hasListeners(sm.instance))
                .map((sm) => sm.instance);
            let touchScrollEnabledOption = this.isTouchScrollEnabled;
            let dispatchPointerExit = this.dispatchPointerExit;
            let enableMultiTouch = this.enableMultiTouch;
            if (riveListenerOptions &&
                "isTouchScrollEnabled" in riveListenerOptions) {
                touchScrollEnabledOption = riveListenerOptions.isTouchScrollEnabled;
            }
            this.eventCleanup = (0,_utils__WEBPACK_IMPORTED_MODULE_5__.registerTouchInteractions)({
                canvas: this.canvas,
                artboard: this.artboard,
                stateMachines: activeStateMachines,
                renderer: this.renderer,
                rive: this.runtime,
                fit: this._layout.runtimeFit(this.runtime),
                alignment: this._layout.runtimeAlignment(this.runtime),
                isTouchScrollEnabled: touchScrollEnabledOption,
                dispatchPointerExit: dispatchPointerExit,
                enableMultiTouch: enableMultiTouch,
                layoutScaleFactor: this._layout.layoutScaleFactor,
                advanceAndDrain: this.advanceAndDrainForPointer.bind(this),
                wake: this.wake.bind(this),
                summonKeyboard: this.summonKeyboardForGesture.bind(this),
                isTextProxyFocused: this.isEditingHostFocused,
            });
            this.ensureKeyboardInteractions();
            this.ensureGamepadInteractions();
        }
    }
    // Assumes a single state machine drives focus.
    get focusStateMachine() {
        return this.animator.stateMachines.find((sm) => sm.playing && sm.hasFocusNodes);
    }
    /**
     * Wire keyboard interactions when a playing state machine has focus nodes.
     * Called at listener setup and lazily each frame so late-bound bindable artboards work.
     */
    ensureKeyboardInteractions() {
        if (this._keyboardInteractions ||
            this.shouldDisableRiveListeners ||
            typeof window === "undefined" ||
            !(this.canvas instanceof HTMLCanvasElement)) {
            return;
        }
        const smWithFocusNodes = this.focusStateMachine;
        if (!smWithFocusNodes) {
            return;
        }
        const currentCanvasTabIndex = this.canvas.tabIndex;
        if (currentCanvasTabIndex === -1 || isNaN(currentCanvasTabIndex)) {
            this.canvas.tabIndex = (this._tabIndex !== null ? this._tabIndex : 0);
        }
        this._keyboardInteractions = new _utils__WEBPACK_IMPORTED_MODULE_5__.KeyboardInteractions({
            canvas: this.canvas,
            stateMachine: smWithFocusNodes.instance,
            hasFocusNodes: true,
            getOverlayElement: () => this._accessibilityOverlay?.getSemanticOverlayContainer() ?? null,
            onInput: () => this.wake(),
        });
    }
    /** Runs inside touchend/mouseup so focusing the proxy raises the mobile keyboard. */
    summonKeyboardForGesture() {
        if (!this._keyboardInteractions)
            return;
        const activeSm = this.focusStateMachine;
        if (!activeSm)
            return;
        if (this.wantsTextInputSession(activeSm.focusState().expectsTextInput)) {
            this._keyboardInteractions.summonForPointer();
        }
    }
    /** expectsTextInput (not key listeners alone), and with semantics on a textField. */
    wantsTextInputSession(expectsTextInput) {
        if (!expectsTextInput)
            return false;
        const node = this._semanticTree?.focusedNode();
        return node === undefined || node.role === _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticRole.textField;
    }
    advanceAndDrainForPointer(elapsedTime, options) {
        this.wake();
        if (!options?.pointerDown) {
            this.advanceAndReportChanges(elapsedTime);
            return;
        }
        this._inPointerDownDrain = true;
        try {
            this.advanceAndReportChanges(elapsedTime);
        }
        finally {
            this._inPointerDownDrain = false;
        }
    }
    cleanupKeyboardInteractions() {
        if (this._keyboardInteractions) {
            this._keyboardInteractions.cleanup();
            this._keyboardInteractions = null;
        }
        this._prevWantsTextInputSession = false;
        this._accessibilityOverlay?.releaseEditingHost(null, null);
    }
    // Survives play/pause/stop so the state machine only receives missed changes on resume.
    ensureGamepadInteractions() {
        if (this._gamepadInteractions ||
            this.shouldDisableGamepad ||
            this.shouldDisableRiveListeners) {
            return;
        }
        this._gamepadInteractions = new _utils__WEBPACK_IMPORTED_MODULE_5__.GamepadInteractions({
            requireFocus: !!this._gamepadOptions.requireFocus,
            isFocusWithin: this.isFocusWithinCanvas,
            onPadConnected: () => this.wake(),
        });
    }
    cleanupGamepadInteractions() {
        this._gamepadInteractions?.dispose();
        this._gamepadInteractions = null;
    }
    /**
     * Remove Rive Listeners setup on the canvas
     */
    removeRiveListeners() {
        if (this.eventCleanup) {
            this.eventCleanup();
            this.eventCleanup = null;
        }
        this.cleanupKeyboardInteractions();
    }
    /**
     * If the instance has audio and the system audio is not ready
     * we hook the instance to the audio manager
     */
    initializeAudio() {
        // Initialize audio if needed
        if (audioManager.status == SystemAudioStatus.UNAVAILABLE) {
            if (this.file.hasAudio ||
                (this.artboard?.hasAudio && this._audioEventListener === null)) {
                this._audioEventListener = {
                    type: EventType.AudioStatusChange,
                    callback: () => this.onSystemAudioChanged(),
                };
                audioManager.add(this._audioEventListener);
                audioManager.establishAudio();
            }
        }
    }
    initArtboardSize() {
        if (!this.artboard)
            return;
        // Use preset values if they are not undefined
        this._artboardWidth = this.artboard.width =
            this._artboardWidth || this.artboard.width;
        this._artboardHeight = this.artboard.height =
            this._artboardHeight || this.artboard.height;
    }
    // Initializes runtime with Rive data and preps for playing.
    // Returns true for successful initialization.
    async initData(artboardName, animationNames, stateMachineNames, autoplay, autoBind) {
        try {
            // A caller-supplied riveFile is theirs to release; one we import here is
            // ours, which matters if a deferred fallback replaces it below.
            this.ownsRiveFile = this.riveFile == null;
            if (this.ownsRiveFile) {
                const riveFile = new RiveFile({
                    src: this.src,
                    buffer: this.buffer,
                    enableRiveAssetCDN: this.enableRiveAssetCDN,
                    deferDecoding: this.deferDecoding,
                    cloud: this.cloud,
                    assetLoader: this.assetLoader,
                    enablePerfMarks: this.enablePerfMarks,
                    // The instance owns this file, so its flag is the file's flag.
                    enableGPUCanvas: this.deferredRenderer,
                    xr: this.xr,
                });
                this.riveFile = riveFile;
                await riveFile.init();
                if (this.destroyed) {
                    // In the very unlikely scenario where the rive file created by this Rive is shared by
                    // another rive file, we only want to destroy it if this file is the only owner.
                    riveFile.destroyIfUnused();
                    return false;
                }
            }
            // May replace this.riveFile with a re-import, so it runs before the
            // instance takes its reference. Skipped unless something deferred is in
            // play, so the default path stays synchronous through to the load event.
            if (this.riveFile.deferredSession !== null ||
                this.deferredRenderer ||
                this.renderer?.replaysOnWorker?.() === true) {
                // Asked for when the runtime loaded, so the wait overlapped the fetch
                // and import.
                if (this.renderer?.replaysOnWorker?.() === true) {
                    await _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.awaitReplayCaps();
                }
                if (!this.destroyed) {
                    await this.resolveDeferredRendering();
                }
                if (this.destroyed) {
                    // cleanup() ran during a re-import. Taking a reference now would
                    // resurrect a file this instance is never going to draw. Only ours
                    // to release — a caller-supplied file stays theirs.
                    if (this.ownsRiveFile) {
                        this.riveFile?.destroyIfUnused();
                    }
                    return false;
                }
            }
            this.file = this.riveFile.getInstance();
            // Initialize and draw frame
            this.initArtboard(artboardName, animationNames, stateMachineNames, autoplay, autoBind);
            // Initialize the artboard size
            this.initArtboardSize();
            // Check for audio
            this.initializeAudio();
            if (this.semanticsMode === _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticMode.Enabled) {
                this.activateSemantics();
            }
            else if (this._semanticsActive) {
                this.syncSemanticsOnStateMachines();
            }
            // Everything's set up, emit a load event
            try {
                this.loaded = true;
                this.eventManager.fire({
                    type: EventType.Load,
                    data: this.src ?? "buffer",
                });
            }
            catch (e) {
                // If any synchronous errors surface from the user-supplied onLoad callback,
                // this will console.error the error but will not invoke LoadError (onLoadError).
                // Notably, this will not interfere with Rive rendering
                console.error(e);
            }
            // Only initialize paused state machines after the load event has been fired
            // to allow users to initialize inputs and view models before the first advance
            this.animator.advanceIfPaused();
            // Flag ready for playback commands and clear the task queue; this order
            // is important or it may infinitely recurse
            this.readyForPlaying = true;
            this.taskQueue.process();
            this.drawFrame();
            return true;
        }
        catch (error) {
            // Invoke LoadError for errors with loading the configured Artboard + State Machine
            const msg = resolveErrorMessage(error);
            this.eventManager.fire({ type: EventType.LoadError, data: msg });
            return Promise.reject(msg);
        }
    }
    /**
     * Settles which rendering mode this Rive instance runs in. The file dictates: its rendering mode
     * is fixed at import, and an immediate renderer silently drops a deferred
     * file's resources. Every mismatch warns and degrades to something that
     * renders, so users shouldn't have a blank canvas. A fallback self-reimport replaces `this.riveFile`;
     * only a file this instance imported is released when that happens.
     */
    async resolveDeferredRendering() {
        const file = this.riveFile;
        const ownsFile = this.ownsRiveFile;
        const renderer = this.renderer;
        const session = file.deferredSession;
        // A canvas on the replay worker can only draw what a session records.
        const deferredOnly = renderer?.replaysOnWorker?.() === true;
        if (session === null) {
            if (deferredOnly) {
                console.warn("Rive: this canvas draws on the replay worker, which only replays GPU Canvas files. Re-importing the file with `enableGPUCanvas: true` for this instance.");
                const { attached } = await this.attachDeferredCopy(file, renderer);
                if (attached && ownsFile) {
                    file.destroyIfUnused();
                }
                return;
            }
            // No second warning when the file asked for deferred and the build
            // could not honor it; the unsupported-build warning already fired, and
            // telling the user to set a flag they set would mislead.
            if (this.deferredRenderer && !file.deferredRequested) {
                console.warn("Rive: `enableGPUCanvas: true` was ignored because this RiveFile was imported without it. The mode is fixed at import: construct the RiveFile with `enableGPUCanvas: true` to opt in.");
            }
            return;
        }
        if (!this.deferredRenderer) {
            console.warn("Rive: this RiveFile was imported with `enableGPUCanvas: true`, so this instance renders deferred even though `enableGPUCanvas` is false on the instance. An immediate renderer would drop the file's deferred resources and draw nothing.");
        }
        const attachSession = renderer?.attachSession;
        if (typeof attachSession !== "function") {
            // Offscreen renderers share one context across canvases, which a session
            // cannot record for. An immediate copy of the file still renders.
            console.warn("Rive: this renderer cannot replay a deferred session (`useOffscreenRenderer` is not supported with deferred rendering). Re-importing the file in immediate mode for this instance.");
            const immediate = await file.reimport(false);
            if (this.destroyed) {
                // cleanup() ran while we were importing; nothing will use this copy.
                immediate.destroyIfUnused();
                return;
            }
            this.riveFile = immediate;
            this.ownsRiveFile = true;
            if (ownsFile) {
                // Nothing else can reach the deferred import we just walked away from.
                file.destroyIfUnused();
            }
            return;
        }
        // Never re-offered once claimed, even if that renderer is gone: the
        // resources the session's stream refers to died with it.
        if (!file.sessionClaimed && attachSession.call(renderer, session)) {
            file.claimSession();
            return;
        }
        // Bound to another instance. Re-import from the retained buffer into a
        // session of our own.
        file.warnBoundElsewhereOnce();
        const { copy, attached } = await this.attachDeferredCopy(file, renderer);
        if (attached || this.destroyed) {
            return;
        }
        if (deferredOnly) {
            console.warn("Rive: could not attach the re-imported file's deferred session to this canvas, which draws on the replay worker and has no immediate fallback.");
            return;
        }
        // The copy's session could not take this canvas either (this renderer
        // already holds one). An immediate re-import still renders; a deferred file
        // on an immediate renderer would drop its resources and draw nothing.
        console.warn("Rive: could not attach the re-imported file's deferred session to this canvas; falling back to immediate rendering for this instance.");
        // If a leftover session is why the attach failed, it would keep routing
        // the immediate file's draws into its recorder, which drops them.
        renderer.detachSession?.();
        const fallback = await file.reimport(false);
        // The deferred copy was only ever ours, so it always goes.
        copy.destroyIfUnused();
        if (this.destroyed) {
            fallback.destroyIfUnused();
            return;
        }
        this.riveFile = fallback;
        this.ownsRiveFile = true;
        if (ownsFile) {
            file.destroyIfUnused();
        }
    }
    // Reloads what this instance was playing. State the reload does not carry,
    // such as a view model instance bound by hand, starts over.
    reloadForRestoredContext() {
        // A copy re-imported for this instance kept no source to reload from.
        const riveFile = this.ownsRiveFile ? undefined : this.riveFile;
        if (!this.src && !this.buffer && !riveFile) {
            this.stopRendering();
            if (!Rive.replayContextLostWarned) {
                Rive.replayContextLostWarned = true;
                console.warn("Rive: the replay worker's WebGL context was restored, but this instance has no `src` or `buffer` to reload from, so its canvas stays blank.");
            }
            return;
        }
        this.load({
            src: this.src,
            buffer: this.buffer,
            riveFile,
            artboard: this.activeArtboard,
            animations: this.playingAnimationNames.concat(this.pausedAnimationNames),
            stateMachines: this.playingStateMachineNames.concat(this.pausedStateMachineNames),
            autoplay: this.isPlaying,
            autoBind: this._viewModelInstance !== null,
            enableGPUCanvas: this.deferredRenderer,
        });
    }
    /**
     * Re-imports `file` deferred and attaches the copy's session to `renderer`.
     * The copy becomes this instance's file either way, unless the instance was
     * destroyed while it imported.
     */
    async attachDeferredCopy(file, renderer) {
        const copy = await file.reimport(true);
        if (this.destroyed) {
            // The renderer was deleted while we imported; attaching to it would hand
            // embind a deleted object.
            copy.destroyIfUnused();
            return { copy, attached: false };
        }
        this.riveFile = copy;
        this.ownsRiveFile = true;
        const copySession = copy.deferredSession;
        const attached = copySession !== null && renderer.attachSession?.(copySession) === true;
        if (attached) {
            copy.claimSession();
        }
        return { copy, attached };
    }
    // Initialize for playback
    initArtboard(artboardName, animationNames, stateMachineNames, autoplay, autoBind) {
        if (!this.file) {
            return;
        }
        // Fetch the artboard
        const rootArtboard = artboardName
            ? this.file.artboardByName(artboardName)
            : this.file.defaultArtboard();
        // Check we have a working artboard
        if (!rootArtboard) {
            throw new RiveError("Invalid artboard name or no default artboard");
        }
        this.artboard = rootArtboard;
        rootArtboard.volume = this._volume * audioManager.systemVolume;
        this.reportDisplayScale();
        // A new artboard has to be drawn, so a settled loop restarts.
        this.wake();
        // Initialize the animator
        this.animator = new Animator(this.runtime, this.artboard, this.eventManager);
        this.animator.onInputChange = () => this.wake();
        // Initialize the animations; as loaded hasn't happened yet, we need to
        // suppress firing the play/pause events until the load event has fired. To
        // do this we tell the animator to suppress firing events, and add event
        // firing to the task queue.
        let instanceNames;
        if (animationNames.length > 0 || stateMachineNames.length > 0) {
            instanceNames = animationNames.concat(stateMachineNames);
            this.animator.initLinearAnimations(animationNames, autoplay);
            this.animator.initStateMachines(stateMachineNames, autoplay, this._semanticsActive);
        }
        else {
            instanceNames = [this.animator.atLeastOne(autoplay, false, this._semanticsActive)];
        }
        // Queue up firing the playback events
        this.taskQueue.add({
            event: {
                type: autoplay ? EventType.Play : EventType.Pause,
                data: instanceNames,
            },
        });
        if (autoBind) {
            // Set the main view model instance (if the artboard has one)...
            const viewModel = this.file.defaultArtboardViewModel(rootArtboard);
            if (viewModel !== null) {
                const runtimeInstance = viewModel.defaultInstance();
                if (runtimeInstance !== null) {
                    const viewModelInstance = new ViewModelInstance(runtimeInstance, null);
                    (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, viewModelInstance.runtimeInstance);
                    this.setViewModelInstance(viewModelInstance);
                }
            }
            // ...and a default instance for each global view model (no longer
            // auto-created by the runtime), then apply everything in one rebind.
            for (const name of this.file.globalViewModelNames()) {
                const globalViewModel = this.file.viewModelByName(name);
                if (globalViewModel !== null) {
                    const instance = new ViewModel(globalViewModel).defaultInstance();
                    if (instance !== null) {
                        this.setGlobalViewModelInstance(name, instance);
                    }
                }
            }
            this.bind();
        }
    }
    // Draws the current artboard frame
    drawFrame() {
        // A settled instance resumes its loop from this frame, and a frame that
        // called this from a callback doesn't settle.
        this.removeFromSettledInstances();
        this._wakeGeneration++;
        // The session's own callback draws its frames, and nothing may be drawn
        // into them between two.
        if (this.inXR) {
            return;
        }
        if (document?.timeline?.currentTime) {
            if (this.loaded && this.artboard && !this.frameRequestId) {
                this.draw(null);
                this.runtime?.resolveAnimationFrame();
            }
        }
        else {
            this.scheduleRendering();
        }
    }
    // The renderer shrank the canvas from width x height because it can't draw
    // it at that size (WebGPU, past the device's texture limit). Bounds taken
    // from the canvas follow, so the artboard is laid out for the size drawn.
    followRendererResize(width, height) {
        // Measured against the size asked for, so repeated shrinks don't compound,
        // and along the longer side, where the fit's rounding matters least.
        this._sizeLimitedCanvas = {
            width: this.canvas.width,
            height: this.canvas.height,
            scale: Math.max(this.canvas.width, this.canvas.height) /
                Math.max(width, height),
        };
        this._overlayTransformDirty = true;
        this.reportDisplayScale();
        if (!this._layout) {
            return;
        }
        const { minX, minY, maxX, maxY } = this._layout;
        if (minX === 0 && minY === 0 && maxX === width && maxY === height) {
            this.resizeToCanvas();
            this._currentCanvasWidth = this.canvas.width;
            this._currentCanvasHeight = this.canvas.height;
        }
    }
    _canvasSizeChanged() {
        let changed = false;
        if (this.canvas) {
            if (this.canvas.width !== this._currentCanvasWidth) {
                this._currentCanvasWidth = this.canvas.width;
                changed = true;
            }
            if (this.canvas.height !== this._currentCanvasHeight) {
                this._currentCanvasHeight = this.canvas.height;
                changed = true;
            }
        }
        return changed;
    }
    // Content the artboard's change flag cannot see: ore and GPU canvas commands
    // scripts record straight into the session. Must be read before the renderer
    // clears — clearing marks the stream, so a later read is true every frame.
    _deferredWorkPending() {
        return this.riveFile?.deferredSession?.recordedThisFrame() ?? false;
    }
    /** Rive can move focus on its own, so reconcile the text session and DOM focus each frame. */
    pollFocusState() {
        this.ensureKeyboardInteractions();
        const ki = this._keyboardInteractions;
        const activeSm = ki ? this.focusStateMachine : undefined;
        if (!ki || !activeSm || !(this.canvas instanceof HTMLCanvasElement)) {
            this._prevHasFocus = false;
            this._prevWantsTextInputSession = false;
            return;
        }
        const { hasFocus, expectsTextInput } = activeSm.focusState();
        this.syncTextInputSession(ki, this.wantsTextInputSession(expectsTextInput));
        this.syncRiveFocus(ki, this.canvas, hasFocus);
    }
    /** Begin/end the text session on wantsSession edges; decorate the proxy while it has DOM focus. */
    syncTextInputSession(ki, wantsSession) {
        const host = ki.editingHost;
        const overlay = this._accessibilityOverlay;
        if (wantsSession) {
            const began = !this._prevWantsTextInputSession;
            if (began) {
                // In-domain or opted-in only; during pointer-down, pointer-up focuses instead.
                const focusProxy = !this._inPointerDownDrain &&
                    (ki.isInFocusDomain(document.activeElement) ||
                        !!this._focusOptions.allowFocusInterrupt);
                ki.beginTextInputSession(focusProxy);
            }
            // The <input> proxy stands in for the semantic DOM field only while it holds DOM focus.
            if (overlay && this._semanticTree) {
                if (host.hasDomFocus()) {
                    overlay.syncEditingHost(this._semanticTree, host, began || !overlay.hasEditingHost());
                }
                else if (overlay.hasEditingHost()) {
                    overlay.releaseEditingHost(this._semanticTree, host);
                }
            }
        }
        else if (this._prevWantsTextInputSession) {
            // Overlay hand-off first, ahead of endTextInputSession's park-on-canvas fallback.
            overlay?.releaseEditingHost(this._semanticTree, host);
            ki.endTextInputSession();
        }
        this._prevWantsTextInputSession = wantsSession;
    }
    /** Mirror Rive's hasFocus into the keyboard session state and, on opt-in, canvas focus. */
    syncRiveFocus(ki, canvas, hasFocus) {
        if (hasFocus) {
            ki.notifyRiveFocused();
            // Pull focus from outside Rive only with allowFocusInterrupt.
            if (!this._prevHasFocus) {
                if (!ki.isInFocusDomain(document.activeElement) &&
                    this._focusOptions.allowFocusInterrupt) {
                    canvas.focus();
                }
                this._prevHasFocus = true;
            }
        }
        else {
            this._prevHasFocus = false;
            // Rive released focus internally (e.g. a state change): drop the Tab trap so the next
            // Tab leaves the canvas.
            if (ki.focusSessionState === _utils__WEBPACK_IMPORTED_MODULE_5__.FocusSessionState.RiveFocused) {
                ki.setFocusSessionState(_utils__WEBPACK_IMPORTED_MODULE_5__.FocusSessionState.NotFocused);
            }
        }
    }
    /**
     * Handles important sequence of reporting Rive events, advancing the state machine or animation, and invoking various callbacks
     * due to state changes, view model property changes, etc.
     *
     * @param elapsedTime time to advance the state machine by
     * @param frameTime the rAF timestamp; omitted by pointer drains, which skip gamepad polling.
     * @returns false when only state machines are playing and none has anything left to animate
     */
    advanceAndReportChanges(elapsedTime, frameTime) {
        // - Advance non-paused animations by the elapsed number of seconds
        // - Advance any animations that require scrubbing
        // - Advance to the first frame even when autoplay is false
        const activeAnimations = this.animator.animations
            .filter((a) => a.playing || a.needsScrub)
            // The scrubbed animations must be applied first to prevent weird artifacts
            // if the playing animations conflict with the scrubbed animating attribuates.
            .sort((first) => (first.needsScrub ? -1 : 1));
        for (const animation of activeAnimations) {
            animation.advance(elapsedTime);
            if (animation.instance.didLoop) {
                animation.loopCount += 1;
            }
            animation.apply(1.0);
        }
        // - Advance non-paused state machines by the elapsed number of seconds
        // - Advance to the first frame even when autoplay is false
        const activeStateMachines = this.animator.stateMachines.filter((a) => a.playing);
        let needsAdvance = activeAnimations.length > 0 || activeStateMachines.length === 0;
        // Gamepad input lands before this frame's advance.
        // Also, frameTime is not passed for other places this function is called (i.e. after pointer events)
        if (frameTime !== undefined) {
            this._gamepadInteractions?.handleGamepadInputs(frameTime, this.gamepadStateMachine?.instance);
        }
        // Instrument the first 3 frames so the Performance timeline shows precise
        // per-call latency for advance, draw, and flush without polluting the trace.
        const _perfFrame = this.enablePerfMarks && this.frameCount < 3 ? this.frameCount : -1;
        for (const stateMachine of activeStateMachines) {
            // Check for events before the current frame's state machine advance
            const numEventsReported = stateMachine.reportedEventCount();
            if (numEventsReported) {
                for (let i = 0; i < numEventsReported; i++) {
                    const event = stateMachine.reportedEventAt(i);
                    if (event) {
                        if (event.type === RiveEventType.OpenUrl) {
                            this.eventManager.fire({
                                type: EventType.RiveEvent,
                                data: event,
                            });
                            // Handle the event side effect if explicitly enabled
                            if (this.automaticallyHandleEvents) {
                                const newAnchorTag = document.createElement("a");
                                const { url, target } = event;
                                const sanitizedUrl = (0,_utils__WEBPACK_IMPORTED_MODULE_5__.sanitizeUrl)(url);
                                url && newAnchorTag.setAttribute("href", sanitizedUrl);
                                target && newAnchorTag.setAttribute("target", target);
                                if (sanitizedUrl && sanitizedUrl !== _utils__WEBPACK_IMPORTED_MODULE_5__.BLANK_URL) {
                                    newAnchorTag.click();
                                }
                            }
                        }
                        else {
                            this.eventManager.fire({
                                type: EventType.RiveEvent,
                                data: event,
                            });
                        }
                    }
                }
            }
            if (_perfFrame >= 0)
                performance.mark(`rive:sm-advance:start:f${_perfFrame}`);
            if (stateMachine.advanceAndApply(elapsedTime) !== false) {
                needsAdvance = true;
            }
            if (_perfFrame >= 0) {
                performance.mark(`rive:sm-advance:end:f${_perfFrame}`);
                performance.measure(`rive:sm-advance:f${_perfFrame}`, `rive:sm-advance:start:f${_perfFrame}`, `rive:sm-advance:end:f${_perfFrame}`);
            }
            if (this._semanticsActive) {
                const diff = stateMachine.drainSemanticsDiff();
                if (diff) {
                    if (!this._semanticTree) {
                        this._semanticTree = new _semantics__WEBPACK_IMPORTED_MODULE_4__.SemanticTreeModel();
                    }
                    this._semanticTree.applyDiff(diff);
                }
            }
        }
        // Update the accessibility overlay after all state machines have
        // been advanced and their diffs applied to the tree model.
        if (this._semanticsActive &&
            this._semanticTree &&
            activeStateMachines.length > 0 &&
            this.canvas instanceof HTMLCanvasElement) {
            if (!this._accessibilityOverlay) {
                const mainSm = activeStateMachines[0];
                this._accessibilityOverlay = new _semantics__WEBPACK_IMPORTED_MODULE_4__.AccessibilityOverlay({
                    canvas: this.canvas,
                    instanceId: this._instanceId,
                    semanticsOptions: this.semanticsOptions,
                    allowFocusInterrupt: this._focusOptions.allowFocusInterrupt,
                    isEditingHostFocused: this.isEditingHostFocused,
                    fireAction: (nodeId, actionType) => {
                        mainSm.fireSemanticAction(nodeId, actionType);
                    },
                    requestFocus: (nodeId) => mainSm.focusSemanticNode(nodeId),
                    clearFocus: () => mainSm.clearFocus(),
                });
            }
            const overlayChange = this._accessibilityOverlay?.needsUpdate(this._semanticTree);
            if (overlayChange || this._overlayTransformDirty) {
                // Only recompute the artboard→canvas transform when something that
                // affects it changed (canvas geometry or a layout/dpr input). When only
                // the semantic tree changed we pass null and reuse the existing CSS
                // transform on the overlay container.
                let forwardMat = null;
                if (overlayChange?.layoutChanged || this._overlayTransformDirty) {
                    const fit = this._layout.runtimeFit(this.runtime);
                    const alignment = this._layout.runtimeAlignment(this.runtime);
                    forwardMat = this.runtime.computeAlignment(fit, alignment, {
                        minX: this._layout.minX,
                        minY: this._layout.minY,
                        maxX: this._layout.maxX,
                        maxY: this._layout.maxY,
                    }, this.artboard.bounds, this.canvasPixelRatio * this._layout.layoutScaleFactor);
                    this._overlayTransformDirty = false;
                }
                this._accessibilityOverlay.update(this._semanticTree, forwardMat, this.canvasPixelRatio, this.artboard.bounds, overlayChange);
                forwardMat?.delete();
            }
        }
        // For linear animations that have been applied to the artboard, advance it
        // by the elapsed time.
        if (this.animator.stateMachines.length == 0) {
            this.artboard.advance(elapsedTime);
        }
        // Check for any animations that looped
        this.animator.handleLooping();
        // Check for any state machines that had a state change
        this.animator.handleStateChanges();
        // Report advanced time
        this.animator.handleAdvancing(elapsedTime);
        // Poll focus state to see whether or not to blur or pull up a virtual keyboard for any change to a text input node.
        this.pollFocusState();
        // Reattaches after reset(), which doesn't rerun setupRiveListeners. Runs after the
        // advance so a new state machine has its initial focus before input arrives.
        this.ensureGamepadInteractions();
        // Handle callbacks for main view model property changes
        this._viewModelInstance?.handleCallbacks();
        // Handle callbacks for global view model property changes
        this._globalViewModelInstances.forEach((instance) => {
            if (instance) {
                instance.handleCallbacks();
            }
        });
        return needsAdvance;
    }
    /**
     * Draw rendering loop; renders animation frames at the correct time interval.
     * @param time the rAF timestamp, or null to draw now without advancing
     */
    draw(time, onSecond) {
        // Clear the frameRequestId, as we're now rendering a fresh frame
        this.frameRequestId = null;
        // load() tears the artboard down and re-inits asynchronously; a frame
        // queued before that lands here with nothing to draw.
        if (!this.artboard) {
            return;
        }
        // While settled, a timed frame only polls gamepads; pad input or an
        // out-of-frame draw wakes.
        // A headset is never still: its frames are drawn however quiet the
        // scene.
        if (this.isInSettledInstances && !this.inXR) {
            const padInput = time !== null &&
                !!this._gamepadInteractions?.handleGamepadInputs(time, this.gamepadStateMachine?.instance);
            if (time !== null && !padInput) {
                if (this.needsNextFrame) {
                    this.scheduleRendering();
                }
                return;
            }
            this.removeFromSettledInstances();
        }
        // The replay worker's context came back empty, so everything it held has
        // to be recorded again through a fresh renderer and session.
        if (this.renderer?.contextRestored?.() === true) {
            this.reloadForRestoredContext();
            return;
        }
        // The replay worker has yet to take the canvas or is still on earlier
        // frames. Waiting keeps its queue bounded, and the frame that follows
        // advances by the whole wait, so playback keeps time.
        if (this.renderer?.acceptsFrame?.() === false) {
            this.scheduleRendering();
            return;
        }
        const before = performance.now();
        // Instrument the first 3 frames so the Performance timeline shows precise
        // per-call latency for advance, draw, and flush without polluting the trace.
        const _perfFrame = this.enablePerfMarks && this.frameCount < 3 ? this.frameCount : -1;
        const batch = Rive.batchStart;
        if (time !== null && batch.time !== time) {
            batch.time = time;
            batch.now = before;
        }
        // A frame queued during a long task is stamped inside it: start at now.
        if (!this.lastRenderTime && time !== null) {
            this.lastRenderTime = Math.max(time, batch.now);
        }
        else if (time !== null && time < this.lastRenderTime) {
            // The now-seed can lead the next stamp by a vsync; restart, don't freeze.
            this.lastRenderTime = time;
        }
        // Out-of-frame draws keep the clock: timeline time is frozen per task.
        const frameTime = time === null ? this.lastRenderTime : Math.max(time, this.lastRenderTime);
        // Handle the onSecond callback
        this.renderSecondTimer += frameTime - this.lastRenderTime;
        if (this.renderSecondTimer > 5000) {
            this.renderSecondTimer = 0;
            onSecond?.();
        }
        // Calculate the elapsed time between frames in seconds
        const elapsedTime = (frameTime - this.lastRenderTime) / 1000;
        this.lastRenderTime = frameTime;
        const wakeGenerationAtFrameStart = this._wakeGeneration;
        const assetGenerationAtFrameStart = assetGeneration;
        const needsAdvance = this.advanceAndReportChanges(elapsedTime, time);
        const { renderer } = this;
        // Don't draw on a 0-size canvas; redraw once it has area. The observer
        // flags zero size late, so also check the surface itself.
        const hasSurface = this.canvas.width > 0 && this.canvas.height > 0;
        // A 0-second advance always reports work, so only a timed frame can settle.
        // A frame that can't draw, or that saw a wake during its callbacks, keeps going.
        // Deferred work must be read before the renderer clears below.
        const settles = this._enableSettling &&
            !this.inXR &&
            time !== null &&
            elapsedTime > 0 &&
            hasSurface &&
            !needsAdvance &&
            this._wakeGeneration === wakeGenerationAtFrameStart &&
            assetGeneration === assetGenerationAtFrameStart &&
            !this._deferredWorkPending();
        if (!hasSurface) {
            this._needsRedraw = true;
        }
        // A page may well hide a canvas nobody sees during a session.
        if ((!this._hasZeroSize || this.inXR) && hasSurface) {
            // If there was no dirt on this frame, do not clear and draw. The deferred
            // term has to be read here, before `clear()` below: clearing opens the
            // session's recording window and marks its stream, so a read taken after
            // it reports every frame as dirty and nothing is ever skipped.
            if (this.drawOptimization == DrawOptimizationOptions.AlwaysDraw ||
                // The wearer's head moves every frame, and the scripts are owed the
                // news of a session ending.
                this.inXR ||
                this._xrSessionChanged ||
                this.artboard.didChange() ||
                this._deferredWorkPending() ||
                this._needsRedraw ||
                this._canvasSizeChanged() ||
                this._needsFrames()) {
                // Canvas must be wiped to prevent artifacts
                renderer.clear();
                renderer.save();
                // Update the renderer alignment if necessary
                if (_perfFrame >= 0)
                    performance.mark(`rive:align-renderer:start:f${_perfFrame}`);
                this.alignRenderer();
                if (_perfFrame >= 0) {
                    performance.mark(`rive:align-renderer:end:f${_perfFrame}`);
                    performance.measure(`rive:align-renderer:f${_perfFrame}`, `rive:align-renderer:start:f${_perfFrame}`, `rive:align-renderer:end:f${_perfFrame}`);
                }
                if (_perfFrame >= 0)
                    performance.mark(`rive:artboard-draw:start:f${_perfFrame}`);
                if (this._xrSessionChanged) {
                    this._xrSessionChanged = false;
                    this.artboard.xrSessionChanged?.();
                }
                this.artboard.draw(renderer);
                if (this.inXR) {
                    this.artboard.xrDraw?.();
                }
                if (_perfFrame >= 0) {
                    performance.mark(`rive:artboard-draw:end:f${_perfFrame}`);
                    performance.measure(`rive:artboard-draw:f${_perfFrame}`, `rive:artboard-draw:start:f${_perfFrame}`, `rive:artboard-draw:end:f${_perfFrame}`);
                }
                renderer.restore();
                if (_perfFrame >= 0)
                    performance.mark(`rive:renderer-flush:start:f${_perfFrame}`);
                renderer.flush();
                if (_perfFrame >= 0) {
                    performance.mark(`rive:renderer-flush:end:f${_perfFrame}`);
                    performance.measure(`rive:renderer-flush:f${_perfFrame}`, `rive:renderer-flush:start:f${_perfFrame}`, `rive:renderer-flush:end:f${_perfFrame}`);
                }
                this._needsRedraw = false;
            }
        }
        // Add duration to create frame to durations array
        this.frameCount++;
        const after = performance.now();
        this.frameTimes.push(after);
        this.durations.push(after - before);
        while (this.frameTimes[0] <= after - 1000) {
            this.frameTimes.shift();
            this.durations.shift();
        }
        // Frames keep coming, paused or not, until replay is done with builds.
        const needsFrames = this._needsFrames();
        // Calling requestAnimationFrame will rerun draw() at the correct rate:
        // https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Basic_animations
        if (this.animator.isPlaying) {
            if (settles && !needsFrames) {
                this.addToSettledInstances();
                // A wake restarts from elapsedTime 0 instead of the time spent settled.
                this.lastRenderTime = 0;
            }
            if (this.needsNextFrame) {
                // Request a new rendering frame
                this.scheduleRendering();
            }
        }
        else if (this.animator.isPaused) {
            // Reset the end time so on playback it starts at the correct frame
            this.lastRenderTime = 0;
        }
        else if (this.animator.isStopped) {
            // Reset animation instances, artboard and time
            // TODO: implement this properly when we have instancing
            // this.initArtboard();
            // this.drawFrame();
            this.lastRenderTime = 0;
        }
        // With no surface nothing replays, so the resize that restores it redraws.
        const canReplay = hasSurface && !this._hasZeroSize;
        if (needsFrames && canReplay && !this._explicitlyStoppedRendering) {
            this.scheduleRendering();
        }
    }
    /**
     * Align the renderer
     */
    alignRenderer() {
        const { renderer, runtime, _layout, artboard } = this;
        // Align things up safe in the knowledge we can restore if changed
        renderer.align(_layout.runtimeFit(runtime), _layout.runtimeAlignment(runtime), {
            minX: _layout.minX,
            minY: _layout.minY,
            maxX: _layout.maxX,
            maxY: _layout.maxY,
        }, artboard.bounds, this.canvasPixelRatio * _layout.layoutScaleFactor);
    }
    get fps() {
        return this.durations.length;
    }
    get frameTime() {
        if (this.durations.length === 0) {
            return 0;
        }
        return (this.durations.reduce((a, b) => a + b, 0) / this.durations.length).toFixed(4);
    }
    /**
     * Cleans up all Wasm-generated objects that need to be manually destroyed:
     * artboard instances, animation instances, state machine instances,
     * renderer instance, file and runtime.
     *
     * Once this is called, you will need to initialise a new instance of the
     * Rive class
     */
    cleanup() {
        if (this._enableSettling && !this.destroyed) {
            settlingEnabledInstanceCount--;
        }
        this.destroyed = true;
        this.removeFromSettledInstances();
        this.stopXR();
        // Stop the renderer if it hasn't already been stopped.
        this.stopRendering();
        // Make the GL context backing this renderer current before any WASM teardown
        // that frees GPU resources. Binding here covers the artboard/file deletes;
        // deleteRiveRenderer() re-binds for the renderer's own delete. No-op on the
        // canvas2d build
        this.renderer?.bindContext?.();
        // Clean up any artboard, animation or state machine instances.
        this.cleanupInstances();
        // Remove from observer
        if (this._observed !== null) {
            observers.remove(this._observed);
        }
        this.removeRiveListeners();
        // The file and its session go before the renderer: the session's replay
        // state lives in the renderer's context. But the renderer must let go of
        // the session first — its detach handle dies with session.delete(), and a
        // later detach would pass embind a deleted object.
        if (this.renderer) {
            this.renderer.detachSession?.();
        }
        this.releaseCurrentRiveFile(/* isTeardown */ true);
        this.riveFile = null;
        this.deleteRiveRenderer();
        if (this._audioEventListener !== null) {
            audioManager.remove(this._audioEventListener);
            this._audioEventListener = null;
        }
        if (this._pageVisibilityHandler) {
            document.removeEventListener('visibilitychange', this._pageVisibilityHandler);
            this._pageVisibilityHandler = null;
        }
        this.releaseViewModelInstance(this._viewModelInstance);
        this._viewModelInstance = null;
        this._globalViewModelInstances.forEach((instance) => this.releaseViewModelInstance(instance));
        this._globalViewModelInstances.clear();
        this._dataEnums = null;
    }
    /**
     * Drops this instance's hold on `this.riveFile`. A reference taken through
     * getInstance() is given back; a file we imported but never referenced is
     * released outright so its session goes with it. A caller-supplied file we
     * never referenced is left alone.
     *
     * `isTeardown` distinguishes cleanup() from a reload. Teardown always hands
     * the reference back, as it always has. A reload must not do that for a
     * caller-supplied file: a RiveFile carries no reference for its creator, so
     * releasing here would take the last one and destroy a file the caller still
     * holds.
     */
    releaseCurrentRiveFile(isTeardown) {
        if (this.file) {
            if (isTeardown || this.ownsRiveFile) {
                this.riveFile?.cleanup();
            }
            this.file = null;
        }
        else if (this.ownsRiveFile) {
            this.riveFile?.destroyIfUnused();
        }
    }
    /**
     * Cleans up the Renderer object. Only call this API if you no longer
     * need to render Rive content in your session.
     */
    deleteRiveRenderer() {
        this.stopXR();
        if (this.renderer) {
            // A session outliving this renderer has to stop pointing at it, and its
            // replay state has to drop while this context is still alive. No-op when
            // nothing was ever attached.
            this.renderer.detachSession?.();
            this.renderer.delete();
        }
        this.renderer = null;
    }
    /**
     * @experimental This API is early and may encounter breaking behavior change without a major version bump
     *
     * Whether this instance is rendering through a deferred session. False whenever
     * a fallback ran, whatever was requested.
     */
    get deferredRendererActive() {
        return this.renderer?.deferredActive?.() ?? false;
    }
    /**
     * @experimental This API is early and may encounter breaking behavior change without a major version bump
     *
     * Pipelines this content made that are still building on WebGL; 0 where
     * builds don't run in the background or the context failed or was lost.
     * Else above 0 until a frame needing them draws, a lane's held frame aside.
     */
    get pendingShaderBuilds() {
        return this.renderer?.pendingShaderBuilds?.() ?? 0;
    }
    // Builds, a held frame's redraw, or GL cleanup still need frames.
    _needsFrames() {
        return this.renderer?.needsFrames?.() ?? false;
    }
    /**
     * Cleans up any Wasm-generated objects that need to be manually destroyed:
     * artboard instances, animation instances, state machine instances.
     *
     * Once this is called, things will need to be reinitialized or bad things
     * might happen.
     */
    cleanupInstances() {
        if (this.eventCleanup !== null) {
            this.eventCleanup();
        }
        this.cleanupKeyboardInteractions();
        this.cleanupGamepadInteractions();
        // Tear down semantics before deleting state machines — the overlay's action
        // closures point at instances that stop() is about to free.
        this.cleanupSemantics();
        // Delete all animation and state machine instances synchronously via the
        // animator
        this.animator?.stop();
        if (this.artboard) {
            this.artboard.delete();
            this.artboard = null;
        }
    }
    /**
     * Tries to query the setup Artboard for a text run node with the given name.
     *
     * @param textRunName - Name of the text run node associated with a text object
     * @returns - TextValueRun node or undefined if the text run cannot be queried
     */
    retrieveTextRun(textRunName) {
        if (!textRunName) {
            console.warn("No text run name provided");
            return;
        }
        if (!this.artboard) {
            console.warn("Tried to access text run, but the Artboard is null");
            return;
        }
        const textRun = this.artboard.textRun(textRunName);
        if (!textRun) {
            console.warn(`Could not access a text run with name '${textRunName}' in the '${this.artboard?.name}' Artboard. Note that you must rename a text run node in the Rive editor to make it queryable at runtime.`);
            return;
        }
        return textRun;
    }
    /**
     * Returns a string from a given text run node name, or undefined if the text run
     * cannot be queried.
     *
     * @deprecated Text run APIs are deprecated: use data binding instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#updating-text-runs-at-runtime}
     * for how to migrate.
     * @param textRunName - Name of the text run node associated with a text object
     * @returns - String value of the text run node or undefined
     */
    getTextRunValue(textRunName) {
        warnOnce(DeprecationKeys.textRuns, textRunsDeprecationWarning);
        const textRun = this.retrieveTextRun(textRunName);
        return textRun ? textRun.text : undefined;
    }
    /**
     * Sets a text value for a given text run node name if possible
     *
     * @deprecated Text run APIs are deprecated: use data binding instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#updating-text-runs-at-runtime}
     * for how to migrate.
     * @param textRunName - Name of the text run node associated with a text object
     * @param textRunValue - String value to set on the text run node
     */
    setTextRunValue(textRunName, textRunValue) {
        this.wake();
        warnOnce(DeprecationKeys.textRuns, textRunsDeprecationWarning);
        const textRun = this.retrieveTextRun(textRunName);
        if (textRun) {
            textRun.text = textRunValue;
        }
    }
    /**
     * Warns when playback-control names match linear animations in the
     * Animator's instanced context; state machine playback remain supported.
     *
     * Remove for v3 release
     */
    warnIfLinearAnimationNames(names, methodName) {
        if (this.animator &&
            this.animator.animations.some((a) => names.includes(a.name))) {
            warnDeprecatedAnimationNames(methodName);
        }
    }
    /**
     * Plays specified animations or state machines; if none specified, it
     * unpauses everything.
     * @param animationNames Animation or state machine name(s) to play.
     *
     * Deprecated usage: passing linear animation names (control playback with a
     * state machine instead) and passing an array of names (this parameter
     * becomes a single string in the next major version).
     */
    play(animationNames, autoplay) {
        warnIfNamesArray(animationNames, "play");
        const names = mapToStringArray(animationNames);
        // If the file's not loaded, queue up the play
        if (!this.readyForPlaying) {
            this.taskQueue.add({
                action: () => this.play(animationNames, autoplay),
            });
            return;
        }
        this.animator.play(names);
        this.warnIfLinearAnimationNames(names, "play");
        this.syncSemanticsOnStateMachines();
        if (this.eventCleanup) {
            this.eventCleanup();
        }
        this.cleanupKeyboardInteractions();
        this.setupRiveListeners();
        this.startRendering();
    }
    /**
     * Pauses specified animations or state machines; if none specified, pauses
     * all.
     * @param animationNames Animation or state machine name(s) to pause.
     *
     * Deprecated usage: passing linear animation names (control playback with a
     * state machine instead) and passing an array of names (this parameter
     * becomes a single string in the next major version).
     */
    pause(animationNames) {
        warnIfNamesArray(animationNames, "pause");
        const names = mapToStringArray(animationNames);
        // If the file's not loaded, early out, nothing to pause
        if (!this.readyForPlaying) {
            this.taskQueue.add({
                action: () => this.pause(animationNames),
            });
            return;
        }
        if (this.eventCleanup) {
            this.eventCleanup();
        }
        this.cleanupKeyboardInteractions();
        this.animator.pause(names);
        this.removeFromSettledInstancesIfNotPlaying();
        this.warnIfLinearAnimationNames(names, "pause");
    }
    /**
     * Scrubs specified animations to the given time; if none specified, scrubs
     * all of them.
     * @deprecated `scrub()` will be removed in a future major version: use a
     * state machine to control playback instead
     */
    scrub(animationNames, value) {
        warnOnce(DeprecationKeys.scrub, "`scrub()` is deprecated and will be removed in a future major version: " +
            "use a state machine to control playback instead.");
        const names = mapToStringArray(animationNames);
        // If the file's not loaded, early out, nothing to pause
        if (!this.readyForPlaying) {
            this.taskQueue.add({
                action: () => this.scrub(animationNames, value),
            });
            return;
        }
        // Scrub the animation time; we draw a single frame here so that if
        // nothing's currently playing, the scrubbed animation is still rendered/
        this.animator.scrub(names, value || 0);
        this.drawFrame();
    }
    /**
     * Stops specified animations or state machines; if none specified, stops
     * them all.
     * @param animationNames Animation or state machine name(s) to stop.
     *
     * Deprecated usage: passing linear animation names (control playback with a
     * state machine instead) and passing an array of names (this parameter
     * becomes a single string in the next major version).
     */
    stop(animationNames) {
        warnIfNamesArray(animationNames, "stop");
        const names = mapToStringArray(animationNames);
        // If the file's not loaded, early out, nothing to pause
        if (!this.readyForPlaying) {
            this.taskQueue.add({
                action: () => this.stop(animationNames),
            });
            return;
        }
        this.warnIfLinearAnimationNames(names, "stop");
        // If there is no artboard, this.animator will be undefined
        if (this.animator) {
            this.animator.stop(names);
        }
        if (this.eventCleanup) {
            this.eventCleanup();
        }
        this.cleanupKeyboardInteractions();
        this.cleanupSemantics();
        this.removeFromSettledInstancesIfNotPlaying();
    }
    /**
     * Resets the animation
     * @param artboard the name of the artboard, or default if none given
     * @param stateMachine the name of the state machine for playback
     * @param autoplay whether to autoplay when reset, defaults to false
     *
     */
    reset(params) {
        // Get the current artboard, animations, state machines, and playback states
        const artBoardName = params?.artboard;
        const { startingAnimationNames: animationNames, startingStateMachineNames: stateMachineNames, } = resolveStartingPlayback({
            stateMachine: params?.stateMachine,
            animations: params?.animations,
            stateMachines: params?.stateMachines,
        });
        const autoplay = params?.autoplay ?? false;
        const autoBind = params?.autoBind ?? false;
        // Stop everything and clean up
        this.cleanupInstances();
        // Reinitialize an artboard instance with the state
        this.initArtboard(artBoardName, animationNames, stateMachineNames, autoplay, autoBind);
        // Only drain the task queue once playback commands can execute; tasks
        // queued before then re-add themselves in a loop.
        if (this.readyForPlaying) {
            this.taskQueue.process();
        }
    }
    // Loads a new Rive file, keeping listeners in place
    load(params) {
        // Before stop(), so a call with no source leaves playback running.
        if (!params.src && !params.buffer && !params.riveFile) {
            throw new RiveError(Rive.missingErrorMessage);
        }
        this.stopXR();
        // Stop all animations
        this.stop();
        // Reinitialize
        this.init(params);
    }
    // Sets a new layout
    set layout(layout) {
        this.wake();
        this._layout = layout;
        this.reportDisplayScale();
        // Fit/alignment/bounds feed the overlay transform.
        this._overlayTransformDirty = true;
        // If the maxX or maxY are 0, then set them to the canvas width and height
        if (!layout.maxX || !layout.maxY) {
            this.resizeToCanvas();
        }
        if (this.loaded && !this.animator.isPlaying) {
            this.drawFrame();
        }
    }
    /**
     * Returns the current layout. Note that layout should be treated as
     * immutable. If you want to change the layout, create a new one use the
     * layout setter
     */
    get layout() {
        return this._layout;
    }
    /**
     * Sets the layout bounds to the current canvas size; this is typically called
     * when the canvas is resized
     */
    resizeToCanvas() {
        this.wake();
        this._layout = this.layout.copyWith({
            minX: 0,
            minY: 0,
            maxX: this.canvas.width,
            maxY: this.canvas.height,
        });
        // Layout bounds feed the overlay transform.
        this._overlayTransformDirty = true;
    }
    /**
     * Accounts for devicePixelRatio as a multiplier to render the size of the canvas drawing surface.
     * Uses the size of the backing canvas to set new width/height attributes. Need to re-render
     * and resize the layout to match the new drawing surface afterwards.
     * Useful function for consumers to include in a window resize listener.
     *
     * This method will set the {@link devicePixelRatioUsed} property.
     *
     * Optionally, you can provide a {@link customDevicePixelRatio} to provide a
     * custom value.
     */
    resizeDrawingSurfaceToCanvas(customDevicePixelRatio) {
        if (this.canvas instanceof HTMLCanvasElement && !!window) {
            const { width, height } = this.canvas.getBoundingClientRect();
            const dpr = customDevicePixelRatio || window.devicePixelRatio || 1;
            this.canvas.width = dpr * width;
            this.canvas.height = dpr * height;
            // After sizing, so the scale it reports reads the canvas's new size.
            this.devicePixelRatioUsed = dpr;
            this._needsRedraw = true;
            this.resizeToCanvas();
            if (this.layout.fit === Fit.Layout && this.artboard) {
                const scaleFactor = this._layout.layoutScaleFactor;
                this.artboard.width = width / scaleFactor;
                this.artboard.height = height / scaleFactor;
            }
            this.drawFrame();
        }
    }
    // Returns the animation source, which may be undefined
    get source() {
        return this.src;
    }
    /**
     * Returns the name of the active artboard
     */
    get activeArtboard() {
        return this.artboard ? this.artboard.name : "";
    }
    /**
     * Returns the semantic tree model when semantics are enabled, or null.
     * The overlay and external consumers use this to inspect the
     * current state of the semantic tree.
     */
    get semanticTree() {
        return this._semanticTree;
    }
    /**
     * Returns the accessibility overlay when semantics are enabled, or null.
     * External consumers can use this to inspect the
     * current state of the accessibility overlay for this instance.
     */
    get accessibilityOverlay() {
        return this._accessibilityOverlay;
    }
    // Returns a list of animation names on the chosen artboard
    get animationNames() {
        // If the file's not loaded, we got nothing to return
        if (!this.loaded || !this.artboard) {
            return [];
        }
        const animationNames = [];
        for (let i = 0; i < this.artboard.animationCount(); i++) {
            animationNames.push(this.artboard.animationByIndex(i).name);
        }
        return animationNames;
    }
    /**
     * Returns a list of state machine names from the current artboard
     */
    get stateMachineNames() {
        // If the file's not loaded, we got nothing to return
        if (!this.loaded || !this.artboard) {
            return [];
        }
        const stateMachineNames = [];
        for (let i = 0; i < this.artboard.stateMachineCount(); i++) {
            stateMachineNames.push(this.artboard.stateMachineByIndex(i).name);
        }
        return stateMachineNames;
    }
    /**
     * Returns the inputs for the specified instanced state machine, or an empty
     * list if the name is invalid or the state machine is not instanced. Returns
     * undefined if the file is not loaded yet.
     *
     * @deprecated State machine inputs are deprecated: use data binding
     * properties instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs}
     * for how to migrate.
     * @param name the state machine name
     * @returns the inputs for the named state machine or undefined
     */
    stateMachineInputs(name) {
        warnOnce(DeprecationKeys.stateMachineInputs, stateMachineInputsDeprecationWarning);
        // If the file's not loaded, early out, nothing to pause
        if (!this.loaded) {
            return;
        }
        const stateMachine = this.animator.stateMachines.find((m) => m.name === name);
        return stateMachine?.inputs;
    }
    // Returns the input with the provided name at the given path
    retrieveInputAtPath(name, path) {
        if (!name) {
            console.warn(`No input name provided for path '${path}'`);
            return;
        }
        if (!this.artboard) {
            console.warn(`Tried to access input: '${name}', at path: '${path}', but the Artboard is null`);
            return;
        }
        const input = this.artboard.inputByPath(name, path);
        if (!input) {
            console.warn(`Could not access an input with name: '${name}', at path:'${path}'`);
            return;
        }
        return input;
    }
    /**
     * Set the boolean input with the provided name at the given path with value
     * @deprecated State machine inputs are deprecated: use data binding
     * properties instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs}
     * for how to migrate.
     * @param input the state machine input name
     * @param value the value to set the input to
     * @param path the path the input is located at an artboard level
     */
    setBooleanStateAtPath(inputName, value, path) {
        this.wake();
        warnOnce(DeprecationKeys.stateMachineInputs, stateMachineInputsDeprecationWarning);
        const input = this.retrieveInputAtPath(inputName, path);
        if (!input)
            return;
        if (input.type === StateMachineInputType.Boolean) {
            input.asBool().value = value;
        }
        else {
            console.warn(`Input with name: '${inputName}', at path:'${path}' is not a boolean`);
        }
    }
    /**
     * Set the number input with the provided name at the given path with value
     * @deprecated State machine inputs are deprecated: use data binding
     * properties instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs}
     * for how to migrate.
     * @param input the state machine input name
     * @param value the value to set the input to
     * @param path the path the input is located at an artboard level
     */
    setNumberStateAtPath(inputName, value, path) {
        this.wake();
        warnOnce(DeprecationKeys.stateMachineInputs, stateMachineInputsDeprecationWarning);
        const input = this.retrieveInputAtPath(inputName, path);
        if (!input)
            return;
        if (input.type === StateMachineInputType.Number) {
            input.asNumber().value = value;
        }
        else {
            console.warn(`Input with name: '${inputName}', at path:'${path}' is not a number`);
        }
    }
    /**
     * Fire the trigger with the provided name at the given path
     * @deprecated State machine inputs are deprecated: use data binding
     * properties instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#state-machine-inputs}
     * for how to migrate.
     * @param input the state machine input name
     * @param path the path the input is located at an artboard level
     */
    fireStateAtPath(inputName, path) {
        this.wake();
        warnOnce(DeprecationKeys.stateMachineInputs, stateMachineInputsDeprecationWarning);
        const input = this.retrieveInputAtPath(inputName, path);
        if (!input)
            return;
        if (input.type === StateMachineInputType.Trigger) {
            input.asTrigger().fire();
        }
        else {
            console.warn(`Input with name: '${inputName}', at path:'${path}' is not a trigger`);
        }
    }
    // Returns the TextValueRun object for the provided name at the given path
    retrieveTextAtPath(name, path) {
        if (!name) {
            console.warn(`No text name provided for path '${path}'`);
            return;
        }
        if (!path) {
            console.warn(`No path provided for text '${name}'`);
            return;
        }
        if (!this.artboard) {
            console.warn(`Tried to access text: '${name}', at path: '${path}', but the Artboard is null`);
            return;
        }
        const text = this.artboard.textByPath(name, path);
        if (!text) {
            console.warn(`Could not access text with name: '${name}', at path:'${path}'`);
            return;
        }
        return text;
    }
    /**
     * Retrieves the text value for a specified text run at a given path
     * @param textName The name of the text run
     * @param path The path to the text run within the artboard
     * @returns The text value of the text run, or undefined if not found
     *
     * @example
     * // Get the text value for a text run named "title" at one nested artboard deep
     * const titleText = riveInstance.getTextRunValueAtPath("title", "artboard1");
     *
     * @example
     * // Get the text value for a text run named "subtitle" within a nested group two artboards deep
     * const subtitleText = riveInstance.getTextRunValueAtPath("subtitle", "group/nestedGroup");
     *
     * @remarks
     * If the text run cannot be found at the specified path, a warning will be logged to the console.
     *
     * @deprecated Text run APIs are deprecated: use data binding instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#updating-text-runs-at-runtime}
     * for how to migrate.
     */
    getTextRunValueAtPath(textName, path) {
        warnOnce(DeprecationKeys.textRuns, textRunsDeprecationWarning);
        const run = this.retrieveTextAtPath(textName, path);
        if (!run) {
            console.warn(`Could not get text with name: '${textName}', at path:'${path}'`);
            return;
        }
        return run.text;
    }
    /**
     * Sets the text value for a specified text run at a given path
     * @param textName The name of the text run
     * @param value The new text value to set
     * @param path The path to the text run within the artboard
     * @returns void
     *
     * @example
     * // Set the text value for a text run named "title" at one nested artboard deep
     * riveInstance.setTextRunValueAtPath("title", "New Title", "artboard1");
     *
     * @example
     * // Set the text value for a text run named "subtitle" within a nested group two artboards deep
     * riveInstance.setTextRunValueAtPath("subtitle", "New Subtitle", "group/nestedGroup");
     *
     * @remarks
     * If the text run cannot be found at the specified path, a warning will be logged to the console.
     *
     * @deprecated Text run APIs are deprecated: use data binding instead. See
     * {@link https://rive.app/docs/editor/data-binding/migration-guide#updating-text-runs-at-runtime}
     * for how to migrate.
     */
    setTextRunValueAtPath(textName, value, path) {
        this.wake();
        warnOnce(DeprecationKeys.textRuns, textRunsDeprecationWarning);
        const run = this.retrieveTextAtPath(textName, path);
        if (!run) {
            console.warn(`Could not set text with name: '${textName}', at path:'${path}'`);
            return;
        }
        run.text = value;
    }
    // Returns a list of playing machine names
    get playingStateMachineNames() {
        // If the file's not loaded, we got nothing to return
        if (!this.loaded) {
            return [];
        }
        return this.animator.stateMachines
            .filter((m) => m.playing)
            .map((m) => m.name);
    }
    // Returns a list of playing animation names
    get playingAnimationNames() {
        // If the file's not loaded, we got nothing to return
        if (!this.loaded) {
            return [];
        }
        return this.animator.animations.filter((a) => a.playing).map((a) => a.name);
    }
    // Returns a list of paused animation names
    get pausedAnimationNames() {
        // If the file's not loaded, we got nothing to return
        if (!this.loaded) {
            return [];
        }
        return this.animator.animations
            .filter((a) => !a.playing)
            .map((a) => a.name);
    }
    /**
     *  Returns a list of paused machine names
     * @returns a list of state machine names that are paused
     */
    get pausedStateMachineNames() {
        // If the file's not loaded, we got nothing to return
        if (!this.loaded) {
            return [];
        }
        return this.animator.stateMachines
            .filter((m) => !m.playing)
            .map((m) => m.name);
    }
    /**
     * @returns true if any animation is playing
     */
    get isPlaying() {
        return this.animator.isPlaying;
    }
    /**
     * @returns true if all instanced animations are paused
     */
    get isPaused() {
        return this.animator.isPaused;
    }
    /**
     * @returns true if no animations are playing or paused
     */
    get isStopped() {
        return this.animator?.isStopped ?? true;
    }
    /**
     * @returns the bounds of the current artboard, or undefined if the artboard
     * isn't loaded yet.
     */
    get bounds() {
        return this.artboard ? this.artboard.bounds : undefined;
    }
    /**
     * Subscribe to Rive-generated events
     *
     * Note: subscribing to {@link EventType.RiveEvent},
     * {@link EventType.StateChange}, or {@link EventType.Loop} is deprecated;
     * use data binding instead. See
     * {@link https://rive.app/docs/runtimes/web/rive-events} (Rive Events) and
     * {@link https://rive.app/docs/editor/data-binding/migration-guide} for how
     * to migrate Rive graphics to a data binding workflow instead.
     * @param type the type of event to subscribe to
     * @param callback callback to fire when the event occurs
     */
    on(type, callback) {
        if (type === EventType.RiveEvent) {
            warnOnce(DeprecationKeys.riveEvents, riveEventsDeprecationWarning);
        }
        else if (type === EventType.StateChange) {
            warnOnce(DeprecationKeys.stateChangeEvents, stateChangeEventsDeprecationWarning);
        }
        else if (type === EventType.Loop) {
            warnOnce(DeprecationKeys.loopEvents, loopEventsDeprecationWarning);
        }
        this.eventManager.add({
            type: type,
            callback: callback,
        });
    }
    /**
     * Unsubscribes from a Rive-generated event
     * @param type the type of event to unsubscribe from
     * @param callback the callback to unsubscribe
     */
    off(type, callback) {
        this.eventManager.remove({
            type: type,
            callback: callback,
        });
    }
    /**
     * Unsubscribes from a Rive-generated event
     * @deprecated
     * @param callback the callback to unsubscribe from
     */
    unsubscribe(type, callback) {
        warnOnce(DeprecationKeys.legacyUnsubscribe, "This function is deprecated: please use `off()` instead.");
        this.off(type, callback);
    }
    /**
     * Unsubscribes all Rive listeners from an event type, or everything if no type is
     * given
     * @param type the type of event to unsubscribe from, or all types if
     * undefined
     */
    removeAllRiveEventListeners(type) {
        this.eventManager.removeAll(type);
    }
    /**
     * Unsubscribes all listeners from an event type, or everything if no type is
     * given
     * @deprecated
     * @param type the type of event to unsubscribe from, or all types if
     * undefined
     */
    unsubscribeAll(type) {
        warnOnce(DeprecationKeys.legacyUnsubscribe, "This function is deprecated: please use `removeAllRiveEventListeners()` instead.");
        this.removeAllRiveEventListeners(type);
    }
    /**
     * Stops the rendering loop; this is different from pausing in that it doesn't
     * change the state of any animation. It stops rendering from occurring. This
     * is designed for situations such as when Rive isn't visible.
     *
     * The only way to start rendering again is to call `startRendering`.
     * Animations that are marked as playing will start from the position that
     * they would have been at if rendering had not been stopped.
     */
    stopRendering() {
        this._explicitlyStoppedRendering = true;
        if (this.loaded && this.frameRequestId) {
            if (this.runtime.cancelAnimationFrame) {
                this.runtime.cancelAnimationFrame(this.frameRequestId);
            }
            else {
                cancelAnimationFrame(this.frameRequestId);
            }
            this.frameRequestId = null;
        }
    }
    /**
     * Starts the rendering loop if it has been previously stopped. If the
     * renderer is already active, then this will have zero effect.
     */
    startRendering() {
        this._explicitlyStoppedRendering = false;
        this.drawFrame();
    }
    /**
     * True while `enableSettling` has stopped the render loop because every
     * playing state machine has nothing left to animate. Not set by `pause()`
     * or `stopRendering()`.
     */
    get isSettled() {
        return this.isInSettledInstances && !!this.animator?.isPlaying;
    }
    get isInSettledInstances() {
        return settledInstances.has(this);
    }
    addToSettledInstances() {
        settledInstances.add(this);
    }
    removeFromSettledInstances() {
        settledInstances.delete(this);
    }
    // A paused or stopped loop isn't settled: wakes leave it alone until play()
    // starts rendering again, as they do when settling is off.
    removeFromSettledInstancesIfNotPlaying() {
        if (!this.animator?.isPlaying) {
            this.removeFromSettledInstances();
        }
    }
    /** Whether the loop needs another frame: always, unless settled with no gamepad to poll. */
    get needsNextFrame() {
        return (!this.isInSettledInstances ||
            (!!this.animator?.isPlaying && !!this._gamepadInteractions?.isPolling));
    }
    /** The state machine that receives gamepad input. */
    get gamepadStateMachine() {
        return this.animator.stateMachines.find((sm) => sm.playing);
    }
    /** Records a change, and restarts the loop if it stopped because it settled. */
    wake() {
        this._wakeGeneration++;
        if (!this.isInSettledInstances) {
            return;
        }
        this.removeFromSettledInstances();
        if (!this._explicitlyStoppedRendering) {
            this.scheduleRendering();
        }
    }
    /**
     * @experimental
     *
     * Starts a WebXR session showing this instance's file in the headset. Needs
     * `xr: true` at construction and must be called from a user gesture such as
     * a click. Rejects when the page, browser or device cannot start one.
     * The session paces the drawing until `exitXR`, whatever `stopRendering`
     * said, since a headset with no new frames shows the wearer nothing.
     *
     * `mode` overrides what the file's scripts asked for: `"vr"` shows only
     * the file, `"room"` the real room behind it. With neither, a headset
     * shows the room where it can and a phone or tablet stays in VR, so its
     * camera never starts unasked. A browser that refuses the room gets VR,
     * and the file's scripts read which from `XRViews.blendMode`.
     */
    async enterXR(mode) {
        const session = this.riveFile?.xrSession ?? null;
        const renderer = this.renderer;
        if (!this.xr || !this.loaded || !renderer || session === null) {
            throw new _xr__WEBPACK_IMPORTED_MODULE_1__.XRUnavailableError("Rive: enterXR needs `xr: true` on a loaded instance of a webgl2 or webgpu package.");
        }
        if (this.inXR) {
            return;
        }
        const driver = new _xr_driver__WEBPACK_IMPORTED_MODULE_2__.XRDriver(this.canvas, renderer, session, (pointer) => this.pointInXR(pointer), (time, changed, resumed) => {
            if (resumed) {
                // The frames that went missing are not time the scene lived.
                this.lastRenderTime = 0;
            }
            this._xrSessionChanged = this._xrSessionChanged || changed;
            this.draw(time);
            this.runtime?.resolveAnimationFrame();
        }, () => {
            this.pointInXR(null);
            this._xrDriver = null;
            // The scripts hear of the end on the page's next frame.
            this._xrSessionChanged = true;
            if (!this._explicitlyStoppedRendering && !this.destroyed) {
                this.drawFrame();
            }
        });
        await driver.enter(mode);
        // The instance may have been cleaned up or loaded anew while the
        // browser asked the wearer.
        if (this.destroyed || this.renderer !== renderer || this.riveFile?.xrSession !== session) {
            driver.stop(false);
            throw new _xr__WEBPACK_IMPORTED_MODULE_1__.XRUnavailableError("Rive: the instance changed while entering XR.");
        }
        this._xrDriver = driver;
        // The session paces the frames now.
        if (this.frameRequestId) {
            (this.runtime.cancelAnimationFrame ?? cancelAnimationFrame)(this.frameRequestId);
            this.frameRequestId = null;
        }
    }
    // Before the renderer or the file's session goes: the session's frames
    // must not reach either again.
    stopXR() {
        if (this._xrDriver !== null) {
            this.pointInXR(null);
            this._xrDriver.stop(true);
            this._xrDriver = null;
        }
    }
    // In a session the canvas is not on show and hears no pointer, so what
    // the wearer points at on the panel is played to it as a mouse.
    pointInXR(pointer) {
        const canvas = this.canvas;
        const was = this._xrPointer;
        if (typeof canvas.getBoundingClientRect !== "function") {
            return;
        }
        const rect = canvas.getBoundingClientRect();
        // A hidden canvas has no place to point at.
        if (rect.width === 0 || rect.height === 0) {
            return;
        }
        const fire = (type, at) => canvas.dispatchEvent(new MouseEvent(type, {
            clientX: rect.left + at.x * rect.width,
            clientY: rect.top + at.y * rect.height,
            button: 0,
            bubbles: true,
        }));
        if (pointer === null) {
            if (was !== null) {
                if (was.pressed) {
                    fire("mouseup", was);
                }
                fire("mouseout", was);
            }
        }
        else {
            if (was === null) {
                fire("mouseover", pointer);
            }
            fire("mousemove", pointer);
            if (pointer.pressed !== (was?.pressed ?? false)) {
                fire(pointer.pressed ? "mousedown" : "mouseup", pointer);
            }
        }
        this._xrPointer = pointer;
    }
    /**
     * @experimental
     *
     * The mode `enterXR(mode)` would ask the browser for now, or null where
     * it has no immersive session or the instance was not made with
     * `xr: true`. For labeling the button that starts one.
     */
    async xrMode(mode) {
        const session = this.xr ? (this.riveFile?.xrSession ?? null) : null;
        return session === null ? null : (0,_xr_driver__WEBPACK_IMPORTED_MODULE_2__.xrModeFor)(session, mode);
    }
    /** @experimental Ends the WebXR session `enterXR` started, if one runs. */
    exitXR() {
        this._xrDriver?.exit();
    }
    /** @experimental Whether a WebXR session started by `enterXR` is running. */
    get inXR() {
        return this._xrDriver !== null;
    }
    scheduleRendering() {
        if (this.inXR) {
            return;
        }
        if (this.loaded && this.artboard && !this.frameRequestId) {
            if (this.runtime.requestAnimationFrame) {
                this.frameRequestId = this.runtime.requestAnimationFrame(this._boundDraw, this.renderer?.replaysOnWorker?.() === true);
            }
            else {
                this.frameRequestId = requestAnimationFrame(this._boundDraw);
            }
        }
    }
    /**
     * Called when document.visibilitychange fires (tab change, window minimize, etc.).
     * Cancels the rAF loop on hide and resets the time reference so that no accumulated time is
     * applied to state machines when the tab becomes visible again. This prevents state machine
     * advances with large time deltas when rAF starts up again.
     */
    _onPageVisibilityChange() {
        if (document.hidden) {
            if (this.frameRequestId !== null) {
                if (this.runtime?.cancelAnimationFrame) {
                    this.runtime.cancelAnimationFrame(this.frameRequestId);
                }
                else {
                    cancelAnimationFrame(this.frameRequestId);
                }
                this.frameRequestId = null;
            }
            // Reset so the first resumed frame starts with elapsedTime === 0.
            this.lastRenderTime = 0;
        }
        else if (!this._explicitlyStoppedRendering &&
            ((this.animator?.isPlaying && this.needsNextFrame) || this._needsFrames())) {
            this.scheduleRendering();
        }
    }
    /**
     * Enables frames-per-second (FPS) reporting for the runtime
     * If no callback is provided, Rive will append a fixed-position div at the top-right corner of
     * the page with the FPS reading
     * @param fpsCallback - Callback from the runtime during the RAF loop that supplies the FPS value
     */
    enableFPSCounter(fpsCallback) {
        this.runtime.enableFPSCounter(fpsCallback);
    }
    /**
     * Disables frames-per-second (FPS) reporting for the runtime
     */
    disableFPSCounter() {
        this.runtime.disableFPSCounter();
    }
    /**
     * Returns the contents of a Rive file: the artboards, animations, and state machines
     */
    get contents() {
        if (!this.loaded) {
            return undefined;
        }
        const riveContents = {
            artboards: [],
        };
        for (let i = 0; i < this.file.artboardCount(); i++) {
            const artboard = this.file.artboardByIndex(i);
            const artboardContents = {
                name: artboard.name,
                animations: [],
                stateMachines: [],
            };
            for (let j = 0; j < artboard.animationCount(); j++) {
                const animation = artboard.animationByIndex(j);
                artboardContents.animations.push(animation.name);
            }
            for (let k = 0; k < artboard.stateMachineCount(); k++) {
                const stateMachine = artboard.stateMachineByIndex(k);
                const name = stateMachine.name;
                const instance = new this.runtime.StateMachineInstance(stateMachine, artboard);
                const inputContents = [];
                for (let l = 0; l < instance.inputCount(); l++) {
                    const input = instance.input(l);
                    inputContents.push({ name: input.name, type: input.type });
                }
                artboardContents.stateMachines.push({
                    name: name,
                    inputs: inputContents,
                });
            }
            riveContents.artboards.push(artboardContents);
        }
        return riveContents;
    }
    /**
     * Getter / Setter for the volume of the artboard
     */
    get volume() {
        if (this.artboard && this.artboard.volume !== this._volume) {
            this._volume = this.artboard.volume;
        }
        return this._volume;
    }
    set volume(value) {
        this._volume = value;
        if (this.artboard) {
            this.artboard.volume = value * audioManager.systemVolume;
        }
    }
    /**
     * The width of the artboard.
     *
     * This will return 0 if the artboard is not loaded yet and a custom
     * width has not been set.
     *
     * Do not set this value manually when using {@link resizeDrawingSurfaceToCanvas}
     * with a {@link Layout.fit} of {@link Fit.Layout}, as the artboard width is
     * automatically set.
     */
    get artboardWidth() {
        if (this.artboard) {
            return this.artboard.width;
        }
        return this._artboardWidth ?? 0;
    }
    set artboardWidth(value) {
        this.wake();
        this._artboardWidth = value;
        if (this.artboard) {
            this.artboard.width = value;
        }
    }
    /**
     * The height of the artboard.
     *
     * This will return 0 if the artboard is not loaded yet and a custom
     * height has not been set.
     *
     * Do not set this value manually when using {@link resizeDrawingSurfaceToCanvas}
     * with a {@link Layout.fit} of {@link Fit.Layout}, as the artboard height is
     * automatically set.
     */
    get artboardHeight() {
        if (this.artboard) {
            return this.artboard.height;
        }
        return this._artboardHeight ?? 0;
    }
    set artboardHeight(value) {
        this.wake();
        this._artboardHeight = value;
        if (this.artboard) {
            this.artboard.height = value;
        }
    }
    /**
     * Reset the artboard size to its original values.
     */
    resetArtboardSize() {
        this.wake();
        if (this.artboard) {
            this.artboard.resetArtboardSize();
            this._artboardWidth = this.artboard.width;
            this._artboardHeight = this.artboard.height;
        }
        else {
            // If the artboard isn't loaded, we need to reset the custom width and height
            this._artboardWidth = undefined;
            this._artboardHeight = undefined;
        }
    }
    /**
     * The device pixel ratio used in rendering and canvas/artboard resizing.
     *
     * This value will be overidden by the device pixel ratio used in
     * {@link resizeDrawingSurfaceToCanvas}. If you use that method, do not set this value.
     */
    get devicePixelRatioUsed() {
        return this._devicePixelRatioUsed;
    }
    set devicePixelRatioUsed(value) {
        this.wake();
        if (value !== this._devicePixelRatioUsed) {
            this._overlayTransformDirty = true;
        }
        this._devicePixelRatioUsed = value;
        this.reportDisplayScale();
    }
    /**
     * @experimental (WebGL2 and WebGPU) Whether inkbleed antialiasing is in effect. Can only be
     * turned on if `enableInkbleed: true` was passed at construction.
     */
    get inkbleed() {
        return this._inkbleedCapable && this._inkbleed;
    }
    set inkbleed(value) {
        if (!this._inkbleedCapable) {
            if (value && !Rive.inkbleedNotCapableWarned) {
                Rive.inkbleedNotCapableWarned = true;
                console.warn("Rive: `inkbleed` can't be enabled on this instance. It needs `enableInkbleed: true` at construction, on @rive-app/webgl2 without `useOffscreenRenderer`.");
            }
            return;
        }
        this._inkbleed = value;
        if (this.renderer) {
            this.applyInkbleed();
        }
        this._needsRedraw = true;
        this.drawFrame();
    }
    applyInkbleed() {
        const enabled = this._inkbleed;
        const setInkbleed = this.renderer.setInkbleed;
        const supported = typeof setInkbleed === "function"
            ? setInkbleed.call(this.renderer, enabled)
            : !enabled;
        if (!supported) {
            this._inkbleedCapable = false;
            if (!Rive.inkbleedUnsupportedWarned) {
                Rive.inkbleedUnsupportedWarned = true;
                console.warn("Rive: `inkbleed` is not supported by this renderer (it needs @rive-app/webgl2 without `useOffscreenRenderer`, and a canvas context with depth and stencil). Rendering without it.");
            }
        }
    }
    reportDisplayScale() {
        if (this.artboard) {
            this.artboard.displayScale =
                this.canvasPixelRatio * this._layout.layoutScaleFactor;
        }
    }
    /**
     * Sets the main view model instance and applies it (rebinds). Equivalent to
     * `setViewModelInstance(vmi)` followed by `bind()`.
     */
    bindViewModelInstance(viewModelInstance) {
        this.wake();
        if (!viewModelInstance) {
            return;
        }
        this.setViewModelInstance(viewModelInstance);
        this.bind();
    }
    /**
     * Sets the main view model instance in the data context WITHOUT rebinding.
     * Call {@link bind} to apply. Use this with {@link setGlobalViewModelInstance}
     * to batch multiple changes into a single rebind.
     */
    setViewModelInstance(viewModelInstance) {
        this.wake();
        const runtimeInstance = viewModelInstance?.runtimeInstance;
        if (!this.artboard ||
            this.destroyed ||
            !viewModelInstance ||
            !runtimeInstance) {
            return;
        }
        this.holdViewModelInstance(viewModelInstance, this._viewModelInstance);
        this._viewModelInstance = viewModelInstance;
        if (this.animator.stateMachines.length > 0) {
            this.animator.stateMachines.forEach((stateMachine) => stateMachine.instance.setViewModelInstance(runtimeInstance));
        }
        else {
            this.artboard.setViewModelInstance(runtimeInstance);
        }
    }
    /** Takes a reference to `next` in place of `previous`; with settling on, writes to `next` wake this instance. */
    holdViewModelInstance(next, previous) {
        next.internalIncrementReferenceCount();
        this.releaseViewModelInstance(previous);
        if (this._enableSettling) {
            next.internalAddWakeCallback(this._wakeFromViewModel);
        }
    }
    releaseViewModelInstance(instance) {
        instance?.internalRemoveWakeCallback(this._wakeFromViewModel);
        instance?.cleanup();
    }
    /**
     * Applies any pending `set*` view model instance changes by rebinding the
     * data binds once.
     * Implicitly creates and binds any view models that have not been set.
     */
    bind() {
        this.wake();
        if (!this.artboard || this.destroyed) {
            return;
        }
        if (this.animator.stateMachines.length > 0) {
            this.animator.stateMachines.forEach((stateMachine) => stateMachine.instance.bind());
        }
        else {
            this.artboard.bind();
        }
    }
    get viewModelInstance() {
        return this._viewModelInstance;
    }
    /**
     * Sets (or replaces) the global view model instance for the given global view
     * model name in the data context WITHOUT rebinding. The main instance and any
     * other globals keep their order. Call {@link bind} to apply — batch several
     * `set*` calls then a single `bind()` to avoid rebinding per set.
     * @param name - the name of the global view model
     * @param viewModelInstance - the instance to set for that global
     * @returns whether the instance was set (false if `name` does not match a
     * global view model in the file)
     */
    setGlobalViewModelInstance(name, viewModelInstance) {
        this.wake();
        const runtimeInstance = viewModelInstance?.runtimeInstance;
        if (!this.artboard || this.destroyed || !runtimeInstance) {
            return false;
        }
        let bound = false;
        if (this.animator.stateMachines.length > 0) {
            this.animator.stateMachines.forEach((stateMachine) => {
                if (stateMachine.instance.setGlobalViewModelInstance(name, runtimeInstance)) {
                    bound = true;
                }
            });
        }
        else {
            bound = this.artboard.setGlobalViewModelInstance(name, runtimeInstance);
        }
        if (bound) {
            this.holdViewModelInstance(viewModelInstance, this._globalViewModelInstances.get(name));
            this._globalViewModelInstances.set(name, viewModelInstance);
        }
        return bound;
    }
    /**
     * @param name - the name of the global view model
     * @returns the global view model instance bound under the given name — the
     * instance set via {@link setGlobalViewModelInstance} or one created by
     * auto-bind — or null if none has been set/created for that name (globals are
     * not auto-created; the getter never creates one).
     */
    globalViewModelInstance(name) {
        const cached = this._globalViewModelInstances.get(name);
        if (cached) {
            return cached;
        }
        if (!this.artboard || this.destroyed) {
            return null;
        }
        // State machines share the artboard's data context; query the first one
        // when present (mirroring how the setter routes), otherwise the artboard.
        // This is a pure read — it returns null unless an instance was set/bound.
        const runtimeInstance = this.animator.stateMachines.length > 0
            ? this.animator.stateMachines[0].instance.globalViewModelInstance(name)
            : this.artboard.globalViewModelInstance(name);
        if (runtimeInstance === null) {
            return null;
        }
        const viewModelInstance = new ViewModelInstance(runtimeInstance, null);
        (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, runtimeInstance);
        this.holdViewModelInstance(viewModelInstance, undefined);
        this._globalViewModelInstances.set(name, viewModelInstance);
        return viewModelInstance;
    }
    /**
     * @returns the names of the file's global view models, in file order. Use
     * these with {@link setGlobalViewModelInstance} / {@link globalViewModelInstance}.
     */
    globalViewModelNames() {
        return this.file?.globalViewModelNames() ?? [];
    }
    viewModelByIndex(index) {
        const viewModel = this.file.viewModelByIndex(index);
        if (viewModel !== null) {
            return new ViewModel(viewModel);
        }
        return null;
    }
    viewModelByName(name) {
        return this.riveFile?.viewModelByName(name);
    }
    enums() {
        if (this._dataEnums === null) {
            const dataEnums = this.file.enums();
            this._dataEnums = dataEnums.map((dataEnum) => {
                return new DataEnum(dataEnum);
            });
        }
        return this._dataEnums;
    }
    defaultViewModel() {
        if (this.artboard) {
            const viewModel = this.file.defaultArtboardViewModel(this.artboard);
            if (viewModel) {
                return new ViewModel(viewModel);
            }
        }
        return null;
    }
    /**
     * @deprecated This function is deprecated. For better stability and memory management
     * use `getBindableArtboard()` instead.
     * @param {string} name - The name of the artboard.
     * @returns {Artboard} The artboard to bind to.
     */
    getArtboard(name) {
        return this.riveFile?.getArtboard(name) ?? null;
    }
    getBindableArtboard(name) {
        return this.riveFile?.getBindableArtboard(name) ?? null;
    }
    getDefaultBindableArtboard() {
        return this.riveFile?.getDefaultBindableArtboard() ?? null;
    }
    /**
     * Clear focus applicable to active state machines with focus nodes. Useful if users want to
     * reset focus state and behavior within the Rive graphic at any point (i.e. blurring off the canvas)
     */
    clearFocus() {
        const playingStateMachines = this.animator.stateMachines.filter((sm) => sm.playing && sm.hasFocusNodes);
        playingStateMachines.forEach((sm) => sm.clearFocus());
    }
}
Rive.inkbleedUnsupportedWarned = false;
Rive.replayContextLostWarned = false;
Rive.inkbleedNotCapableWarned = false;
// Error message for missing source or buffer
Rive.missingErrorMessage = "Rive source file or data buffer required";
// Error message for removed rive file
Rive.cleanupErrorMessage = "Attempt to use file after calling cleanup.";
// Asset changes have no owning instance, so they wake every settled one;
// a frame running now sees assetGeneration move.
Rive.wakeSettledInstances = () => {
    assetGeneration++;
    // Waking removes the instance from the set.
    Array.from(settledInstances).forEach((rive) => rive.wake());
};
// performance.now() at the current rAF batch's start; first frames seed from it.
Rive.batchStart = { time: -1, now: 0 };
var DataType;
(function (DataType) {
    DataType["none"] = "none";
    DataType["string"] = "string";
    DataType["number"] = "number";
    DataType["boolean"] = "boolean";
    DataType["color"] = "color";
    DataType["list"] = "list";
    DataType["enumType"] = "enumType";
    DataType["trigger"] = "trigger";
    DataType["viewModel"] = "viewModel";
    DataType["integer"] = "integer";
    DataType["listIndex"] = "listIndex";
    DataType["image"] = "image";
    DataType["artboard"] = "artboard";
})(DataType || (DataType = {}));
class ViewModel {
    constructor(viewModel) {
        this._viewModel = viewModel;
    }
    get instanceCount() {
        return this._viewModel.instanceCount;
    }
    get name() {
        return this._viewModel.name;
    }
    instanceByIndex(index) {
        const instance = this._viewModel.instanceByIndex(index);
        if (instance !== null) {
            const viewModelInstance = new ViewModelInstance(instance, null);
            (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, instance);
            return viewModelInstance;
        }
        return null;
    }
    instanceByName(name) {
        const instance = this._viewModel.instanceByName(name);
        if (instance !== null) {
            const viewModelInstance = new ViewModelInstance(instance, null);
            (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, instance);
            return viewModelInstance;
        }
        return null;
    }
    defaultInstance() {
        const runtimeInstance = this._viewModel.defaultInstance();
        if (runtimeInstance !== null) {
            const viewModelInstance = new ViewModelInstance(runtimeInstance, null);
            (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, runtimeInstance);
            return viewModelInstance;
        }
        return null;
    }
    instance() {
        const runtimeInstance = this._viewModel.instance();
        if (runtimeInstance !== null) {
            const viewModelInstance = new ViewModelInstance(runtimeInstance, null);
            (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, runtimeInstance);
            return viewModelInstance;
        }
        return null;
    }
    get properties() {
        return this._viewModel.getProperties();
    }
    get instanceNames() {
        return this._viewModel.getInstanceNames();
    }
}
class DataEnum {
    constructor(dataEnum) {
        this._dataEnum = dataEnum;
    }
    get name() {
        return this._dataEnum.name;
    }
    get values() {
        return this._dataEnum.values;
    }
}
var PropertyType;
(function (PropertyType) {
    PropertyType["Number"] = "number";
    PropertyType["String"] = "string";
    PropertyType["Boolean"] = "boolean";
    PropertyType["Color"] = "color";
    PropertyType["Trigger"] = "trigger";
    PropertyType["Enum"] = "enum";
    PropertyType["List"] = "list";
    PropertyType["Image"] = "image";
    PropertyType["Font"] = "font";
    PropertyType["Artboard"] = "artboard";
})(PropertyType || (PropertyType = {}));
class ViewModelInstance {
    constructor(runtimeInstance, parent) {
        this._parents = [];
        this._children = [];
        this._viewModelInstances = new Map();
        this._propertiesWithCallbacks = [];
        this._referenceCount = 0;
        // One per Rive instance this is bound to as its main or a global instance,
        // with how many of that instance's slots hold this.
        this._wakeCallbacks = null;
        this.selfUnref = false;
        this._runtimeInstance = runtimeInstance;
        if (parent !== null) {
            this._parents.push(parent);
        }
    }
    get runtimeInstance() {
        return this._runtimeInstance;
    }
    get nativeInstance() {
        return this._runtimeInstance;
    }
    handleCallbacks() {
        if (this._propertiesWithCallbacks.length !== 0) {
            this._propertiesWithCallbacks.forEach((property) => {
                property.handleCallbacks();
            });
            this._propertiesWithCallbacks.forEach((property) => {
                property.clearChanges();
            });
        }
        this._children.forEach((child) => child.handleCallbacks());
    }
    /*
     * method for internal use, it shouldn't be called externally
     */
    internalAddWakeCallback(callback) {
        if (!this._wakeCallbacks) {
            this._wakeCallbacks = new Map();
        }
        this._wakeCallbacks.set(callback, (this._wakeCallbacks.get(callback) ?? 0) + 1);
    }
    /*
     * method for internal use, it shouldn't be called externally
     */
    internalRemoveWakeCallback(callback) {
        const count = this._wakeCallbacks?.get(callback);
        if (count === undefined) {
            return;
        }
        if (count > 1) {
            this._wakeCallbacks.set(callback, count - 1);
        }
        else {
            this._wakeCallbacks.delete(callback);
        }
    }
    /*
     * method for internal use, it shouldn't be called externally.
     * Wakes every Rive instance this is bound to, directly or through any parent.
     */
    internalWake() {
        // Only an instance with settling on has anything to wake, including one
        // mid-frame that hasn't settled yet.
        if (settlingEnabledInstanceCount > 0) {
            this.wakeOwners(new Set());
        }
    }
    wakeOwners(visited) {
        if (visited.has(this)) {
            return;
        }
        visited.add(this);
        this._wakeCallbacks?.forEach((_count, callback) => callback());
        // Walks the parent chain and wakes all Rive instance owners of that instance
        this._parents.forEach((parent) => parent.wakeOwners(visited));
    }
    addParent(parent) {
        if (!this._parents.includes(parent)) {
            this._parents.push(parent);
            if (this._propertiesWithCallbacks.length > 0 ||
                this._children.length > 0) {
                parent.addToViewModelCallbacks(this);
            }
        }
    }
    removeParent(parent) {
        const index = this._parents.indexOf(parent);
        if (index !== -1) {
            const parent = this._parents[index];
            parent.removeFromViewModelCallbacks(this);
            this._parents.splice(index, 1);
        }
    }
    /*
     * method for internal use, it shouldn't be called externally
     */
    addToPropertyCallbacks(property) {
        if (!this._propertiesWithCallbacks.includes(property)) {
            this._propertiesWithCallbacks.push(property);
            if (this._propertiesWithCallbacks.length > 0) {
                this._parents.forEach((parent) => {
                    parent.addToViewModelCallbacks(this);
                });
            }
        }
    }
    /*
     * method for internal use, it shouldn't be called externally
     */
    removeFromPropertyCallbacks(property) {
        if (this._propertiesWithCallbacks.includes(property)) {
            this._propertiesWithCallbacks = this._propertiesWithCallbacks.filter((prop) => prop !== property);
            if (this._children.length === 0 &&
                this._propertiesWithCallbacks.length === 0) {
                this._parents.forEach((parent) => {
                    parent.removeFromViewModelCallbacks(this);
                });
            }
        }
    }
    /*
     * method for internal use, it shouldn't be called externally
     */
    addToViewModelCallbacks(instance) {
        if (!this._children.includes(instance)) {
            this._children.push(instance);
            this._parents.forEach((parent) => {
                parent.addToViewModelCallbacks(this);
            });
        }
    }
    /*
     * method for internal use, it shouldn't be called externally
     */
    removeFromViewModelCallbacks(instance) {
        if (this._children.includes(instance)) {
            this._children = this._children.filter((child) => child !== instance);
            if (this._children.length === 0 &&
                this._propertiesWithCallbacks.length === 0) {
                this._parents.forEach((parent) => {
                    parent.removeFromViewModelCallbacks(this);
                });
            }
        }
    }
    clearCallbacks() {
        this._propertiesWithCallbacks.forEach((property) => {
            property.clearCallbacks();
        });
    }
    propertyFromPath(path, type) {
        const pathSegments = path.split("/");
        return this.propertyFromPathSegments(pathSegments, 0, type);
    }
    viewModelFromPathSegments(pathSegments, index) {
        const viewModelInstance = this.internalViewModelInstance(pathSegments[index]);
        if (viewModelInstance !== null) {
            if (index == pathSegments.length - 1) {
                return viewModelInstance;
            }
            else {
                return viewModelInstance.viewModelFromPathSegments(pathSegments, index++);
            }
        }
        return null;
    }
    propertyFromPathSegments(pathSegments, index, type) {
        if (index < pathSegments.length - 1) {
            const viewModelInstance = this.internalViewModelInstance(pathSegments[index]);
            if (viewModelInstance !== null) {
                return viewModelInstance.propertyFromPathSegments(pathSegments, index + 1, type);
            }
            else {
                return null;
            }
        }
        let instance = null;
        switch (type) {
            case PropertyType.Number:
                instance = this._runtimeInstance?.number(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceNumber(instance, this);
                }
                break;
            case PropertyType.String:
                instance = this._runtimeInstance?.string(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceString(instance, this);
                }
                break;
            case PropertyType.Boolean:
                instance = this._runtimeInstance?.boolean(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceBoolean(instance, this);
                }
                break;
            case PropertyType.Color:
                instance = this._runtimeInstance?.color(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceColor(instance, this);
                }
                break;
            case PropertyType.Trigger:
                instance = this._runtimeInstance?.trigger(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceTrigger(instance, this);
                }
                break;
            case PropertyType.Enum:
                instance = this._runtimeInstance?.enum(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceEnum(instance, this);
                }
                break;
            case PropertyType.List:
                instance = this._runtimeInstance?.list(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceList(instance, this);
                }
                break;
            case PropertyType.Image:
                instance = this._runtimeInstance?.image(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceAssetImage(instance, this);
                }
                break;
            case PropertyType.Font:
                instance = this._runtimeInstance?.font(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceAssetFont(instance, this);
                }
                break;
            case PropertyType.Artboard:
                instance = this._runtimeInstance?.artboard(pathSegments[index]) ?? null;
                if (instance !== null) {
                    return new ViewModelInstanceArtboard(instance, this);
                }
                break;
        }
        return null;
    }
    internalViewModelInstance(name) {
        if (this._viewModelInstances.has(name)) {
            return this._viewModelInstances.get(name);
        }
        const viewModelRuntimeInstance = this._runtimeInstance?.viewModel(name);
        if (viewModelRuntimeInstance !== null) {
            const viewModelInstance = new ViewModelInstance(viewModelRuntimeInstance, this);
            (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, viewModelRuntimeInstance);
            viewModelInstance.internalIncrementReferenceCount();
            this._viewModelInstances.set(name, viewModelInstance);
            return viewModelInstance;
        }
        return null;
    }
    /**
     * method to access a property instance of type number belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the number property
     */
    number(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Number);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a property instance of type string belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the string property
     */
    string(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.String);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a property instance of type boolean belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the boolean property
     */
    boolean(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Boolean);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a property instance of type color belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the ttrigger property
     */
    color(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Color);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a property instance of type trigger belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the trigger property
     */
    trigger(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Trigger);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a property instance of type enum belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the enum property
     */
    enum(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Enum);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a property instance of type list belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the list property
     */
    list(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.List);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a view model property instance belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the image property
     */
    image(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Image);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a view model property instance belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the font property
     */
    font(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Font);
        return viewmodelInstanceValue;
    }
    /**
     * method to access an artboard property instance belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the image property
     */
    artboard(path) {
        const viewmodelInstanceValue = this.propertyFromPath(path, PropertyType.Artboard);
        return viewmodelInstanceValue;
    }
    /**
     * method to access a view model property instance belonging
     * to the view model instance or to a nested view model instance
     * @param path - path to the view model property
     */
    viewModel(path) {
        const pathSegments = path.split("/");
        const parentViewModelInstance = pathSegments.length > 1
            ? this.viewModelFromPathSegments(pathSegments.slice(0, pathSegments.length - 1), 0)
            : this;
        if (parentViewModelInstance != null) {
            return parentViewModelInstance.internalViewModelInstance(pathSegments[pathSegments.length - 1]);
        }
        return null;
    }
    internalReplaceViewModel(name, value) {
        if (value.runtimeInstance !== null) {
            const result = this._runtimeInstance?.replaceViewModel(name, value.runtimeInstance) ||
                false;
            if (result) {
                value.internalIncrementReferenceCount();
                const oldInstance = this.internalViewModelInstance(name);
                if (oldInstance !== null) {
                    oldInstance.removeParent(this);
                    if (this._children.includes(oldInstance)) {
                        this._children = this._children.filter((child) => child !== oldInstance);
                    }
                    oldInstance.cleanup();
                }
                this._viewModelInstances.set(name, value);
                value.addParent(this);
            }
            return result;
        }
        return false;
    }
    /**
     * method to replace a view model property with another view model value
     * @param path - path to the view model property
     * @param value - view model that will replace the original
     */
    replaceViewModel(path, value) {
        this.internalWake();
        const pathSegments = path.split("/");
        const viewModelInstance = pathSegments.length > 1
            ? this.viewModelFromPathSegments(pathSegments.slice(0, pathSegments.length - 1), 0)
            : this;
        return (viewModelInstance?.internalReplaceViewModel(pathSegments[pathSegments.length - 1], value) ?? false);
    }
    /*
     * method to add one to the reference counter of the instance.
     * Use if the file owning the reference is destroyed but the instance needs to stay around
     */
    incrementReferenceCount() {
        this._referenceCount++;
        this._runtimeInstance?.incrementReferenceCount();
    }
    /*
     * method to subtract one to the reference counter of the instance.
     * Use if incrementReferenceCount has been called
     */
    decrementReferenceCount() {
        this._referenceCount--;
        this._runtimeInstance?.decrementReferenceCount();
    }
    get properties() {
        return (this._runtimeInstance?.getProperties().map((prop) => ({ ...prop })) || []);
    }
    /**
     * Get the name of the ViewModel definition this instance was created from.
     */
    get viewModelName() {
        return this._runtimeInstance?.getViewModelName() ?? "";
    }
    internalIncrementReferenceCount() {
        this._referenceCount++;
    }
    cleanup() {
        this._referenceCount--;
        if (this._referenceCount <= 0) {
            if (this.selfUnref) {
                this._runtimeInstance?.unref();
            }
            this._runtimeInstance = null;
            this.clearCallbacks();
            this._propertiesWithCallbacks = [];
            this._viewModelInstances.forEach((value) => {
                value.cleanup();
            });
            this._viewModelInstances.clear();
            const children = [...this._children];
            this._children.length = 0;
            const parents = [...this._parents];
            this._parents.length = 0;
            children.forEach((child) => {
                child.removeParent(this);
            });
            parents.forEach((parent) => {
                parent.removeFromViewModelCallbacks(this);
            });
        }
    }
}
class ViewModelInstanceValue {
    constructor(instance, parent) {
        this.callbacks = [];
        this._viewModelInstanceValue = instance;
        this._parentViewModel = parent;
    }
    on(callback) {
        // Since we don't clean the changed flag for properties that don't have listeners,
        // we clean it the first time we add a listener to it
        if (this.callbacks.length === 0) {
            this._viewModelInstanceValue.clearChanges();
        }
        if (!this.callbacks.includes(callback)) {
            this.callbacks.push(callback);
            this._parentViewModel.addToPropertyCallbacks(this);
        }
    }
    off(callback) {
        if (!callback) {
            this.callbacks.length = 0;
        }
        else {
            this.callbacks = this.callbacks.filter((cb) => cb !== callback);
        }
        if (this.callbacks.length === 0) {
            this._parentViewModel.removeFromPropertyCallbacks(this);
        }
    }
    internalHandleCallback(callback) { }
    /** Wakes every Rive instance the owning view model instance is bound to. */
    wakeOwners() {
        this._parentViewModel.internalWake();
    }
    handleCallbacks() {
        if (this._viewModelInstanceValue.hasChanged) {
            this.callbacks.forEach((callback) => {
                this.internalHandleCallback(callback);
            });
        }
    }
    clearChanges() {
        this._viewModelInstanceValue.clearChanges();
    }
    clearCallbacks() {
        this.callbacks.length = 0;
    }
    get name() {
        return this._viewModelInstanceValue.name;
    }
}
class ViewModelInstanceString extends ViewModelInstanceValue {
    constructor(instance, parent) {
        super(instance, parent);
    }
    get value() {
        return this._viewModelInstanceValue.value;
    }
    set value(val) {
        this.wakeOwners();
        this._viewModelInstanceValue.value = val;
    }
    internalHandleCallback(callback) {
        callback(this.value);
    }
}
class ViewModelInstanceNumber extends ViewModelInstanceValue {
    constructor(instance, parent) {
        super(instance, parent);
    }
    get value() {
        return this._viewModelInstanceValue.value;
    }
    set value(val) {
        this.wakeOwners();
        this._viewModelInstanceValue.value = val;
    }
    internalHandleCallback(callback) {
        callback(this.value);
    }
}
class ViewModelInstanceBoolean extends ViewModelInstanceValue {
    constructor(instance, parent) {
        super(instance, parent);
    }
    get value() {
        return this._viewModelInstanceValue.value;
    }
    set value(val) {
        this.wakeOwners();
        this._viewModelInstanceValue.value = val;
    }
    internalHandleCallback(callback) {
        callback(this.value);
    }
}
class ViewModelInstanceTrigger extends ViewModelInstanceValue {
    constructor(instance, parent) {
        super(instance, parent);
    }
    trigger() {
        this.wakeOwners();
        return this._viewModelInstanceValue.trigger();
    }
    internalHandleCallback(callback) {
        callback();
    }
}
class ViewModelInstanceEnum extends ViewModelInstanceValue {
    constructor(instance, parent) {
        super(instance, parent);
    }
    get value() {
        return this._viewModelInstanceValue.value;
    }
    set value(val) {
        this.wakeOwners();
        this._viewModelInstanceValue.value = val;
    }
    set valueIndex(val) {
        this.wakeOwners();
        this._viewModelInstanceValue.valueIndex = val;
    }
    get valueIndex() {
        return this._viewModelInstanceValue
            .valueIndex;
    }
    get values() {
        return this._viewModelInstanceValue.values;
    }
    internalHandleCallback(callback) {
        callback(this.value);
    }
}
class ViewModelInstanceList extends ViewModelInstanceValue {
    constructor(instance, parent) {
        super(instance, parent);
    }
    get length() {
        return this._viewModelInstanceValue.size;
    }
    addInstance(instance) {
        this.wakeOwners();
        if (instance.runtimeInstance != null) {
            this._viewModelInstanceValue.addInstance(instance.runtimeInstance);
            instance.addParent(this._parentViewModel);
        }
    }
    addInstanceAt(instance, index) {
        this.wakeOwners();
        if (instance.runtimeInstance != null) {
            if (this._viewModelInstanceValue.addInstanceAt(instance.runtimeInstance, index)) {
                instance.addParent(this._parentViewModel);
                return true;
            }
        }
        return false;
    }
    removeInstance(instance) {
        this.wakeOwners();
        if (instance.runtimeInstance != null) {
            this._viewModelInstanceValue.removeInstance(instance.runtimeInstance);
            instance.removeParent(this._parentViewModel);
        }
    }
    removeInstanceAt(index) {
        this.wakeOwners();
        this._viewModelInstanceValue.removeInstanceAt(index);
    }
    instanceAt(index) {
        const runtimeInstance = this._viewModelInstanceValue.instanceAt(index);
        if (runtimeInstance != null) {
            const viewModelInstance = new ViewModelInstance(runtimeInstance, this._parentViewModel);
            (0,_utils__WEBPACK_IMPORTED_MODULE_5__.createFinalization)(viewModelInstance, runtimeInstance);
            return viewModelInstance;
        }
        return null;
    }
    swap(a, b) {
        this.wakeOwners();
        this._viewModelInstanceValue.swap(a, b);
    }
    internalHandleCallback(callback) {
        callback();
    }
}
class ViewModelInstanceColor extends ViewModelInstanceValue {
    constructor(instance, parent) {
        super(instance, parent);
    }
    get value() {
        return this._viewModelInstanceValue.value;
    }
    set value(val) {
        this.wakeOwners();
        this._viewModelInstanceValue.value = val;
    }
    rgb(r, g, b) {
        this.wakeOwners();
        this._viewModelInstanceValue.rgb(r, g, b);
    }
    rgba(r, g, b, a) {
        this.wakeOwners();
        this._viewModelInstanceValue.argb(a, r, g, b);
    }
    argb(a, r, g, b) {
        this.wakeOwners();
        this._viewModelInstanceValue.argb(a, r, g, b);
    }
    // Value 0 to 255
    alpha(a) {
        this.wakeOwners();
        this._viewModelInstanceValue.alpha(a);
    }
    // Value 0 to 1
    opacity(o) {
        this.wakeOwners();
        this._viewModelInstanceValue.alpha(Math.round(Math.max(0, Math.min(1, o)) * 255));
    }
    internalHandleCallback(callback) {
        callback(this.value);
    }
}
class ViewModelInstanceAssetImage extends ViewModelInstanceValue {
    constructor(instance, root) {
        super(instance, root);
    }
    set value(image) {
        this.wakeOwners();
        this._viewModelInstanceValue.value(image?.nativeImage ?? null);
    }
    internalHandleCallback(callback) {
        callback();
    }
}
class ViewModelInstanceAssetFont extends ViewModelInstanceValue {
    constructor(instance, root) {
        super(instance, root);
    }
    set value(font) {
        this.wakeOwners();
        this._viewModelInstanceValue.value(font?.nativeFont ?? null);
    }
    internalHandleCallback(callback) {
        callback();
    }
}
class ViewModelInstanceArtboard extends ViewModelInstanceValue {
    constructor(instance, root) {
        super(instance, root);
    }
    set value(artboard) {
        this.wakeOwners();
        let bindableArtboard;
        if (artboard.isBindableArtboard) {
            bindableArtboard = artboard;
        }
        else {
            bindableArtboard = artboard.file.internalBindableArtboardFromArtboard(artboard.nativeArtboard);
        }
        this._viewModelInstanceValue.value(bindableArtboard?.nativeArtboard ?? null);
        if (bindableArtboard?.nativeViewModel) {
            this._viewModelInstanceValue.viewModelInstance(bindableArtboard?.nativeViewModel ?? null);
        }
    }
    internalHandleCallback(callback) {
        callback();
    }
}
// Loads Rive data from a URI via fetch.
const loadRiveFile = async (src) => {
    const req = new Request(src);
    const res = await fetch(req);
    if (!res.ok) {
        throw new Error(`Failed to fetch the Rive file: HTTP ${res.status}`);
    }
    const buffer = await res.arrayBuffer();
    return buffer;
};
// #endregion
// #region utility functions
/*
 * Utility function to ensure an object is a string array
 */
const mapToStringArray = (obj) => {
    if (typeof obj === "string") {
        return [obj];
    }
    else if (obj instanceof Array) {
        return obj;
    }
    // If obj is undefined, return empty array
    return [];
};
// #endregion
// #region testing utilities
// Exports to only be used for tests
const Testing = {
    EventManager: EventManager,
    TaskQueueManager: TaskQueueManager,
};
// #endregion
// #region asset loaders
/**
 * Decodes bytes into an audio asset.
 *
 * Be sure to call `.unref()` on the audio once it is no longer needed. This
 * allows the engine to clean it up when it is not used by any more animations.
 */
const decodeAudio = async (bytes) => {
    const decodedPromise = new Promise((resolve) => _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.getInstance((rive) => {
        rive.decodeAudio(bytes, resolve, null);
    }));
    const audio = await decodedPromise;
    const audioWrapper = new _utils__WEBPACK_IMPORTED_MODULE_5__.AudioWrapper(audio);
    _utils__WEBPACK_IMPORTED_MODULE_5__.finalizationRegistry.register(audioWrapper, audio);
    return audioWrapper;
};
/**
 * Decodes bytes into an image.
 *
 * Resolves with the image straight away, so it can be handed to an asset at
 * once; it draws once the browser has decoded it. Await `image.decoded` to
 * know when that happens: it resolves once the image is decoded, and rejects with
 * an `Error` when the bytes are not an image the browser can decode.
 *
 * Be sure to call `.unref()` on the image once it is no longer needed. This
 * allows the engine to clean it up when it is not used by any more animations.
 */
const decodeImage = async (bytes) => {
    // Immediate-typed on purpose, even for deferred files: the recorder routes
    // images it didn't make through the session's ForeignImageRegistry at draw,
    // so callers never need to know which mode their file imported in.
    // Only the length, so a decoded image doesn't keep its bytes alive.
    const byteLength = bytes.length;
    let finish = () => { };
    const decoded = new Promise((resolve, reject) => {
        finish = (ok) => ok
            ? resolve()
            : reject(new Error(`[Rive] decodeImage could not decode the image (${byteLength} bytes)`));
    });
    // Awaiting `decoded` is optional, so a rejection nobody awaits stays quiet.
    decoded.catch(() => { });
    const image = await new Promise((resolve) => _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.getInstance((rive) => {
        rive.decodeImage(bytes, resolve, null, finish);
    }));
    const imageWrapper = new _utils__WEBPACK_IMPORTED_MODULE_5__.ImageWrapper(image, decoded);
    _utils__WEBPACK_IMPORTED_MODULE_5__.finalizationRegistry.register(imageWrapper, image);
    return imageWrapper;
};
/**
 * Decodes bytes into a font.
 *
 * Be sure to call `.unref()` on the font once it is no longer needed. This
 * allows the engine to clean it up when it is not used by any more animations.
 */
const decodeFont = async (bytes) => {
    const decodedPromise = new Promise((resolve) => _runtimeLoader__WEBPACK_IMPORTED_MODULE_3__.RuntimeLoader.getInstance((rive) => {
        rive.decodeFont(bytes, resolve, null);
    }));
    const font = await decodedPromise;
    const fontWrapper = new _utils__WEBPACK_IMPORTED_MODULE_5__.FontWrapper(font);
    _utils__WEBPACK_IMPORTED_MODULE_5__.finalizationRegistry.register(fontWrapper, font);
    return fontWrapper;
};
// #endregion

})();

/******/ 	return __webpack_exports__;
/******/ })()
;
});
//# sourceMappingURL=rive.js.map