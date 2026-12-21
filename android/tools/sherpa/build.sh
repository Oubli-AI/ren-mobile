#!/usr/bin/env bash
# Builds Hey Oubli's two native libraries into app/src/main/jniLibs/arm64-v8a:
# - ONNX Runtime 1.28.2 (the version sherpa-onnx 2.0.4 ships) with only the operators Hey Oubli's three models use, listed
#   in ops.config by ONNX Runtime's tools/python/create_reduced_build_config.py from the keyword spotter, Silero VAD and
#   NeMo SpeakerNet models and their optimized forms ("Reduce operator kernels",
#   https://onnxruntime.ai/docs/build/custom.html);
# - sherpa-onnx 2.0.4's JNI library with only the classes the app calls (keyword spotter, voice activity, speaker
#   embedding), and only their functions exported, so the linker leaves speech recognition and text to speech out.
# Usage: ANDROID_SDK_ROOT=<sdk> ANDROID_NDK=<ndk 27> tools/sherpa/build.sh <work dir>
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$here/../../app/src/main/jniLibs/arm64-v8a
work=${1:?work dir}
mkdir -p "$work" "$out"
cd "$work"
[ -d onnxruntime ] || git clone --depth 1 --branch v1.28.2 https://github.com/microsoft/onnxruntime
[ -d sherpa-onnx ] || git clone --depth 1 --branch v2.0.4 https://github.com/k2-fsa/sherpa-onnx

python3 onnxruntime/tools/ci_build/build.py --build_dir "$work/ort" --config MinSizeRel --update --build \
  --android --android_sdk_path "$ANDROID_SDK_ROOT" --android_ndk_path "$ANDROID_NDK" --android_abi arm64-v8a \
  --android_api 24 --build_shared_lib --include_ops_by_config "$here/ops.config" --disable_ml_ops --disable_rtti \
  --no_kleidiai --no_sve --enable_lto --skip_tests --skip_submodule_sync --parallel --cmake_generator Ninja \
  --cmake_extra_defines onnxruntime_BUILD_UNIT_TESTS=OFF onnxruntime_DISABLE_SPARSE_TENSORS=ON \
  onnxruntime_DISABLE_OPTIONAL_TYPE=ON
mkdir -p ort-lib && cp ort/MinSizeRel/libonnxruntime.so ort-lib/

jni=sherpa-onnx/sherpa-onnx/jni
python3 - "$jni/CMakeLists.txt" <<'EOF'
import re, sys
path = sys.argv[1]
used = ["common.cc", "jni.cc", "keyword-spotter.cc", "online-recognizer.cc", "online-stream.cc",
        "speaker-embedding-extractor.cc", "speaker-embedding-manager.cc", "version.cc", "voice-activity-detector.cc"]
text = re.sub(r"set\(sources\n.*?\n\)", "set(sources\n  " + "\n  ".join(used) + "\n)", open(path).read(), count=1, flags=re.S)
open(path, "w").write(text)
EOF
cat > "$jni/sherpa-onnx-symbols.lds" <<'EOF'
{
  global:
    Java_com_k2fsa_sherpa_onnx_KeywordSpotter_*;
    Java_com_k2fsa_sherpa_onnx_OnlineStream_*;
    Java_com_k2fsa_sherpa_onnx_Vad_*;
    Java_com_k2fsa_sherpa_onnx_SpeakerEmbeddingExtractor_*;
    Java_com_k2fsa_sherpa_onnx_SpeakerEmbeddingManager_*;
    Java_com_k2fsa_sherpa_onnx_VersionInfo_*;
  local: *;
};
EOF
export SHERPA_ONNXRUNTIME_LIB_DIR=$work/ort-lib
export SHERPA_ONNXRUNTIME_INCLUDE_DIR=$work/onnxruntime/include/onnxruntime/core/session
cmake -S sherpa-onnx -B sherpa -G Ninja -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-24 -DCMAKE_BUILD_TYPE=MinSizeRel -DBUILD_SHARED_LIBS=ON \
  -DSHERPA_ONNX_ENABLE_JNI=ON -DSHERPA_ONNX_ENABLE_C_API=OFF -DSHERPA_ONNX_ENABLE_TTS=OFF \
  -DSHERPA_ONNX_ENABLE_SPEAKER_DIARIZATION=OFF -DSHERPA_ONNX_ENABLE_BINARY=OFF -DSHERPA_ONNX_ENABLE_PORTAUDIO=OFF \
  -DSHERPA_ONNX_ENABLE_WEBSOCKET=OFF -DCMAKE_CXX_FLAGS="-ffunction-sections -fdata-sections" \
  -DCMAKE_SHARED_LINKER_FLAGS="-Wl,--gc-sections"
cmake --build sherpa --target sherpa-onnx-jni

strip=$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip
$strip -o "$out/libonnxruntime.so" ort-lib/libonnxruntime.so
$strip -o "$out/libsherpa-onnx-jni.so" sherpa/lib/libsherpa-onnx-jni.so
sha256sum "$out"/*.so
