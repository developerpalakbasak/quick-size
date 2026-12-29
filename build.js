const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const PROJECT_DIR = process.cwd();
const ANDROID_DIR = path.join(PROJECT_DIR, 'android');
const ENV_PATH = path.join(PROJECT_DIR, '.env');
const BUILD_GRADLE_PATH = path.join(ANDROID_DIR, 'app', 'build.gradle');
const GRADLE_PROPERTIES_PATH = path.join(ANDROID_DIR, 'gradle.properties');
const PROGUARD_RULES_PATH = path.join(ANDROID_DIR, 'app', 'proguard-rules.pro');

const PROGUARD_MARKER = '# Expo modules fix for R8';
const WORKMANAGER_MARKER = '# AndroidX WorkManager / Room / Ads fix for R8';
const EXTRA_PROGUARD_RULES = `
${PROGUARD_MARKER}
-keep class expo.modules.** { *; }
-keep class kotlin.reflect.jvm.internal.** { *; }
-dontwarn expo.modules.**
-dontwarn kotlin.reflect.jvm.internal.**
`;
const WORKMANAGER_PROGUARD_RULES = `
${WORKMANAGER_MARKER}
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.WorkDatabase { *; }
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class androidx.work.** { *; }
-keep class androidx.startup.** { *; }
-keep class com.google.android.gms.ads.** { *; }
-dontwarn androidx.work.**
-dontwarn androidx.room.**
`;

function printUsage() {
  console.log(`Usage: node build.js [api-url] [options]

Options:
  --api-url=<url>   Set EXPO_PUBLIC_API_URL for the build
  --clean           Remove android/ and run a fresh expo prebuild before building
  --universal       Build a universal APK instead of arm64-v8a only
  --help, -h        Show this help message`);
}

/**
 * Loads key=value pairs from .env into process.env when not already set.
 */
function loadDotEnv(filePath) {
  if (!fs.existsSync(filePath)) return;

  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function parseArgs(argv) {
  let apiUrl = null;
  let clean = false;
  let universal = false;
  let help = false;

  for (const arg of argv) {
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--clean') {
      clean = true;
    } else if (arg === '--universal') {
      universal = true;
    } else if (arg.startsWith('--api-url=')) {
      apiUrl = arg.slice('--api-url='.length);
    } else if (!arg.startsWith('--') && !apiUrl) {
      apiUrl = arg;
    } else {
      throw new Error(`Unknown option: ${arg}`);
    }
  }

  return { apiUrl, clean, universal, help };
}

function configureEnvironment(cliApiUrl) {
  loadDotEnv(ENV_PATH);

  const rawUrl = cliApiUrl ?? process.env.EXPO_PUBLIC_API_URL;
  if (rawUrl) {
    const normalized = rawUrl.trim().replace(/\/+$/, '');
    try {
      new URL(normalized);
    } catch {
      throw new Error(`Invalid EXPO_PUBLIC_API_URL: "${normalized}"`);
    }
    process.env.EXPO_PUBLIC_API_URL = normalized;
    console.log(`🌐 API Base URL (EXPO_PUBLIC_API_URL): ${normalized}`);
  } else {
    console.log('ℹ️ No EXPO_PUBLIC_API_URL provided. Using default fallback in code.');
  }

  const nodeBinDir = path.dirname(process.execPath);
  const currentPath = process.env.PATH || '';
  if (!currentPath.split(path.delimiter).includes(nodeBinDir)) {
    process.env.PATH = `${nodeBinDir}${path.delimiter}${currentPath}`;
  }
}

function ensureAndroidProject(clean) {
  const androidExists = fs.existsSync(ANDROID_DIR);
  if (!clean && androidExists) {
    console.log('⚡ Reusing existing android/ directory (pass --clean for a fresh prebuild).');
    return;
  }

  if (androidExists) {
    console.log('🗑️ Removing existing android directory...');
    fs.rmSync(ANDROID_DIR, { recursive: true, force: true });
  }

  console.log('🔨 Running Expo Prebuild...');
  execSync('npx expo prebuild --platform android --no-install', {
    cwd: PROJECT_DIR,
    stdio: 'inherit',
  });
}

function replaceOrWarn(content, pattern, replacement, label) {
  if (!pattern.test(content)) {
    console.warn(`⚠️ Expected pattern for "${label}" not found; skipping.`);
    return content;
  }
  return content.replace(pattern, replacement);
}

function patchGradleProperties(universal) {
  if (!fs.existsSync(GRADLE_PROPERTIES_PATH)) {
    throw new Error(`Could not find gradle.properties at ${GRADLE_PROPERTIES_PATH}`);
  }

  console.log('📝 Configuring gradle.properties...');
  let content = fs.readFileSync(GRADLE_PROPERTIES_PATH, 'utf8');
  const architectures = universal
    ? 'armeabi-v7a,arm64-v8a,x86,x86_64'
    : 'arm64-v8a';

  content = replaceOrWarn(
    content,
    /^reactNativeArchitectures=.*/m,
    `reactNativeArchitectures=${architectures}`,
    'reactNativeArchitectures'
  );
  fs.writeFileSync(GRADLE_PROPERTIES_PATH, content);
}

function patchProguardRules() {
  if (!fs.existsSync(PROGUARD_RULES_PATH)) {
    throw new Error(`Could not find proguard-rules.pro at ${PROGUARD_RULES_PATH}`);
  }

  let existing = fs.readFileSync(PROGUARD_RULES_PATH, 'utf8');
  let additions = '';

  if (!existing.includes(PROGUARD_MARKER)) {
    additions += EXTRA_PROGUARD_RULES;
  }
  if (!existing.includes(WORKMANAGER_MARKER)) {
    additions += WORKMANAGER_PROGUARD_RULES;
  }

  if (!additions) {
    return;
  }

  console.log('📝 Adding R8 keep rules to proguard-rules.pro...');
  fs.appendFileSync(PROGUARD_RULES_PATH, additions);
}

function patchBuildGradle(universal) {
  if (!fs.existsSync(BUILD_GRADLE_PATH)) {
    throw new Error(`Could not find build.gradle at ${BUILD_GRADLE_PATH}`);
  }

  console.log('📝 Configuring build.gradle...');
  let content = fs.readFileSync(BUILD_GRADLE_PATH, 'utf8');

  if (!universal && !content.includes('splits {')) {
    const splitsBlock = `
    splits {
        abi {
            enable true
            reset()
            include "arm64-v8a"
            universalApk false
        }
    }\n`;
    content = replaceOrWarn(content, /android \{/, `android {${splitsBlock}`, 'android block');
  }

  content = replaceOrWarn(content, /shrinkResources .*/g, 'shrinkResources true', 'shrinkResources');
  content = replaceOrWarn(content, /minifyEnabled .*/g, 'minifyEnabled true', 'minifyEnabled');
  content = replaceOrWarn(content, /crunchPngs .*/g, 'crunchPngs true', 'crunchPngs');
  content = replaceOrWarn(
    content,
    /proguard-android\.txt/,
    'proguard-android-optimize.txt',
    'proguard-android-optimize.txt'
  );
  content = replaceOrWarn(
    content,
    /def enableShrinkResources = .*/,
    'def enableShrinkResources = "true"',
    'enableShrinkResources'
  );
  content = replaceOrWarn(
    content,
    /def enableMinifyInReleaseBuilds = .*/,
    'def enableMinifyInReleaseBuilds = true',
    'enableMinifyInReleaseBuilds'
  );

  if (content.includes('signingConfig signingConfigs.debug')) {
    console.warn('ℹ️ Release APK is currently configured to use the debug keystore.');
  }

  fs.writeFileSync(BUILD_GRADLE_PATH, content);
}

function buildReleaseApk() {
  const gradlewCmd = process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
  console.log('📦 Building Release APK...');
  execSync(`${gradlewCmd} assembleRelease --no-daemon`, {
    cwd: ANDROID_DIR,
    stdio: 'inherit',
  });
}

function exportApkArtifact(universal) {
  const fileName = universal ? 'app-release.apk' : 'app-arm64-v8a-release.apk';
  const sourcePath = path.join(ANDROID_DIR, 'app', 'build', 'outputs', 'apk', 'release', fileName);
  const destPath = path.join(PROJECT_DIR, fileName);

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Build completed, but APK was not found at: ${sourcePath}`);
  }

  fs.copyFileSync(sourcePath, destPath);
  console.log(`✅ Success! APK copied to: ${destPath}`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printUsage();
    return;
  }

  console.log('🚀 Starting Android APK Build...');
  configureEnvironment(options.apiUrl);
  ensureAndroidProject(options.clean);
  patchGradleProperties(options.universal);
  patchProguardRules();
  patchBuildGradle(options.universal);
  buildReleaseApk();
  exportApkArtifact(options.universal);
}

try {
  main();
} catch (error) {
  console.error('\n❌ Build failed:', error.message);
  if (error.stderr) {
    console.error('Stderr:', error.stderr.toString());
  }
  process.exit(1);
}