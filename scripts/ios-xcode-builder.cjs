/**
 * iOS Xcode Builder Utility
 *
 * Ported from lighthouse-ios/tests/utils/xcode-builder.cjs so that
 * lighthouse-tests can drive simulator builds without touching the iOS repo.
 *
 * The Xcode project (.xcodeproj) is expected to live inside the lighthouse-ios
 * repo (IOS_REPO_PATH). Pass the full path to the .xcodeproj file as the first
 * argument to buildApp().
 *
 * Usage (from a script):
 *   const { buildApp } = require('./ios-xcode-builder.cjs');
 *   await buildApp('/path/to/lighthouse-ios/Lighthouse.xcodeproj', 'beta');
 */

const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');

function execPromise(command, showOutput = true) {
  return new Promise((resolve, reject) => {
    if (showOutput) {
      console.log(`🔧 Executing: ${command.substring(0, 150)}...`);
    }

    exec(command, {
      maxBuffer: 50 * 1024 * 1024, // 50 MB – Xcode output can be large
      shell: '/bin/bash',
    }, (error, stdout, stderr) => {
      if (error) {
        if (showOutput) {
          console.error('❌ Command failed');
          const lines = (stdout + stderr).split('\n').slice(-20);
          lines.forEach((line) => console.error(line));
        }
        reject(error);
        return;
      }

      if (showOutput && stdout) {
        const lines = stdout.split('\n');
        for (const line of lines) {
          if (
            line.includes('error:') ||
            line.includes('warning:') ||
            line.includes('BUILD SUCCEEDED') ||
            line.includes('BUILD FAILED')
          ) {
            console.log(line);
          }
        }
      }

      resolve(stdout.trim());
    });
  });
}

/**
 * Return xcodebuild scheme / configuration / bundleId for a given APP_FLAVOR.
 *
 * The BETA / DEVELOPMENT preprocessor flags are set in Xcode build settings —
 * the Beta configuration automatically defines BETA, Debug defines DEVELOPMENT.
 */
function getBuildSettings(appFlavor) {
  const flavorMap = {
    local: {
      scheme: 'Lighthouse Local',
      configuration: 'Debug',
      bundleId: 'in.juspay.lighthouse.dev',
    },
    beta: {
      scheme: 'Lighthouse',
      configuration: 'Beta',
      bundleId: 'in.juspay.lighthouse.beta',
    },
    prod: {
      scheme: 'Lighthouse Release',
      configuration: 'Release',
      bundleId: 'in.juspay.lighthouse',
    },
  };

  return flavorMap[appFlavor] || flavorMap.beta;
}

/**
 * Search DerivedData for the built .app bundle matching a bundle ID.
 *
 * Searches:
 *   1. projectDir/DerivedData  (local, avoids Xcode GUI conflicts)
 *   2. ~/Library/Developer/Xcode/DerivedData  (Xcode default)
 */
async function findBuiltApp(bundleId, projectDir = null) {
  try {
    console.log(`🔍 Searching for ${bundleId}...`);

    const searchPaths = [];
    if (projectDir) searchPaths.push(path.join(projectDir, 'DerivedData'));

    const homeDir = process.env.HOME;
    searchPaths.push(`${homeDir}/Library/Developer/Xcode/DerivedData`);

    for (const derivedDataPath of searchPaths) {
      if (!fs.existsSync(derivedDataPath)) continue;

      console.log(`   Searching in: ${derivedDataPath}`);

      const stdout = await execPromise(
        `find "${derivedDataPath}" -name "*.app" -type d -path "*/Build/Products/*" 2>/dev/null | head -30`,
        false
      );

      const appPaths = stdout.split('\n').filter(Boolean);

      for (const appPath of appPaths) {
        try {
          const plistPath = `${appPath}/Info.plist`;
          if (!fs.existsSync(plistPath)) continue;

          const bundleIdOutput = await execPromise(
            `/usr/libexec/PlistBuddy -c "Print :CFBundleIdentifier" "${plistPath}" 2>/dev/null`,
            false
          );

          if (bundleIdOutput.trim() === bundleId) {
            console.log(`✅ Found app at: ${appPath}`);
            return appPath;
          }
        } catch {
          continue;
        }
      }
    }

    throw new Error(`Could not find built app with bundle ID: ${bundleId}`);
  } catch (error) {
    throw new Error(`Failed to locate built app: ${error.message}`);
  }
}

/**
 * Build the iOS app for simulator.
 *
 * @param {string} projectPath - absolute path to the .xcodeproj file
 * @param {string} appFlavor   - 'beta' | 'prod' | 'local'
 * @returns {{ appPath, bundleId, scheme, configuration }}
 */
async function buildApp(projectPath, appFlavor = 'beta') {
  console.log('\n📦 ===== Building iOS App =====');
  console.log(`📱 App Flavor: ${appFlavor}`);

  const settings = getBuildSettings(appFlavor);
  console.log(`🎯 Scheme: ${settings.scheme}`);
  console.log(`🔧 Configuration: ${settings.configuration}`);
  console.log(`📦 Bundle ID: ${settings.bundleId}`);

  const projectDir = path.dirname(projectPath);

  try {
    // Clean first
    console.log('\n🧹 Cleaning build folder...');
    await execPromise(
      `xcodebuild clean -project "${projectPath}" -scheme "${settings.scheme}" -configuration ${settings.configuration}`,
      false
    );
    console.log('✅ Clean completed');

    // Build for simulator
    console.log('\n🔨 Building app for iOS Simulator...');
    console.log(`🎯 Using scheme: ${settings.scheme}`);
    console.log(`🔧 Using configuration: ${settings.configuration}`);
    console.log('⏳ This may take a few minutes...\n');

    const buildCommand = `xcodebuild build \
      -project "${projectPath}" \
      -scheme "${settings.scheme}" \
      -configuration ${settings.configuration} \
      -sdk iphonesimulator \
      -destination 'generic/platform=iOS Simulator' \
      -derivedDataPath "${projectDir}/DerivedData" \
      CODE_SIGN_IDENTITY="" \
      CODE_SIGNING_REQUIRED=NO \
      CODE_SIGNING_ALLOWED=NO`;

    await execPromise(buildCommand);

    console.log('\n✅ Build completed successfully!');

    console.log('\n🔍 Locating built app...');
    const appPath = await findBuiltApp(settings.bundleId, projectDir);

    console.log(`\n📦 App built successfully at:`);
    console.log(`   ${appPath}`);
    console.log('===============================\n');

    return {
      appPath,
      bundleId: settings.bundleId,
      scheme: settings.scheme,
      configuration: settings.configuration,
    };
  } catch (error) {
    console.error('\n❌ Build failed:', error.message);
    console.error('\n💡 Troubleshooting tips:');
    console.error('   1. Make sure Xcode is installed and configured');
    console.error('   2. Try building the app manually in Xcode first');
    console.error('   3. Check that the scheme exists: xcodebuild -list');
    console.error('   4. Verify dependencies are installed');
    throw error;
  }
}

/**
 * Return true if the app needs to be rebuilt (does not exist or is too old).
 *
 * @param {string}  bundleId        - CFBundleIdentifier to look up
 * @param {number}  maxAgeMinutes   - max acceptable age in minutes (default: 60)
 * @param {string|null} projectDir  - directory that contains DerivedData (optional)
 */
async function shouldRebuild(bundleId, maxAgeMinutes = 60, projectDir = null) {
  try {
    console.log('🔍 Checking for existing build...');
    const appPath = await findBuiltApp(bundleId, projectDir);

    if (!appPath || !fs.existsSync(appPath)) {
      console.log('ℹ️  App not found - rebuild needed');
      return true;
    }

    const stats = fs.statSync(appPath);
    const ageMinutes = (Date.now() - stats.mtimeMs) / 1000 / 60;

    if (ageMinutes > maxAgeMinutes) {
      console.log(`ℹ️  App is ${Math.floor(ageMinutes)} minutes old - rebuild recommended`);
      return true;
    }

    console.log(
      `✅ Recent build found (${Math.floor(ageMinutes)} minutes old) - using existing build`
    );
    console.log(`   Location: ${appPath}`);
    return false;
  } catch {
    console.log('ℹ️  Could not find existing app - rebuild needed');
    return true;
  }
}

module.exports = { buildApp, findBuiltApp, getBuildSettings, shouldRebuild };
