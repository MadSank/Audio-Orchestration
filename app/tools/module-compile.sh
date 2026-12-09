#!/bin/sh
# Compiles the whole saics-player module (PlaybackService, the Expo module, the engine) with the
# Kotlin compiler and the jars Gradle has already cached: a compile check for when Gradle can't run
# (a sandbox that can't delete old build folders). Needs one earlier Gradle build on this PC.
# Usage (Git Bash): sh app/tools/module-compile.sh
set -e
cd "$(dirname "$0")/.."
C="${GRADLE_USER_HOME:-$HOME/.gradle}/caches"
SDK="${ANDROID_HOME:-$(cygpath -u "$LOCALAPPDATA" 2>/dev/null)/Android/Sdk}"
KV=2.2.21
m() { cygpath -m "$1" 2>/dev/null || echo "$1"; }
j() { find "$C/modules-2" -name "$1" | grep -v sources | head -1; }
CP=$( (find "$C" -path "*/transforms/*/transformed/*/jars/classes.jar"; find "$C" -path "*/transforms/*" -name "*-api.jar"
  j "guava-33*.jar"; j "kotlinx-coroutines-core-jvm-1.8*.jar"; j "kotlin-stdlib-$KV.jar"; j "annotation-jvm-1.8.1.jar"
  echo node_modules/expo-modules-core/android/build/intermediates/compile_library_classes_jar/debug/bundleLibCompileToJarDebug/classes.jar
  echo "$(ls -d "$SDK"/platforms/android-* | sort -V | tail -1)/android.jar") | grep . | while read -r f; do m "$f"; done | tr '\n' ';')
COMP=$(for f in "$(j kotlin-compiler-embeddable-$KV.jar)" "$(j kotlin-stdlib-$KV.jar)" "$(j kotlin-script-runtime-$KV.jar)" \
  "$(j 'kotlin-reflect-2.2.*.jar')" "$(j kotlin-daemon-embeddable-$KV.jar)" "$(j annotations-13.0.jar)" "$(j 'kotlinx-coroutines-core-jvm-1.8.0.jar')"; do m "$f"; done | tr '\n' ';')
OUT=$(mktemp -d); ARGS="$OUT/args.txt"
{ printf '%s\n' -no-stdlib -no-reflect -jvm-target 17 -nowarn -cp "\"$CP\"" -d "$(m "$OUT/classes")"
  find modules/saics-player/android/src/main/java -name "*.kt" | while read -r f; do m "$(pwd)/$f"; done; } > "$ARGS"
java -cp "$COMP" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler "@$(m "$ARGS")"
echo "module compiles"
