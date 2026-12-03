const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { assertNativeExport, exportNativePreview } = require('../scripts/export-native-preview.cjs');

const repositoryRoot = path.resolve(__dirname, '../..');
const workflowsRoot = path.join(repositoryRoot, '.github/workflows');
const integritySource = fs.readFileSync(path.join(workflowsRoot, 'preview-integrity.yml'), 'utf8');
const publishWorkflowSource = fs.readFileSync(path.join(workflowsRoot, 'publish-preview.yml'), 'utf8');
const productionWorkflowSource = fs.readFileSync(
  path.join(workflowsRoot, 'publish-production.yml'),
  'utf8',
);
const publishScriptSource = fs.readFileSync(
  path.join(repositoryRoot, 'mobile/scripts/publish-preview.ps1'),
  'utf8',
);
const releaseGuardSource = fs.readFileSync(
  path.join(repositoryRoot, 'mobile/scripts/release-guard.ps1'),
  'utf8',
);
const promoteScriptSource = fs.readFileSync(
  path.join(repositoryRoot, 'mobile/scripts/promote-preview.ps1'),
  'utf8',
);
const previewVerifierSource = fs.readFileSync(
  path.join(repositoryRoot, 'mobile/scripts/verify-preview.ps1'),
  'utf8',
);
const interactionVerifierSource = fs.readFileSync(
  path.join(repositoryRoot, 'mobile/scripts/verify-interaction-paths.ps1'),
  'utf8',
);
const semanticValidatorSource = fs.readFileSync(
  path.join(repositoryRoot, 'scripts/validate_lesson_cards.py'),
  'utf8',
);
const projectGuardrailsSource = fs.readFileSync(
  path.join(repositoryRoot, 'docs/product/project-guardrails.md'),
  'utf8',
);
const releaseGuideSource = fs.readFileSync(path.join(repositoryRoot, 'mobile/RELEASE.md'), 'utf8');
const agentsSource = fs.readFileSync(path.join(repositoryRoot, 'AGENTS.md'), 'utf8');
const hygieneGuideSource = fs.readFileSync(
  path.join(repositoryRoot, 'docs/maintenance/repository-hygiene.md'),
  'utf8',
);
const audioOperationsSource = fs.readFileSync(
  path.join(repositoryRoot, 'docs/operations/persistent-course-audio.md'),
  'utf8',
);
const hygieneScriptSource = fs.readFileSync(
  path.join(repositoryRoot, 'scripts/audit-repository-hygiene.ps1'),
  'utf8',
);
const audioExporterSource = fs.readFileSync(
  path.join(repositoryRoot, 'scripts/export_persistent_audio_catalog.py'),
  'utf8',
);
const backendMainSource = fs.readFileSync(path.join(repositoryRoot, 'backend/app/main.py'), 'utf8');
const mobilePackage = JSON.parse(
  fs.readFileSync(path.join(repositoryRoot, 'mobile/package.json'), 'utf8'),
);
const codeownersSource = fs.readFileSync(path.join(repositoryRoot, '.github/CODEOWNERS'), 'utf8');
const pinnedActions = {
  checkout: 'd23441a48e516b6c34aea4fa41551a30e30af803',
  setupNode: '249970729cb0ef3589644e2896645e5dc5ba9c38',
  setupPython: 'ece7cb06caefa5fff74198d8649806c4678c61a1',
  expo: 'eab7a230208c952974db8c3245cfd78402c7b385',
};

test('native Preview verifies the requested platforms through the same protected publisher', () => {
  assert.match(publishWorkflowSource, /delivery:[\s\S]*?native-build/);
  assert.match(publishWorkflowSource, /native_platform:[\s\S]*?default: all[\s\S]*?- all[\s\S]*?- android/);
  assert.match(publishWorkflowSource, /RELEASE_NATIVE_PLATFORM: \$\{\{ inputs\.native_platform \}\}/);
  assert.match(publishWorkflowSource, /-NativePlatform \$env:RELEASE_NATIVE_PLATFORM/);
  assert.match(publishScriptSource, /ValidateSet\('update', 'native-build'\)/);
  assert.match(publishScriptSource, /ValidateSet\('all', 'android'\)/);
  assert.match(publishScriptSource, /\$NativePlatform = 'all'/);
  const build = publishScriptSource.slice(publishScriptSource.indexOf("if ($Delivery -eq 'native-build')"));
  assert.match(build, /eas build --profile preview --platform \$NativePlatform --non-interactive --wait --json/);
  assert.match(build, /Assert-NativePreviewBuilds -Builds \$builds[\s\S]*?-NativePlatform \$NativePlatform/);
  assert.match(releaseGuardSource, /\$build\.gitCommitHash -cne \$ExpectedCommit/);
  assert.match(releaseGuardSource, /\$build\.status -cne 'FINISHED'/);
  assert.match(releaseGuardSource, /\$build\.channel -cne 'preview'/);
  assert.match(projectGuardrailsSource, /Approved Android-first Preview/);
  assert.ok(publishScriptSource.indexOf('Assert-SharedBackendRelease `') < publishScriptSource.indexOf("if ($Delivery -eq 'native-build')"));
  assert.doesNotMatch(build, /EAS_NO_VCS/);
  const ignore = require('ignore')().add(fs.readFileSync(path.join(repositoryRoot, '.easignore'), 'utf8'));
  for (const excluded of ['backend/app/main.py', 'frontend/app/page.js', '.codex-task-worktrees/task/mobile/app.json', 'mobile/node_modules/react/index.js', 'mobile/.env.local']) {
    assert.equal(ignore.ignores(excluded), true, excluded);
  }
  // metro.config.js requires the image-pack script, so the archive must carry mobile/scripts.
  for (const included of ['mobile/src/pageCurlGeometry.ts', 'mobile/package-lock.json', 'mobile/assets/icon.png', 'mobile/metro.config.js', 'mobile/scripts/prepare-lesson-image-packs.cjs']) {
    assert.equal(ignore.ignores(included), false, included);
  }
  // EAS walks the archive directory by directory and tests the bare entry, so an
  // excluded "mobile" prunes the app before any file below it is considered.
  for (const included of ['mobile', 'mobile/src', 'mobile/assets', 'mobile/scripts']) {
    assert.equal(ignore.ignores(included), false, included);
  }
});

test('native metadata rejects incomplete, stale, duplicate and unexpected platform results', () => {
  const commit = 'a'.repeat(40);
  const android = { platform: 'ANDROID', status: 'FINISHED', gitCommitHash: commit,
    channel: 'preview', buildProfile: 'preview', distribution: 'INTERNAL',
    appVersion: '1.8.0', runtimeVersion: '1.8.0' };
  const ios = { ...android, platform: 'IOS' };
  const cases = [
    { name: 'Android first', platform: 'android', builds: [android], accepted: true },
    { name: 'both platforms', platform: 'all', builds: [android, ios], accepted: true },
    { name: 'missing Android', platform: 'android', builds: [], accepted: false },
    { name: 'missing iOS', platform: 'all', builds: [android], accepted: false },
    { name: 'duplicate Android', platform: 'android', builds: [android, android], accepted: false },
    { name: 'unexpected iOS', platform: 'android', builds: [android, ios], accepted: false },
    { name: 'wrong platform', platform: 'android', builds: [ios], accepted: false },
    ...Object.entries({ status: 'IN_PROGRESS', gitCommitHash: 'b'.repeat(40),
      channel: 'production', buildProfile: 'production', distribution: 'STORE',
      appVersion: '1.7.0', runtimeVersion: '1.7.0' }).map(([field, value]) => ({
      name: `wrong ${field}`, platform: 'android', builds: [{ ...android, [field]: value }], accepted: false,
    })),
  ];
  const result = spawnSync('powershell.exe', ['-NoProfile', '-Command', `
    . $env:NATIVE_PREVIEW_GUARD_PATH
    $cases = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $results = foreach ($case in $cases) {
      try {
        Assert-NativePreviewBuilds -Builds @($case.builds) -ExpectedCommit $env:NATIVE_PREVIEW_TEST_COMMIT -ExpectedVersion '1.8.0' -NativePlatform $case.platform
        $accepted = $true
      } catch { $accepted = $false }
      [pscustomobject]@{ name = $case.name; accepted = $accepted }
    }
    ConvertTo-Json -InputObject @($results) -Compress
  `], { encoding: 'utf8', input: JSON.stringify(cases), env: { ...process.env,
    NATIVE_PREVIEW_GUARD_PATH: path.join(repositoryRoot, 'mobile/scripts/release-guard.ps1'),
    NATIVE_PREVIEW_TEST_COMMIT: commit } });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), cases.map(({ name, accepted }) => ({ name, accepted })));
});

test('main runs full integrity checks on pull requests and pushes', () => {
  assert.match(integritySource, /pull_request:[\s\S]*?branches:[\s\S]*?- main/);
  assert.match(integritySource, /push:[\s\S]*?branches:[\s\S]*?- main/);
  assert.doesNotMatch(integritySource, /release\/preview/);
  assert.match(integritySource, /permissions:[\s\S]*?contents: read/);
  assert.match(integritySource, /runs-on: windows-latest/);
  assert.match(integritySource, new RegExp(`actions/checkout@${pinnedActions.checkout} # v6[\\s\\S]*?fetch-depth: 0`));
  assert.match(integritySource, new RegExp(`actions/setup-python@${pinnedActions.setupPython} # v6`));
  assert.match(integritySource, new RegExp(`actions/setup-node@${pinnedActions.setupNode} # v6`));
  assert.match(integritySource, /node mobile\/scripts\/verify-release-integrity\.cjs --repository-root \./);
  // The upload record is checked in seconds, before any install (2026-12-02).
  const recordCheck = integritySource.indexOf('python scripts/check_content_upload_record.py');
  assert.ok(recordCheck > 0 && recordCheck < integritySource.indexOf('Install backend dependencies'));
  assert.match(integritySource, /python -m pip install --requirement backend\/requirements\.txt/);
  assert.match(integritySource, /working-directory: mobile[\s\S]*?run: npm ci/);
  assert.match(integritySource, /python -m unittest discover -s backend\/tests/);
  assert.match(integritySource, /working-directory: mobile[\s\S]*?run: npm run verify:preview/);
  assert.doesNotMatch(integritySource, /eas update/);
});

test('manual Preview publication is serialized and bound to protected main and the protected environment', () => {
  assert.match(publishWorkflowSource, /on:\s*\n\s*workflow_dispatch:/);
  assert.doesNotMatch(publishWorkflowSource, /\n\s+(?:push|pull_request|schedule):/);
  assert.match(publishWorkflowSource, /cancel-in-progress: false/);
  assert.match(publishWorkflowSource, /refs\/heads\/main/);
  assert.doesNotMatch(publishWorkflowSource, /release\/preview/);
  assert.match(publishWorkflowSource, /github\.ref_protected/);
  assert.match(publishWorkflowSource, /environment:\s*\n\s*name: preview-release/);
  assert.match(publishWorkflowSource, /EXPO_TOKEN: \$\{\{ secrets\.EXPO_TOKEN \}\}/);
  assert.match(
    publishWorkflowSource,
    /SHARED_BACKEND_STATUS_URL: https:\/\/learnenglish-fxki\.onrender\.com\/api\/release\/status/,
  );
  const publishJobEnvironment = publishWorkflowSource.match(/\n    env:\n((?:      [^\n]*\n)+)/)?.[1] || '';
  assert.doesNotMatch(
    publishJobEnvironment,
    /EXPO_TOKEN/,
    'The protected Expo credential must not be visible to installs or repository tests.',
  );
  assert.equal(
    publishWorkflowSource.match(/\$\{\{ secrets\.EXPO_TOKEN \}\}/g)?.length,
    2,
    'Only the pinned Expo setup action and final publisher may receive EXPO_TOKEN.',
  );
  assert.match(publishWorkflowSource, /EXPO_PUBLIC_RELEASE_COMMIT: \$\{\{ github\.sha \}\}/);
  assert.match(publishWorkflowSource, /runs-on: windows-latest/);
  assert.match(publishWorkflowSource, new RegExp(`actions/checkout@${pinnedActions.checkout} # v6[\\s\\S]*?fetch-depth: 0[\\s\\S]*?ref: \\$\\{\\{ github\\.sha \\}\\}`));
  assert.match(publishWorkflowSource, new RegExp(`actions/setup-python@${pinnedActions.setupPython} # v6`));
  assert.match(publishWorkflowSource, new RegExp(`actions/setup-node@${pinnedActions.setupNode} # v6`));
  assert.match(publishWorkflowSource, new RegExp(`expo/expo-github-action@${pinnedActions.expo} # v9`));
  assert.match(publishWorkflowSource, /eas-version: 21\.4\.0/);
  assert.match(publishWorkflowSource, /node mobile\/scripts\/verify-release-integrity\.cjs --repository-root \./);
  assert.match(publishWorkflowSource, /python -m pip install --requirement backend\/requirements\.txt/);
  assert.match(publishWorkflowSource, /working-directory: mobile[\s\S]*?run: npm ci/);
  assert.match(publishWorkflowSource, /run: npm run verify:preview/);
  assert.match(
    publishWorkflowSource,
    new RegExp(`run: npm run verify:preview[\\s\\S]*?expo/expo-github-action@${pinnedActions.expo}[\\s\\S]*?publish-preview\\.ps1`),
    'No Expo credential may be initialized before dependency installation and repository verification finish.',
  );
  assert.match(publishWorkflowSource, /publish-preview\.ps1 -Message \$env:RELEASE_MESSAGE/);
  assert.doesNotMatch(publishWorkflowSource, /run:\s*(?:npx\s+)?eas(?:-cli)?\s+update/);
});

test('a Preview run whose main moved stops early and requeues the newer head instead of failing late', () => {
  const checkpointSource = fs.readFileSync(path.join(repositoryRoot, 'mobile/scripts/preview-main-checkpoint.ps1'), 'utf8');
  assert.match(checkpointSource, /ls-remote --exit-code origin refs\/heads\/main/);
  assert.match(checkpointSource, /PREVIEW_SUPERSEDED_BY=\$remoteMain/);
  assert.doesNotMatch(checkpointSource, /EXPO_TOKEN|eas /);

  // The first check runs right after checkout, and again before each long step.
  const checkpoints = [...publishWorkflowSource.matchAll(/preview-main-checkpoint\.ps1 -Stage '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(checkpoints, ['start', 'backend tests', 'Cloudflare verification', 'Expo publication']);
  assert.ok(publishWorkflowSource.indexOf("-Stage 'start'") < publishWorkflowSource.indexOf('actions/setup-python@'));
  assert.ok(publishWorkflowSource.indexOf("-Stage 'backend tests'") < publishWorkflowSource.indexOf('python -m unittest discover'));
  assert.ok(publishWorkflowSource.indexOf("-Stage 'Expo publication'") < publishWorkflowSource.indexOf('expo/expo-github-action@'));

  // Once superseded, nothing else in the publish job runs, the publisher above all.
  const publishJob = publishWorkflowSource.slice(
    publishWorkflowSource.indexOf('  publish:\n'),
    publishWorkflowSource.indexOf('  follow-main:\n'),
  );
  const steps = publishJob.split('\n      - name: ').slice(1);
  for (const step of steps) {
    if (/actions\/checkout@|-Stage 'start'|actions\/upload-artifact@/.test(step)) continue;
    assert.match(step, /if: \$\{\{ (?:!cancelled\(\) && )?env\.PREVIEW_SUPERSEDED_BY == '' \}\}/, `Step must skip once main moved: ${step.split('\n')[0]}`);
  }
  // The exact-head check right before publishing stays in force.
  assert.match(publishScriptSource, /main avanzó a/);

  // The follow-up only dispatches this protected workflow from main; it never
  // receives the Expo credential and never publishes.
  const followJob = publishWorkflowSource.slice(publishWorkflowSource.indexOf('  follow-main:\n'));
  assert.match(followJob, /needs: publish/);
  assert.match(followJob, /needs\.publish\.outputs\.superseded_by != ''/);
  assert.match(followJob, /permissions:\s*\n\s*actions: write\s*\n\s*contents: read/);
  assert.match(followJob, /gh workflow run publish-preview\.yml --ref main/);
  assert.match(followJob, /select\(\.status != "completed"\)/, 'A head already queued or running is not dispatched twice.');
  assert.doesNotMatch(followJob, /EXPO_TOKEN|eas |environment:/);
  assert.match(publishWorkflowSource, /^permissions:\s*\n\s*contents: read/m);
});

test('the publisher fails closed outside the exact GitHub release authority', () => {
  for (const requiredVariable of [
    'GITHUB_ACTIONS',
    'RUNNER_OS',
    'GITHUB_EVENT_NAME',
    'GITHUB_REF',
    'GITHUB_REF_PROTECTED',
    'GITHUB_REPOSITORY',
    'GITHUB_WORKFLOW_REF',
    'GITHUB_SHA',
    'EXPO_TOKEN',
    'EXPO_PUBLIC_RELEASE_COMMIT',
    'SHARED_BACKEND_STATUS_URL',
  ]) {
    assert.match(publishScriptSource, new RegExp(`-Name '${requiredVariable}'`));
  }

  assert.match(publishScriptSource, /refs\/heads\/main/);
  assert.match(publishScriptSource, /main debe tener protección o un ruleset activo/);
  assert.match(publishScriptSource, /\.github\/workflows\/publish-preview\.yml@refs\/heads\/main/);
  assert.match(publishScriptSource, /rev-parse HEAD/);
  assert.match(publishScriptSource, /ls-remote --exit-code origin refs\/heads\/main/);
  assert.match(publishScriptSource, /EXPO_PUBLIC_RELEASE_COMMIT debe ser exactamente GITHUB_SHA/);
  assert.match(releaseGuardSource, /function Assert-SharedBackendRelease/);
  assert.match(releaseGuardSource, /\/api\/release\/status/);
  assert.match(releaseGuardSource, /refs\/heads\/main:refs\/remotes\/origin\/main/);
  assert.match(releaseGuardSource, /\[string\]::Equals\(\$ExpectedCommit, \$remoteMainCommit/);
  assert.match(releaseGuardSource, /\$observedEnvironment -ceq 'production'/);
  assert.match(releaseGuardSource, /\$observedBranch -ceq 'main'/);
  assert.match(releaseGuardSource, /\.Replace\("`r`n", "`n"\)/);
  assert.match(releaseGuardSource, /catalog_sha256/);
  assert.match(releaseGuardSource, /audio\.ready/);
  // Render only rebuilds on backend/ changes, so the shared service can sit on an
  // earlier main commit that no push will advance. An older deploy is allowed
  // only when it is main history and its backend tree matches the candidate
  // exactly; drop either check and the guard would wave through a stale backend.
  assert.match(releaseGuardSource, /function Test-SharedBackendCommit/);
  assert.match(releaseGuardSource, /merge-base --is-ancestor \$ObservedCommit \$CandidateCommit/);
  assert.match(
    releaseGuardSource,
    /diff --quiet \$ObservedCommit \$CandidateCommit -- backend docs\/product\/course-audio-upload-manifest\.json/,
    'An earlier deploy is only acceptable when the backend and its pinned Cloudflare inventory are byte-identical.',
  );
  assert.match(
    releaseGuardSource,
    /\(Test-SharedBackendCommit -ObservedCommit \$observedCommit -CandidateCommit \$remoteMainCommit\) -and/,
    'The readiness loop must gate on the shared backend commit check.',
  );
  assert.match(publishScriptSource, /Assert-SharedBackendRelease/);
  assert.doesNotMatch(publishScriptSource, /reconciliado en main/);
  assert.doesNotMatch(publishScriptSource, /rev-parse --short=7 HEAD/);
  assert.match(publishScriptSource, /eas update --channel preview[\s\S]*?--non-interactive/);
});

test('a direct local publisher invocation stops before any Expo command', () => {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      path.join(repositoryRoot, 'mobile/scripts/publish-preview.ps1'),
      '-Message',
      'authority-wiring-test',
    ],
    {
      cwd: path.join(repositoryRoot, 'mobile'),
      encoding: 'utf8',
      env: {
        ...process.env,
        GITHUB_ACTIONS: 'false',
      },
    },
  );

  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  assert.notEqual(result.status, 0);
  assert.match(output, /Preview solamente se publica mediante GitHub Actions/);
  assert.doesNotMatch(output, /Publicando solamente en Preview/);
});

test('the publisher verifies Expo reports the same GitHub commit after upload', () => {
  assert.match(publishScriptSource, /function Assert-PublishedPreviewCommit/);
  assert.match(publishScriptSource, /eas update:list --branch preview --limit 1 --non-interactive --json/);
  assert.match(publishScriptSource, /eas update:view \$observedGroup --json/);
  assert.match(publishScriptSource, /PSObject\.Properties\['gitCommitHash'\]/);
  assert.match(publishScriptSource, /\$observedPlatforms -contains 'android'/);
  assert.match(publishScriptSource, /\$observedPlatforms -contains 'ios'/);
  assert.match(publishScriptSource, /Assert-PublishedPreviewCommit -ExpectedCommit \$releaseCommit/);
});

function withNativeExportFixture(run) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'spanglish-native-export-test-'));
  const metadata = { version: 0, bundler: 'metro', fileMetadata: {} };
  for (const platform of ['android', 'ios']) {
    metadata.fileMetadata[platform] = { bundle: `${platform}.hbc`, assets: [{ path: 'asset.png', ext: 'png' }] };
    fs.writeFileSync(path.join(directory, `${platform}.hbc`), 'native bundle fixture');
  }
  fs.writeFileSync(path.join(directory, 'asset.png'), 'asset fixture');
  const writeMetadata = () => fs.writeFileSync(path.join(directory, 'metadata.json'), JSON.stringify(metadata));
  writeMetadata();
  try { run(directory, metadata, writeMetadata); }
  finally { fs.rmSync(directory, { recursive: true, force: true }); }
}

test('native export accepts 1000 total assets including the launch bundle and rejects 1001 on either platform', () => {
  for (const platform of ['android', 'ios']) {
    withNativeExportFixture((directory, metadata, writeMetadata) => {
      metadata.fileMetadata[platform].assets = Array.from({ length: 999 }, () => ({ path: 'asset.png', ext: 'png' }));
      writeMetadata();
      assert.doesNotThrow(() => assertNativeExport(directory));
      metadata.fileMetadata[platform].assets.push({ path: 'asset.png', ext: 'png' });
      writeMetadata();
      assert.throws(() => assertNativeExport(directory), new RegExp(`${platform} export contains 1001 assets`));
    });
  }
});

test('native export requests both native bundles in the Preview environment without loading local dotenv', () => {
  withNativeExportFixture(directory => {
    const commit = 'a'.repeat(40);
    let calls = 0;
    exportNativePreview({
      outputDirectory: directory,
      environment: { APP_VARIANT: 'preview', GITHUB_SHA: commit, EXPO_PUBLIC_RELEASE_COMMIT: commit, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: 'public-key-fixture' },
      run(executable, args, options) {
        calls += 1;
        assert.equal(executable, process.execPath);
        assert.deepEqual(args.slice(1), ['export', '--platform', 'android', '--platform', 'ios', '--output-dir', directory, '--source-maps', '--dump-assetmap', '--clear']);
        assert.equal(options.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY, 'public-key-fixture');
        assert.equal(options.env.EXPO_PUBLIC_RELEASE_COMMIT, commit);
        assert.equal(options.env.APP_VARIANT, 'preview');
        assert.equal(options.env.EXPO_NO_DOTENV, '1');
        return { status: 0 };
      },
    });
    assert.equal(calls, 1);
  });
  assert.match(publishScriptSource, /eas env:exec preview 'node scripts\/export-native-preview\.cjs' --non-interactive/);
  assert.match(publishScriptSource, /eas update --channel preview --environment preview --platform all --skip-bundler --input-dir dist/);
  assert.match(publishScriptSource, /export-native-preview\.cjs'[\s\S]*?Assert-GitHubPreviewPublishAuthority[\s\S]*?eas update --channel preview/);
});

test('Android preflight enforces the same asset limit before protected publication', () => {
  withNativeExportFixture((directory, metadata, writeMetadata) => {
    delete metadata.fileMetadata.ios;
    metadata.fileMetadata.android.assets = Array.from({ length: 999 }, () => ({ path: 'asset.png', ext: 'png' }));
    writeMetadata();
    assert.doesNotThrow(() => assertNativeExport(directory, ['android']));
    assert.throws(() => assertNativeExport(directory), /exactly Android and iOS/);
    metadata.fileMetadata.android.assets.push({ path: 'asset.png', ext: 'png' });
    writeMetadata();
    assert.throws(() => assertNativeExport(directory, ['android']), /1001 assets/);
  });
  const preflight = fs.readFileSync(path.join(__dirname, '../scripts/verify-preview.ps1'), 'utf8');
  assert.match(preflight, /export-native-preview\.cjs'\) --check-android \$exportDirectory/);
});

test('a failed export or a mismatched release identity cannot continue', () => {
  const commit = 'a'.repeat(40);
  const environment = { APP_VARIANT: 'preview', GITHUB_SHA: commit, EXPO_PUBLIC_RELEASE_COMMIT: commit };
  for (const invalid of [{ ...environment, APP_VARIANT: 'production' }, { ...environment, EXPO_PUBLIC_RELEASE_COMMIT: 'b'.repeat(40) }, { ...environment, GITHUB_SHA: '' }]) {
    assert.throws(() => exportNativePreview({ environment: invalid, run() { assert.fail('must not start Expo'); } }), /exact GitHub commit/);
  }
  assert.throws(() => exportNativePreview({ environment, run: () => ({ status: 1 }) }), /export failed/);
});

test('native export validation rejects missing platforms, unexpected web, absent bundles and escaping asset paths', () => {
  withNativeExportFixture(directory => assert.doesNotThrow(() => assertNativeExport(directory)));
  for (const mutate of [
    metadata => { delete metadata.fileMetadata.ios; },
    metadata => { metadata.fileMetadata.web = { bundle: 'web.js', assets: [] }; },
    metadata => { metadata.fileMetadata.ios.bundle = 'missing.hbc'; },
    metadata => { metadata.fileMetadata.ios.assets[0].path = '../outside.png'; },
    metadata => { delete metadata.fileMetadata.ios.assets; },
  ]) {
    withNativeExportFixture((directory, metadata, writeMetadata) => {
      mutate(metadata);
      writeMetadata();
      assert.throws(() => assertNativeExport(directory));
    });
  }
});

test('Preview uses human-review advisories without introducing a preapproval gate', () => {
  assert.equal(
    mobilePackage.scripts['verify:preview'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-preview.ps1',
  );
  assert.match(previewVerifierSource, /\[string\]\$ReviewPolicy = 'Preview'/);
  assert.match(
    previewVerifierSource,
    /validate_lesson_cards\.py[\s\S]*?--semantic-review-policy \$semanticReviewPolicy/,
  );
  assert.match(
    previewVerifierSource,
    /verify-interaction-paths\.ps1[\s\S]*?-ReviewPolicy \$ReviewPolicy/,
  );
  assert.match(interactionVerifierSource, /\[string\]\$ReviewPolicy = 'Production'/);
  assert.match(
    interactionVerifierSource,
    /\$fourCardReviewArguments \+= '--allow-pending-review'/,
  );
  assert.match(
    semanticValidatorSource,
    /allow_stale_render_signatures=True/,
  );
  assert.match(
    projectGuardrailsSource,
    /Human pre-approval is not a default prerequisite[\s\S]*?only when the user explicitly requests it before implementation begins/,
  );
  assert.match(
    releaseGuideSource,
    /No se requiere una preaprobación humana[\s\S]*?Solamente se agrega una preaprobación cuando Horace la pide explícitamente antes de comenzar el cambio/,
  );
});

test('Production promotion verifies integrity and user approval of the exact Preview commit', () => {
  assert.equal(
    mobilePackage.scripts['verify:production'],
    'powershell -NoProfile -ExecutionPolicy Bypass -File scripts/verify-preview.ps1 -ReviewPolicy Production',
  );
  assert.match(promoteScriptSource, /Assert-CleanReleaseCommit/);
  assert.match(promoteScriptSource, /Assert-GitHubProductionPublishAuthority/);
  assert.match(promoteScriptSource, /refs\/heads\/main/);
  assert.match(promoteScriptSource, /publish-production\.yml@refs\/heads\/main/);
  assert.match(promoteScriptSource, /ls-remote --exit-code origin refs\/heads\/main/);
  assert.match(promoteScriptSource, /Assert-MainReleaseLineage/);
  const promotionBody = promoteScriptSource.slice(promoteScriptSource.indexOf('$authority = Assert-GitHubProductionPublishAuthority'));
  assert.ok(
    promotionBody.indexOf('Assert-TestedPreviewGroup') < promotionBody.indexOf('npm.cmd run verify:production'),
    'The group approved by the user must be verified before promotion preflight.',
  );
  assert.match(promoteScriptSource, /Assert-SharedBackendRelease/);
  assert.match(promoteScriptSource, /npm\.cmd run verify:production/);
  assert.match(promoteScriptSource, /eas update:view \$ExpectedGroup --json/);
  assert.match(promoteScriptSource, /PSObject\.Properties\['gitCommitHash'\]/);
  assert.match(promoteScriptSource, /\$observedPlatforms -contains 'android'/);
  assert.match(promoteScriptSource, /\$observedPlatforms -contains 'ios'/);
  assert.match(
    promoteScriptSource,
    /npm\.cmd run verify:production[\s\S]*?Assert-SharedBackendRelease[\s\S]*?Assert-TestedPreviewGroup[\s\S]*?eas update:republish[\s\S]*?Assert-PublishedProductionCommit/,
    'Content integrity and immutable Preview binding must finish before promotion.',
  );
});

test('Production uses the EAS executable pinned by the protected workflow for every Expo operation', () => {
  assert.match(productionWorkflowSource, /eas-version: 21\.4\.0/);
  assert.doesNotMatch(promoteScriptSource, /\bnpx\b|\beas-cli\b/);
  assert.match(promoteScriptSource, /& eas update:republish --group \$GroupId --destination-channel production[^\r\n]+--non-interactive/);
  assert.deepEqual(
    [...promoteScriptSource.matchAll(/& eas (update:[a-z]+)/g)].map(match => match[1]),
    ['update:list', 'update:view', 'update:list', 'update:view', 'update:republish'],
  );
});

test('Production preflight preserves npm arguments on Windows and blocks on a failed check', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'spanglish-npm-preflight-'));
  const argumentsPath = path.join(directory, 'arguments.txt');
  // npm.ps1 takes precedence over npm.cmd for an unqualified npm invocation.
  // Node 24.3.0's PowerShell wrapper misparses the call operator as "pm".
  fs.writeFileSync(path.join(directory, 'npm.ps1'), "throw 'Unexpected npm PowerShell wrapper.'\n");
  fs.writeFileSync(path.join(directory, 'npm.cmd'), [
    '@echo off',
    '> "%PRODUCTION_PREFLIGHT_ARGUMENTS%" echo %*',
    'exit /b %PRODUCTION_PREFLIGHT_EXIT_CODE%',
    '',
  ].join('\r\n'));
  try {
    for (const exitCode of [0, 37]) {
      const result = spawnSync('pwsh.exe', ['-NoProfile', '-Command', `
        $ErrorActionPreference = 'Stop'
        . $env:PRODUCTION_PREFLIGHT_GUARD
        $tokens = $null
        $parseErrors = $null
        $ast = [System.Management.Automation.Language.Parser]::ParseFile(
          $env:PRODUCTION_PREFLIGHT_SCRIPT, [ref]$tokens, [ref]$parseErrors)
        if ($parseErrors.Count) { throw 'Production script does not parse.' }
        $command = $ast.Find({ param($item)
          $item -is [System.Management.Automation.Language.CommandAst] -and
          $item.GetCommandName() -eq 'Invoke-CheckedCommand' -and
          $item.Extent.Text -match 'verify:production'
        }, $true)
        if (-not $command) { throw 'Production preflight is missing.' }
        try {
          & ([scriptblock]::Create($command.Extent.Text))
          $outcome = @{ accepted = $true; error = '' }
        } catch {
          $outcome = @{ accepted = $false; error = $_.Exception.Message }
        }
        ConvertTo-Json -InputObject $outcome -Compress
      `], { encoding: 'utf8', env: {
        ...Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase() !== 'path')),
        Path: `${directory}${path.delimiter}${process.env.Path || process.env.PATH}`,
        PRODUCTION_PREFLIGHT_GUARD: path.join(repositoryRoot, 'mobile/scripts/release-guard.ps1'),
        PRODUCTION_PREFLIGHT_SCRIPT: path.join(repositoryRoot, 'mobile/scripts/promote-preview.ps1'),
        PRODUCTION_PREFLIGHT_ARGUMENTS: argumentsPath,
        PRODUCTION_PREFLIGHT_EXIT_CODE: String(exitCode),
      } });
      assert.equal(result.status, 0, result.stderr);
      const outcome = JSON.parse(result.stdout);
      assert.equal(outcome.accepted, exitCode === 0, outcome.error);
      assert.equal(fs.readFileSync(argumentsPath, 'utf8').trim(), 'run verify:production');
      if (exitCode !== 0) assert.match(outcome.error, /Falló la integridad de contenido o el preflight de Production/);
    }
  } finally {
    assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('Production group binding rejects an old group, wrong commit, wrong branch and missing platform', () => {
  const commit = 'a'.repeat(40);
  const group = '11111111-1111-1111-1111-111111111111';
  const android = { platform: 'android', gitCommitHash: commit, branch: 'preview', group };
  const ios = { ...android, platform: 'ios' };
  const cases = [
    { name: 'exact approved Preview', latest: group, updates: [android, ios], accepted: true },
    { name: 'old group', latest: '22222222-2222-2222-2222-222222222222', updates: [android, ios], accepted: false },
    { name: 'wrong commit', latest: group, updates: [android, { ...ios, gitCommitHash: 'b'.repeat(40) }], accepted: false },
    { name: 'wrong branch', latest: group, updates: [android, { ...ios, branch: 'production' }], accepted: false },
    { name: 'wrong group detail', latest: group, updates: [android, { ...ios, group: 'other' }], accepted: false },
    { name: 'missing iOS', latest: group, updates: [android], accepted: false },
    { name: 'missing metadata', latest: group, updates: [{ platform: 'android' }, ios], accepted: false },
    { name: 'empty group', latest: group, updates: [], accepted: false },
  ];
  // The protected publisher runs under pwsh, whose JSON arrays are enumerated.
  const result = spawnSync('pwsh.exe', ['-NoProfile', '-Command', `
    $source = Get-Content -Raw -LiteralPath $env:PRODUCTION_GROUP_TEST_SCRIPT
    $tokens = $null
    $parseErrors = $null
    $ast = [System.Management.Automation.Language.Parser]::ParseInput($source, [ref]$tokens, [ref]$parseErrors)
    if ($parseErrors.Count) { throw 'Production script does not parse.' }
    $functionAst = $ast.Find({ param($item)
      $item -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $item.Name -eq 'Assert-TestedPreviewGroup'
    }, $true)
    Invoke-Expression $functionAst.Extent.Text
    function npx { throw 'Production must use the EAS executable installed by CI.' }
    function eas {
      if ($args -contains 'update:list') {
        $response = @{ currentPage = @(@{ group = $script:groupCase.latest }) }
      } else { $response = @($script:groupCase.updates) }
      $global:LASTEXITCODE = 0
      ConvertTo-Json -InputObject $response -Depth 8 -Compress
    }
    $cases = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $results = foreach ($case in $cases) {
      $script:groupCase = $case
      try {
        Assert-TestedPreviewGroup -ExpectedGroup $env:PRODUCTION_GROUP_TEST_ID -ExpectedCommit $env:PRODUCTION_GROUP_TEST_COMMIT 6>$null
        $accepted = $true
      } catch {
        $accepted = $false
        if ($case.accepted) { [Console]::Error.WriteLine($_.Exception.Message) }
      }
      [pscustomobject]@{ name = $case.name; accepted = $accepted }
    }
    ConvertTo-Json -InputObject @($results) -Compress
  `], { encoding: 'utf8', input: JSON.stringify(cases), env: {
    ...process.env,
    PRODUCTION_GROUP_TEST_SCRIPT: path.join(repositoryRoot, 'mobile/scripts/promote-preview.ps1'),
    PRODUCTION_GROUP_TEST_ID: group,
    PRODUCTION_GROUP_TEST_COMMIT: commit,
  } });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), cases.map(({ name, accepted }) => ({ name, accepted })), result.stderr);
});

test('readiness summaries and review inventories run before the Expo credential is available', () => {
  for (const workflow of [integritySource, publishWorkflowSource]) {
    assert.match(workflow, /report_release_readiness\.py[\s\S]*?--verification-status "\$\{\{ job\.status \}\}"/);
    assert.match(workflow, /actions\/upload-artifact@b7c566a772e6b6bfb58ed0dc250532a479d7789f # v6/);
    assert.match(workflow, /if: \$\{\{ !cancelled\(\)(?: && env\.PREVIEW_SUPERSEDED_BY == '')? \}\}/);
  }
  assert.ok(publishWorkflowSource.indexOf('report_release_readiness.py') < publishWorkflowSource.indexOf('expo/expo-github-action@'));
  assert.match(publishScriptSource, /\$verifiedGroup = Assert-PublishedPreviewCommit/);
  assert.match(publishScriptSource, /Expo Group ID: \$verifiedGroup/);
});

test('main is the only active integration and release branch', () => {
  for (const [name, source] of [
    ['AGENTS.md', agentsSource],
    ['Preview workflow', publishWorkflowSource],
    ['Production workflow', productionWorkflowSource],
    ['integrity workflow', integritySource],
    ['Preview publisher', publishScriptSource],
    ['Production publisher', promoteScriptSource],
    ['release guide', releaseGuideSource],
    ['hygiene guide', hygieneGuideSource],
    ['audio operations guide', audioOperationsSource],
    ['hygiene auditor', hygieneScriptSource],
    ['audio exporter', audioExporterSource],
    ['backend release status', backendMainSource],
  ]) {
    assert.doesNotMatch(source, /release\/preview/, `${name} must not depend on a release branch.`);
  }
  // The audio catalog is bound to the candidate's content, never to a commit ID
  // that a squash merge would leave unreachable from main.
  assert.match(audioExporterSource, /DEFAULT_SOURCE_REF = "working-tree"/);
  assert.match(audioExporterSource, /"source_sha256": source_sha256\(lessons_text\)/);
  assert.doesNotMatch(audioExporterSource, /"source_commit"/);
  assert.match(hygieneScriptSource, /fully merged\/superseded; delete remote branch/);
  assert.match(agentsSource, /Every task branch must target a pull request into current `main`/);
});

test('Production publication is manual, confirmed, serialized, and sourced only from protected main', () => {
  assert.match(productionWorkflowSource, /on:\s*\n\s*workflow_dispatch:/);
  assert.doesNotMatch(productionWorkflowSource, /\n\s+(?:push|pull_request|schedule):/);
  assert.match(productionWorkflowSource, /confirmed:[\s\S]*?type: boolean/);
  assert.match(productionWorkflowSource, /refs\/heads\/main/);
  assert.match(productionWorkflowSource, /github\.ref_protected/);
  assert.match(productionWorkflowSource, /cancel-in-progress: false/);
  assert.match(productionWorkflowSource, /environment:\s*\n\s*name: preview-release/);
  assert.match(productionWorkflowSource, /run: npm run verify:production/);
  assert.match(
    productionWorkflowSource,
    new RegExp(`run: npm run verify:production[\\s\\S]*?expo/expo-github-action@${pinnedActions.expo} # v9[\\s\\S]*?promote-preview\\.ps1`),
    'Content integrity must finish before the Expo credential is initialized.',
  );
  assert.equal(
    productionWorkflowSource.match(/\$\{\{ secrets\.EXPO_TOKEN \}\}/g)?.length,
    2,
    'Only the pinned Expo setup action and final production publisher may receive EXPO_TOKEN.',
  );
  assert.match(productionWorkflowSource, /-Confirmation \$env:PRODUCTION_CONFIRMATION/);
  assert.match(productionWorkflowSource, /SHARED_BACKEND_STATUS_URL: https:\/\/learnenglish-fxki\.onrender\.com\/api\/release\/status/);
  assert.doesNotMatch(productionWorkflowSource, /run:\s*(?:npx\s+)?eas(?:-cli)?\s+update/);
});

test('a direct local Production publisher invocation stops before any Expo command', () => {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      path.join(repositoryRoot, 'mobile/scripts/promote-preview.ps1'),
      '-GroupId',
      '11111111-1111-1111-1111-111111111111',
      '-Confirmation',
      'PUBLISH PRODUCTION',
    ],
    {
      cwd: path.join(repositoryRoot, 'mobile'),
      encoding: 'utf8',
      env: {
        ...process.env,
        GITHUB_ACTIONS: 'false',
      },
    },
  );

  const output = `${result.stdout || ''}\n${result.stderr || ''}`;
  assert.notEqual(result.status, 0);
  assert.match(output, /Production solamente se publica mediante GitHub Actions/);
  assert.doesNotMatch(output, /Enviando el bundle probado a Production/);
});

test('CODEOWNERS protects the complete mobile release trust boundary', () => {
  for (const protectedPath of [
    '/.github/CODEOWNERS',
    '/.github/workflows/',
    '/render.yaml',
    '/docs/maintenance/repository-hygiene.md',
    '/docs/operations/persistent-course-audio.md',
    '/mobile/release-integrity.json',
    '/scripts/validate_lesson_cards.py',
    '/scripts/report_release_readiness.py',
    '/scripts/a1_media_runtime_contracts.py',
    '/scripts/audit-repository-hygiene.ps1',
    '/scripts/export_persistent_audio_catalog.py',
    '/mobile/scripts/promote-preview.ps1',
    '/mobile/scripts/publish-preview.ps1',
    '/mobile/scripts/preview-main-checkpoint.ps1',
    '/mobile/scripts/export-native-preview.cjs',
    '/mobile/scripts/release-guard.ps1',
    '/mobile/scripts/verify-interaction-paths.ps1',
    '/mobile/scripts/verify-preview.ps1',
    '/mobile/scripts/verify-release-integrity.cjs',
    '/backend/app/main.py',
    '/backend/app/persistent_audio_assets.py',
    '/backend/app/cloudflare_media.py',
    '/backend/tests/test_cloudflare_media.py',
    '/docs/product/course-audio-upload-manifest.json',
    '/docs/product/media-upload-manifest.json',
    '/scripts/verify_cloudflare_media.py',
    '/scripts/check_content_upload_record.py',
    '/backend/tests/test_release_status.py',
    '/mobile/tests/four-card-media-review.test.cjs',
    '/mobile/tests/preview-release-authority.test.cjs',
    '/mobile/tests/preview-release-lineage.test.cjs',
  ]) {
    assert.match(codeownersSource, new RegExp(`^${protectedPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+@horaceheights$`, 'm'));
  }
});
