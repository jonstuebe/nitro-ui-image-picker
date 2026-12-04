# nitro-ui-image-picker

`package/` is the published npm package; `example/` is a NitroUI app that uses it.

## Layout

- `package/src/ImagePicker.nitro.ts`: the Nitro spec. `package/src/index.ts`: the public API (plain Promises, `ImagePickerError`).
- `package/ios/`: Swift (`HybridImagePicker`, `MediaFiles`). `package/android/src/main/java/com/margelo/nitro/nitroui/imagepicker/`: Kotlin.
- `package/nitrogen/generated/`: generated bindings. Committed and shipped; never edit by hand.
- `package/nitro.json`: cxxNamespace `nitroui::imagepicker`, Swift module `NitroImagePicker`, Kotlin package `com.margelo.nitro.nitroui.imagepicker`.
- No `android/build.gradle`: the AndroidX libraries the Kotlin uses (activity, fragment, exifinterface) come with the NitroUI runtime.
- Native errors start with a bracketed code (`[ERR_PICKER_BUSY] …`); `src/index.ts` turns them into `ImagePickerError`. Add a new code to both the native message and the `ImagePickerErrorCode` union.

## Regenerate nitrogen

After changing the spec or `nitro.json`:

```sh
cd package
bun install
bun run specs        # nitrogen . --out nitrogen/generated
bun run typecheck
```

Commit the regenerated `nitrogen/generated/`.

## Example app

The example depends on `"nitro-ui-image-picker": "file:../package"`. Bun copies a `file:` dependency, so reinstall after changing the package:

```sh
cd example
rm -rf node_modules/nitro-ui-image-picker && bun install   # runs nitro-ui prepare
bun run typecheck
bun run nitro-ui ios --build-only
bun run nitro-ui android --build-only
```

The example carries the native setup the README describes: `NSCameraUsageDescription` in `ios/NitroUI/Info.plist`; the `CAMERA` permission, the FileProvider and `res/xml/image_picker_file_paths.xml` in `android/app/src/main`.

Native builds are large (about 13 GB). Remove `example/.nitro/build`, `example/.nitro/android`, `example/android/app/build`, `example/android/.gradle`, `example/ios/build` and the `ImagePickerExample-*` DerivedData folder when done.

## Checks before a release

- `bun run typecheck` in `package/` and `example/`.
- Both native builds pass.
- `npm pack --dry-run` in `package/` lists the spec, `src/index.ts`, `ios/`, `android/`, `nitrogen/generated/`, `nitro.json`, `Package.swift`, `README.md` and `LICENSE`, and nothing else.
- `package/README.md` is a copy of the root `README.md`.
