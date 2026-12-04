# nitro-ui-image-picker

Image and video picking for [NitroUI](https://nitro-ui.com) apps on iOS and Android: the photo library picker and the camera.

## Platforms

| Platform | Minimum | Library picker | Camera |
| --- | --- | --- | --- |
| iOS | 16 | `PHPickerViewController` (runs out of process, needs no permission) | `UIImagePickerController` |
| Android | API 26 (Android 8.0) | The system photo picker (`PickVisualMedia`); falls back to the document picker where there is none | The system camera app (`TakePicture`) |

Requires `nitro-core` 1.x and `nitro-ui-renderer` 0.3.

## Install

```sh
bun add nitro-ui-image-picker
# or
npm install nitro-ui-image-picker
```

Then prepare the native projects:

```sh
bun run nitro-ui prepare
```

`nitro-ui prepare` links every dependency whose `nitro.json` is a bare Nitro module, so nothing else needs registering.

## Native setup

The library picker needs no setup on either platform. The camera does.

### iOS

Add a camera usage description to your app's `Info.plist` (`ios/<App>/Info.plist`). Without it iOS terminates the app when the camera prompt would show; `requestCameraPermissionsAsync` rejects with `ERR_CAMERA_PERMISSION` instead.

```xml
<key>NSCameraUsageDescription</key>
<string>Take a photo to attach.</string>
```

No photo library key is needed: `PHPickerViewController` runs out of process and returns only what the person picks.

### Android

In `android/app/src/main/AndroidManifest.xml`, declare the camera permission and feature inside `<manifest>`, and the picker's FileProvider inside `<application>`. The camera app writes its photo through that provider.

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <uses-permission android:name="android.permission.CAMERA" />
  <uses-feature android:name="android.hardware.camera" android:required="false" />

  <application>
    <!-- … your activity … -->
    <provider
      android:name="com.margelo.nitro.nitroui.imagepicker.ImagePickerFileProvider"
      android:authorities="${applicationId}.imagepicker.fileprovider"
      android:exported="false"
      android:grantUriPermissions="true">
      <meta-data
        android:name="android.support.FILE_PROVIDER_PATHS"
        android:resource="@xml/image_picker_file_paths" />
    </provider>
  </application>
</manifest>
```

Create `android/app/src/main/res/xml/image_picker_file_paths.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<paths>
  <cache-path name="image_picker" path="ImagePicker/" />
</paths>
```

The authority must be exactly `${applicationId}.imagepicker.fileprovider`. `ImagePickerFileProvider` is its own `FileProvider` subclass, so it sits beside any other FileProvider in your manifest without the two merging.

The photo picker needs no permission. The camera permission is a runtime permission: `launchCameraAsync` asks for it when it hasn't been answered.

## Usage

```ts
import {
  ImagePickerError,
  launchCameraAsync,
  launchImageLibraryAsync,
} from 'nitro-ui-image-picker'

async function pickAvatar() {
  const result = await launchImageLibraryAsync({ mediaTypes: 'images', quality: 0.8 })
  if (result.canceled) return
  const [photo] = result.assets
  console.log(photo.uri, photo.width, photo.height, photo.fileName)
}

async function takePhoto() {
  try {
    const result = await launchCameraAsync({ quality: 0.7 })
    if (!result.canceled) upload(result.assets[0].uri)
  } catch (error) {
    if (error instanceof ImagePickerError && error.code === 'ERR_CAMERA_PERMISSION') {
      // error.permission.canAskAgain === false: only Settings can change it now.
      showCameraSettingsHint(error.permission)
    } else {
      throw error
    }
  }
}
```

To show a picked image in NitroUI, read its file with `ImageFactory`:

```tsx
import { Image } from 'nitro-ui-renderer'
import { ImageFactory, ImageLoader } from 'nitro-ui-renderer/hybrids'

const loader = new ImageLoader(() =>
  ImageFactory.loadFromFileAsync(decodeURIComponent(asset.uri.replace(/^file:\/\//, '')))
)
// <Image image={loader} resizeMode="contain" layout={{ height: 220 }} />
```

## API

### `launchImageLibraryAsync(options?: ImageLibraryOptions): Promise<ImagePickerResult>`

Opens the system photo library picker and resolves once it closes. Needs no permission.

| Option | Type | Default | |
| --- | --- | --- | --- |
| `mediaTypes` | `'images' \| 'videos' \| 'all'` | `'images'` | What the picker offers. |
| `allowsMultipleSelection` | `boolean` | `false` | Let the person pick more than one. |
| `selectionLimit` | `number` | `0` | With `allowsMultipleSelection`, the most they may pick; `0` for no limit. A whole number, 0 or more. |
| `quality` | `number` | `1` | Image compression, 0 to 1. At `1` the original file is copied unchanged (an iPhone photo stays HEIC); below 1 images are re-encoded as JPEG. Videos are always copied unchanged. |

### `launchCameraAsync(options?: CameraOptions): Promise<ImagePickerResult>`

Opens the camera to take one photo. When the camera permission is `undetermined`, asks for it first; when it isn't granted, rejects with `ERR_CAMERA_PERMISSION` and the permission in `error.permission`.

| Option | Type | Default | |
| --- | --- | --- | --- |
| `quality` | `number` | `1` | JPEG compression, 0 to 1. |

### `getCameraPermissionsAsync(): Promise<PermissionResponse>`

The camera permission's current state, without prompting.

### `requestCameraPermissionsAsync(): Promise<PermissionResponse>`

Shows the system camera prompt when it can, and resolves with the state after the person answers, or at once when the system won't prompt (already granted, or denied for good).

### Types

```ts
interface ImagePickerResult {
  /** True when the person closed the picker without picking. `assets` is then empty. */
  canceled: boolean
  assets: ImagePickerAsset[]
}

interface ImagePickerAsset {
  /** A file:// URI in the app's cache directory (Caches/ImagePicker, cache/ImagePicker). */
  uri: string
  /** In pixels, upright: EXIF or video rotation is already applied. */
  width: number
  height: number
  type: 'image' | 'video'
  /** The original file name, when the platform gives one. */
  fileName?: string
  /** In bytes, of the copied file. */
  fileSize?: number
  mimeType?: string
  /** A video's length, in milliseconds. */
  duration?: number
}

interface PermissionResponse {
  status: 'granted' | 'denied' | 'undetermined'
  granted: boolean
  /** False once the system won't prompt again: only Settings can change it. */
  canAskAgain: boolean
  expires: 'never'
}

type MediaTypeOptions = 'images' | 'videos' | 'all'
type PickedAssetType = 'image' | 'video'
type CameraPermissionStatus = 'granted' | 'denied' | 'undetermined'
```

### `ImagePickerError`

Every rejection is an `ImagePickerError` with a `code`:

| `code` | When |
| --- | --- |
| `ERR_INVALID_OPTIONS` | `quality` outside 0–1, a negative or fractional `selectionLimit`, an unknown `mediaTypes`. Thrown before anything opens. |
| `ERR_PICKER_BUSY` | A picker is already open. One opens at a time. |
| `ERR_PERMISSION_BUSY` | A camera permission request is already open (Android). |
| `ERR_NO_SCREEN` | No screen is showing to present over. |
| `ERR_NO_CAMERA` | The device has no camera, or (Android) no camera app. |
| `ERR_CAMERA_PERMISSION` | The camera permission isn't granted (`error.permission` says how it stands), or the app doesn't declare it. |
| `ERR_FILE_PROVIDER` | Android: the manifest lacks the FileProvider above. |
| `ERR_FILE` | A picked file couldn't be read, decoded, encoded or copied. |
| `ERR_UNKNOWN` | Anything else. |

## Platform differences and known limitations

- **Files are copies in the cache.** Picked media is copied into the app's cache directory, as expo-image-picker does, because the system picker's own files disappear once it returns. The system may clear the cache; move files you want to keep.
- **HEIC at full quality.** At `quality: 1` iOS keeps the original format, so iPhone photos are HEIC (`image/heic`). Pass a quality below 1 to get JPEG.
- **Compression re-encodes.** Below `quality: 1`, images are re-encoded as JPEG and their metadata (EXIF, location) is dropped; the pixels are rotated upright first.
- **Original file names.** On iOS, `fileName` is the asset's original name (`IMG_0005.HEIC`) only when the app already has photo library read access; otherwise it is the picker's suggested name. On Android the system photo picker hides real names (its names are MediaStore ids such as `1000000033.jpg`); the original is read from MediaStore when the app holds the media read permission. This package never asks for library access itself.
- **Camera is photos only.** `launchCameraAsync` takes one photo; video recording isn't supported.
- **Camera permission on Android.** Because `CAMERA` is declared, Android refuses to start the camera app until it's granted. Android doesn't report "don't ask again" directly, so `canAskAgain` is inferred the way react-native-permissions does it (a denial while a rationale was due, or a second denial) and remembered in the app's SharedPreferences.
- **Selection limit on Android.** Above the system photo picker's own maximum (`MediaStore.getPickImagesMaxLimit()`), the limit is dropped and the system maximum applies.
- **Cancel.** A cancelled picker resolves `{ canceled: true, assets: [] }`. (Expo returns `assets: null`.)
- **No editing UI.** There is no crop or edit step (Expo's `allowsEditing`, `aspect`), no base64 and no EXIF output.
- **Simulators.** Simulators before iOS 26 have no camera: `launchCameraAsync` rejects with `ERR_NO_CAMERA`. The iOS 26 simulator has a virtual camera, so the camera screen opens, but it shows no picture and its shutter takes none; Cancel resolves `{ canceled: true }`. Test taking a photo on a device.
- **Activity recreation.** On Android an open picker or permission dialog survives the Activity being recreated (rotation, dark mode): its result is delivered to the new Activity.

## Expo equivalent

This package mirrors a subset of [`expo-image-picker`](https://docs.expo.dev/versions/latest/sdk/imagepicker/): `launchImageLibraryAsync`, `launchCameraAsync`, `getCameraPermissionsAsync` and `requestCameraPermissionsAsync` keep Expo's names and result shape (`canceled`, `assets` with `uri`, `width`, `height`, `type`, `fileName`, `fileSize`, `mimeType`, `duration`). `mediaTypes` is a single string instead of Expo's array, there are no media library permission functions (the picker needs none), and unlike Expo `launchCameraAsync` asks for the camera permission itself when it hasn't been answered.

## License

MIT © 2026 Jon Stuebe
