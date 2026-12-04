import { Android, iOS, type HybridObject } from 'nitro-core'

export * from '#nitro/ImagePicker'

/** What the library picker offers. */
export type PickerMediaTypes = 'images' | 'videos' | 'all'

/** What a picked asset is. */
export type PickedAssetType = 'image' | 'video'

export interface LibraryOptions {
  mediaTypes: PickerMediaTypes
  /** How many the person may pick: 1 for one, 0 for no limit. */
  selectionLimit: number
  /**
   * Image compression, 0 to 1. At 1 the original file is copied as it is
   * (HEIC stays HEIC); below 1 images are re-encoded as JPEG. Videos are
   * always copied.
   */
  quality: number
}

export interface CameraOptions {
  /** JPEG compression, 0 to 1. */
  quality: number
}

/** A picked image or video, copied into the app's cache directory. */
export interface PickedAsset {
  /** A `file://` URI in the app's cache directory. */
  uri: string
  /** In pixels, as displayed: rotation from EXIF or the video's transform is applied. */
  width: number
  height: number
  type: PickedAssetType
  /** The original file name, when the platform gives one. */
  fileName?: string
  /** In bytes, of the copied file. */
  fileSize?: number
  mimeType?: string
  /** A video's length, in milliseconds. */
  duration?: number
}

/** Where the camera permission stands. */
export type CameraPermissionStatus = 'granted' | 'denied' | 'undetermined'

/** The camera permission, as the platform reports it. */
export interface NativeCameraPermission {
  status: CameraPermissionStatus
  /**
   * False once the system won't show the prompt again: any denial on iOS,
   * "don't ask again" (or a second denial) on Android.
   */
  canAskAgain: boolean
}

/** A cancelled picker isn't an error: `canceled` is true and `assets` is empty. */
export interface PickerResult {
  canceled: boolean
  assets: PickedAsset[]
}

/**
 * The system image and video pickers: `PHPickerViewController` and
 * `UIImagePickerController` on iOS, the photo picker and the camera app on
 * Android.
 *
 * Native errors start with a bracketed code, `[ERR_PICKER_BUSY] …`, that
 * the JavaScript API turns into an `ImagePickerError`.
 */
@iOS({ language: 'swift', implementation: { className: 'HybridImagePicker' } })
@Android({ language: 'kotlin', implementation: { className: 'HybridImagePicker' } })
export declare class ImagePicker extends HybridObject {
  public constructor()
  /**
   * Opens the photo library picker and resolves once it closes. Needs no
   * permission. Rejects when no screen is showing or a picker is already
   * open, or when copying a picked file fails.
   */
  launchImageLibrary(options: LibraryOptions): Promise<PickerResult>
  /**
   * Opens the camera to take one photo. Needs the camera permission: ask
   * for it first. Rejects when the device has no camera or the permission
   * isn't granted, and like `launchImageLibrary` otherwise.
   */
  launchCamera(options: CameraOptions): Promise<PickerResult>
  /** The camera permission's current state, without prompting. */
  getCameraPermission(): Promise<NativeCameraPermission>
  /**
   * Shows the system camera prompt when it can, and resolves with the state
   * after the person answers (or at once, when the system won't prompt).
   * Rejects when another request is open, when no screen is showing, or
   * when the app doesn't declare the permission.
   */
  requestCameraPermission(): Promise<NativeCameraPermission>
}
