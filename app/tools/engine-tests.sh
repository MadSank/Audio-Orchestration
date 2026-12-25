#!/bin/sh
# Runs the Kotlin engine's unit tests (app/modules/saics-player/.../engine) without Gradle, with the
# Kotlin compiler and jars Gradle has already cached. For when Gradle itself can't run (a sandbox that
# can't delete old build folders). Gradle's own test task stays the real check:
#   cd app/android; ./gradlew :saics-player:testDebugUnitTest
# Usage (Git Bash): sh app/tools/engine-tests.sh [part of a test class name, to run only those]
# SaicsPlayer.kt is left out: it needs Media3, which isn't in the cache as a plain jar.
set -e
CACHE="${GRADLE_USER_HOME:-$HOME/.gradle}/caches/modules-2/files-2.1"
SDK="${ANDROID_HOME:-$LOCALAPPDATA/Android/Sdk}"
jar() { p=$(find "$CACHE" -name "$1" | grep -v sources | head -1); [ -n "$p" ] || { echo "not in the Gradle cache: $1" >&2; exit 1; }; cygpath -m "$p" 2>/dev/null || echo "$p"; }
ANDROID_JAR=$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar
ANDROID_JAR=$(cygpath -m "$ANDROID_JAR" 2>/dev/null || echo "$ANDROID_JAR")
KV=2.2.21
COMPILER="$(jar kotlin-compiler-embeddable-$KV.jar);$(jar kotlin-stdlib-$KV.jar);$(jar kotlin-script-runtime-$KV.jar);$(jar 'kotlin-reflect-2.2.*.jar');$(jar kotlin-daemon-embeddable-$KV.jar);$(jar annotations-13.0.jar);$(jar 'kotlinx-coroutines-core-jvm-1.8.0.jar')"
LIBS="$(jar kotlin-stdlib-$KV.jar);$(jar junit-4.13.2.jar);$(jar hamcrest-core-1.3.jar);$(jar json-20240303.jar)"
SRC="$(cd "$(dirname "$0")/../modules/saics-player/android/src" && pwd)"
OUT=$(mktemp -d)
FILES=$(ls "$SRC"/main/java/com/saics/player/engine/*.kt "$SRC"/test/java/com/saics/player/engine/*.kt | grep -v "/SaicsPlayer.kt$")
java -cp "$COMPILER" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler -no-stdlib -no-reflect -jvm-target 17 -nowarn \
  -cp "$LIBS;$ANDROID_JAR" -d "$(cygpath -m "$OUT" 2>/dev/null || echo "$OUT")" $FILES
TESTS=$(ls "$SRC"/test/java/com/saics/player/engine/*"$1"*.kt | sed 's#.*/##; s#\.kt$##; s#^#com.saics.player.engine.#')
java -cp "$(cygpath -m "$OUT" 2>/dev/null || echo "$OUT");$LIBS;$ANDROID_JAR" org.junit.runner.JUnitCore $TESTS
