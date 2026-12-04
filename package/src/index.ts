import { ImagePicker as NativeImagePicker } from './ImagePicker.nitro'
import type {
  CameraPermissionStatus,
  NativeCameraPermission,
  PickedAsset,
  PickedAssetType,
  PickerMediaTypes
} from './ImagePicker.nitro'

export type { CameraPermissionStatus, PickedAssetType }

/** What the library picker offers: `images` (default), `videos` or `all`. */
export type MediaTypeOptions = PickerMediaTypes

/** A picked image or video, copied into the app's cache directory. */
export interface ImagePickerAsset {
  /**
   * A `file://` URI in the app's cache directory. It stays until the system
   * clears the cache: copy it somewhere permanent to keep it.
   */
  uri: string
  /** In pixels, upright: EXIF or video rotation is already applied. */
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

/**
 * How the picker closed. Cancelling isn't an error: `canceled` is true and
 * `assets` is empty. Otherwise `assets` holds what was picked, in order.
 */
export interface ImagePickerResult {
  canceled: boolean
  assets: ImagePickerAsset[]
}

export interface ImageLibraryOptions {
  /** `images` (default), `videos` or `all`. */
  mediaTypes?: MediaTypeOptions
  /** Let the person pick more than one. Default `false`. */
  allowsMultipleSelection?: boolean
  /**
   * With `allowsMultipleSelection`, the most they may pick; `0` (default)
   * for no limit. Android caps it at the system photo picker's limit.
   */
  selectionLimit?: number
  /**
   * Image compression, 0 to 1. At `1` (default) the original file is copied
   * unchanged, so an iPhone photo stays HEIC; below 1 images are re-encoded
   * as JPEG. Videos are always copied unchanged.
   */
  quality?: number
}

export interface CameraOptions {
  /** JPEG compression, 0 to 1. Default `1`. */
  quality?: number
}

/** Expo's `PermissionResponse`. */
export interface PermissionResponse {
  status: CameraPermissionStatus
  /** `status === 'granted'`. */
  granted: boolean
  /**
   * False once the system won't show the prompt again: any denial on iOS,
   * "don't ask again" (or a second denial) on Android. Only the app's page
   * in Settings can change it then.
   */
  canAskAgain: boolean
  /** Camera permissions don't expire. */
  expires: 'never'
}

/** What went wrong, as `ImagePickerError.code`. */
export type ImagePickerErrorCode =
  /** An option is out of range: `quality` outside 0–1, a negative or fractional `selectionLimit`. */
  | 'ERR_INVALID_OPTIONS'
  /** A picker is already open. One opens at a time. */
  | 'ERR_PICKER_BUSY'
  /** A camera permission request is already open (Android). */
  | 'ERR_PERMISSION_BUSY'
  /** No screen is showing to present the picker over. */
  | 'ERR_NO_SCREEN'
  /** The device has no camera, or (Android) no camera app. */
  | 'ERR_NO_CAMERA'
  /**
   * The camera permission isn't granted, or the app doesn't declare it
   * (`NSCameraUsageDescription` on iOS, `android.permission.CAMERA` on Android).
   */
  | 'ERR_CAMERA_PERMISSION'
  /** The app's AndroidManifest.xml lacks the picker's FileProvider (Android camera). */
  | 'ERR_FILE_PROVIDER'
  /** A picked file couldn't be read, decoded, encoded or copied. */
  | 'ERR_FILE'
  /** Anything else the native side reported. */
  | 'ERR_UNKNOWN'

const CODES: ReadonlySet<string> = new Set<ImagePickerErrorCode>([
  'ERR_INVALID_OPTIONS',
  'ERR_PICKER_BUSY',
  'ERR_PERMISSION_BUSY',
  'ERR_NO_SCREEN',
  'ERR_NO_CAMERA',
  'ERR_CAMERA_PERMISSION',
  'ERR_FILE_PROVIDER',
  'ERR_FILE',
  'ERR_UNKNOWN'
])

/** Every rejection from this package is an `ImagePickerError`. */
export class ImagePickerError extends Error {
  readonly code: ImagePickerErrorCode
  /** With `ERR_CAMERA_PERMISSION` from `launchCameraAsync`: the permission as it stood. */
  readonly permission?: PermissionResponse

  constructor(code: ImagePickerErrorCode, message: string, permission?: PermissionResponse) {
    super(message)
    this.name = 'ImagePickerError'
    this.code = code
    if (permission !== undefined) this.permission = permission
  }
}

/**
 * Native errors start with a bracketed code. Nitro prefixes the message with
 * the method on iOS (`ImagePicker.launchCamera(...): `); on Android it is the
 * exception's description, class name and stack trace included.
 */
function toImagePickerError(error: unknown): ImagePickerError {
  if (error instanceof ImagePickerError) return error
  const message = error instanceof Error ? error.message : String(error)
  const firstLine = message.split('\n')[0] ?? message
  const match = /\[(ERR_[A-Z_]+)\]\s*(.*)$/.exec(firstLine)
  if (match && CODES.has(match[1]!)) {
    return new ImagePickerError(match[1] as ImagePickerErrorCode, match[2]!.trim())
  }
  const text = firstLine
    .replace(/^ImagePicker\.\w+\(.*?\):\s*/, '')
    .replace(/^[\w.$]+(Exception|Error):\s*/, '')
  return new ImagePickerError('ERR_UNKNOWN', text)
}

let native: NativeImagePicker | undefined

async function call<T>(run: (picker: NativeImagePicker) => Promise<T>): Promise<T> {
  try {
    native ??= new NativeImagePicker()
    return await run(native)
  } catch (error) {
    throw toImagePickerError(error)
  }
}

function checkQuality(quality: number): void {
  if (!(quality >= 0 && quality <= 1)) {
    throw new ImagePickerError('ERR_INVALID_OPTIONS', `quality must be between 0 and 1, not ${quality}.`)
  }
}

// Copies the native structs into plain objects, leaving out absent fields.
function toResult({ canceled, assets }: { canceled: boolean; assets: PickedAsset[] }): ImagePickerResult {
  return {
    canceled,
    assets: assets.map((asset) => {
      const out: ImagePickerAsset = { uri: asset.uri, width: asset.width, height: asset.height, type: asset.type }
      if (asset.fileName !== undefined) out.fileName = asset.fileName
      if (asset.fileSize !== undefined) out.fileSize = asset.fileSize
      if (asset.mimeType !== undefined) out.mimeType = asset.mimeType
      if (asset.duration !== undefined) out.duration = asset.duration
      return out
    })
  }
}

function toPermission({ status, canAskAgain }: NativeCameraPermission): PermissionResponse {
  return { status, granted: status === 'granted', canAskAgain, expires: 'never' }
}

/**
 * Opens the system photo library picker (`PHPickerViewController` on iOS,
 * the Android photo picker) and resolves once it closes. Needs no
 * permission.
 */
export async function launchImageLibraryAsync(options: ImageLibraryOptions = {}): Promise<ImagePickerResult> {
  const { mediaTypes = 'images', allowsMultipleSelection = false, selectionLimit = 0, quality = 1 } = options
  if (mediaTypes !== 'images' && mediaTypes !== 'videos' && mediaTypes !== 'all') {
    throw new ImagePickerError(
      'ERR_INVALID_OPTIONS',
      `mediaTypes must be images, videos or all, not ${String(mediaTypes)}.`
    )
  }
  if (!Number.isInteger(selectionLimit) || selectionLimit < 0) {
    throw new ImagePickerError(
      'ERR_INVALID_OPTIONS',
      `selectionLimit must be a whole number, 0 or more, not ${selectionLimit}.`
    )
  }
  checkQuality(quality)
  const result = await call((picker) =>
    picker.launchImageLibrary({
      mediaTypes,
      selectionLimit: allowsMultipleSelection ? selectionLimit : 1,
      quality
    })
  )
  return toResult(result)
}

/**
 * Opens the camera to take one photo. When the camera permission hasn't
 * been answered yet, asks for it first; when it's refused, rejects with
 * `ERR_CAMERA_PERMISSION` and the permission in `error.permission`.
 */
export async function launchCameraAsync(options: CameraOptions = {}): Promise<ImagePickerResult> {
  const { quality = 1 } = options
  checkQuality(quality)
  let permission = await getCameraPermissionsAsync()
  if (permission.status === 'undetermined') permission = await requestCameraPermissionsAsync()
  if (!permission.granted) {
    throw new ImagePickerError(
      'ERR_CAMERA_PERMISSION',
      `The camera permission is ${permission.status}.`,
      permission
    )
  }
  return toResult(await call((picker) => picker.launchCamera({ quality })))
}

/** The camera permission's current state, without prompting. */
export async function getCameraPermissionsAsync(): Promise<PermissionResponse> {
  return toPermission(await call((picker) => picker.getCameraPermission()))
}

/**
 * Shows the system camera prompt when it can, and resolves with the state
 * after the person answers, or at once when the system won't prompt.
 */
export async function requestCameraPermissionsAsync(): Promise<PermissionResponse> {
  return toPermission(await call((picker) => picker.requestCameraPermission()))
}
