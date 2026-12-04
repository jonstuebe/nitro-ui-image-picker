# Changelog

## 0.1.0 — initial release

- `launchImageLibraryAsync`: the system photo library picker (`PHPickerViewController` on iOS, the Android photo picker), for images, videos or both, one or several, with optional JPEG compression.
- `launchCameraAsync`: takes one photo with the system camera, asking for the camera permission first when it hasn't been answered.
- `getCameraPermissionsAsync` / `requestCameraPermissionsAsync`, returning Expo's `PermissionResponse` shape.
- `ImagePickerError` with a typed `code` for every rejection.
- Picked files are copied into the app's cache directory and described with upright pixel size, original file name where the platform gives it, byte size, MIME type and video duration.
