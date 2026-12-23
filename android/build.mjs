// Builds the Android app with the SDK's own tools: no Gradle, and nothing to download.
//
//   node android/build.mjs            android/build/espejo.apk
//   node android/build.mjs --debug    android/build/espejo-debug.apk, whose page a computer can inspect
//
// KEYSTORE, KEYSTORE_PASS and KEY_ALIAS in the environment say which key signs it. Without
// them, and always with --debug, it is the debug key of this computer.

import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const main = join(root, 'android/app/src/main');
const work = join(root, 'android/build/work');
const debug = process.argv.includes('--debug');

function stop(message) {
  console.error(message);
  process.exit(1);
}

function run(program, args, cwd = root) {
  try {
    return execFileSync(program, args, { cwd, encoding: 'utf8', stdio: 'pipe' });
  } catch (error) {
    if (error.code === 'ENOENT') stop(`${program} is missing. Install a JDK, 17 or newer, and put it on the PATH or in JAVA_HOME.`);
    return stop(`${program} failed:\n${error.stdout}${error.stderr}`);
  }
}

const files = (folder, ending = '') => readdirSync(folder, { recursive: true, withFileTypes: true }).filter((one) => one.isFile() && one.name.endsWith(ending)).map((one) => join(one.parentPath, one.name));

// The numbers live where Android Studio looks for them, and only there.
const gradle = readFileSync(join(root, 'android/app/build.gradle.kts'), 'utf8');
const setting = (name) => new RegExp(`\\b${name} = "?([\\w.]+)`).exec(gradle)?.[1] ?? stop(`android/app/build.gradle.kts does not say its ${name}.`);
const [compileSdk, minSdk, targetSdk, versionCode, versionName] = ['compileSdk', 'minSdk', 'targetSdk', 'versionCode', 'versionName'].map(setting);

/* ---- tools ---- */

const usual = { win32: 'AppData/Local/Android/Sdk', darwin: 'Library/Android/sdk' }[process.platform] ?? 'Android/Sdk';
const sdk = [process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, join(homedir(), usual)].find((place) => place && existsSync(join(place, 'build-tools')));
if (!sdk) stop('There is no Android SDK here. Install it with Android Studio, or say where it is in ANDROID_HOME.');

const newest = readdirSync(join(sdk, 'build-tools')).filter((name) => /^[\d.]+$/.test(name)).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1) ?? 'none';
const need = (path) => (existsSync(join(sdk, path)) ? join(sdk, path) : stop(`The Android SDK in ${sdk} has no ${path}. Android Studio installs it from its SDK Manager.`));
const exe = process.platform === 'win32' ? '.exe' : '';
const aapt2 = need(`build-tools/${newest}/aapt2${exe}`);
const zipalign = need(`build-tools/${newest}/zipalign${exe}`);
const d8 = need(`build-tools/${newest}/lib/d8.jar`);
const apksigner = need(`build-tools/${newest}/lib/apksigner.jar`);
const platform = need(`platforms/android-${compileSdk}/android.jar`);
const jdk = (name) => (process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', name) : name);

/* ---- the key ---- */

const { KEYSTORE, KEYSTORE_PASS, KEY_ALIAS } = process.env;
const own = Boolean(KEYSTORE) && !debug;
if (own && !(KEYSTORE_PASS && KEY_ALIAS)) stop('KEYSTORE needs KEYSTORE_PASS and KEY_ALIAS too.');
const keystore = own ? KEYSTORE : join(homedir(), '.android/debug.keystore');
if (!existsSync(keystore)) stop(`There is no key in ${keystore}.${own ? '' : ' Android Studio makes that one the first time it builds an app.'}`);
// The password goes by its name: on the command line, other programs could read it.
const key = ['--ks', keystore, '--ks-key-alias', own ? KEY_ALIAS : 'androiddebugkey', '--ks-pass', own ? 'env:KEYSTORE_PASS' : 'pass:android'];

/* ---- the app ---- */

rmSync(work, { recursive: true, force: true });
for (const folder of ['gen', 'classes', 'inside']) mkdirSync(join(work, folder), { recursive: true });

// The web app as it is now, and vercel.json for its security headers. The browser extension
// is a download for computers, so it stays out.
const inside = join(work, 'inside');
cpSync(join(root, 'public'), join(inside, 'assets/public'), { recursive: true, filter: (path) => !basename(path).startsWith('.') && basename(path) !== 'espejo-extension.zip' });
cpSync(join(root, 'vercel.json'), join(inside, 'assets/vercel.json'));

// Gradle wants the app's name out of the manifest, and aapt2 wants it in.
const manifest = join(work, 'AndroidManifest.xml');
writeFileSync(manifest, readFileSync(join(main, 'AndroidManifest.xml'), 'utf8').replace('<manifest', `<manifest package="${setting('namespace')}"`));

const loose = join(work, 'loose.apk');
run(aapt2, ['compile', '--dir', join(main, 'res'), '-o', join(work, 'res.zip')]);
run(aapt2, [
  'link', '-o', loose, '-I', platform, '--manifest', manifest, '--java', join(work, 'gen'),
  '--min-sdk-version', minSdk, '--target-sdk-version', targetSdk, '--version-code', versionCode, '--version-name', versionName,
  ...(debug ? ['--debug-mode'] : []), join(work, 'res.zip'),
]);
run(jdk('javac'), ['--release', '17', '-encoding', 'UTF-8', '-classpath', platform, '-d', join(work, 'classes'), ...files(join(main, 'java'), '.java'), ...files(join(work, 'gen'), '.java')]);
run(jdk('java'), ['-cp', d8, 'com.android.tools.r8.D8', debug ? '--debug' : '--release', '--min-api', minSdk, '--lib', platform, '--output', inside, ...files(join(work, 'classes'), '.class')]);
// aapt2 could pack the web app itself, but on Windows it writes its paths with backslashes,
// and Android does not find them.
run(jdk('jar'), ['--update', '--file', loose, ...files(inside).map((path) => relative(inside, path))], inside);

const name = debug ? 'espejo-debug.apk' : 'espejo.apk';
const apk = join(root, 'android/build', name);
run(zipalign, ['-f', '4', loose, join(work, 'aligned.apk')]);
run(jdk('java'), ['-jar', apksigner, 'sign', ...key, '--v1-signing-enabled', 'false', '--v4-signing-enabled', 'false', '--out', apk, join(work, 'aligned.apk')]);
run(jdk('java'), ['-jar', apksigner, 'verify', apk]);

console.log(`android/build/${name}  ${(statSync(apk).size / 1024).toFixed(0)} KB  version ${versionName} (${versionCode})`);
console.log(`Signed with ${own ? `"${KEY_ALIAS}" from ${KEYSTORE}` : 'the debug key of this computer: good to try it, not to publish it'}.`);
