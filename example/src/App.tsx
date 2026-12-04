// One screen that calls every function in nitro-ui-image-picker and shows the
// results: the library picker in each mode, the camera with its permission,
// and the typed failures. Picked images show through ImageFactory, which
// reads their file:// URIs.
import { useMemo, useRef, useState } from 'react'
import {
  getCameraPermissionsAsync,
  type ImageLibraryOptions,
  type ImagePickerAsset,
  ImagePickerError,
  type ImagePickerResult,
  launchCameraAsync,
  launchImageLibraryAsync,
  type PermissionResponse,
  requestCameraPermissionsAsync
} from 'nitro-ui-image-picker'
import { Image, ScrollView, ScrollViewContent, TapGestureRecognizer, Text, useColorScheme, useSafeAreaInsets, View } from 'nitro-ui-renderer'
import { ImageFactory, ImageLoader } from 'nitro-ui-renderer/hybrids'

type Outcome =
  | { _tag: 'None' }
  | { _tag: 'Busy'; label: string }
  | { _tag: 'Picked'; result: ImagePickerResult }
  | { _tag: 'Failed'; message: string }

const describeError = (error: unknown): string => {
  if (error instanceof ImagePickerError) {
    const permission =
      error.permission === undefined
        ? ''
        : ` (${error.permission.status}, can ask again: ${error.permission.canAskAgain ? 'yes' : 'no — use Settings'})`
    return `${error.code}: ${error.message}${permission}`
  }
  return `Unexpected: ${String(error)}`
}

const describePermission = (response: PermissionResponse) =>
  `Camera: ${response.status}, granted: ${response.granted ? 'yes' : 'no'}, can ask again: ${response.canAskAgain ? 'yes' : 'no'}, expires: ${response.expires}`

const describeOutcome = (outcome: Outcome): string => {
  switch (outcome._tag) {
    case 'None':
      return 'Nothing picked yet.'
    case 'Busy':
      return `${outcome.label}…`
    case 'Picked':
      return outcome.result.canceled
        ? 'Canceled: nothing picked.'
        : `Picked ${outcome.result.assets.length} ${outcome.result.assets.length === 1 ? 'asset' : 'assets'}.`
    case 'Failed':
      return `Failed: ${outcome.message}`
  }
}

const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(2)} MB`

/** `image · 4032×3024 · IMG_0001.HEIC · 2.10 MB · image/heic`. */
const metadata = (asset: ImagePickerAsset): string =>
  [
    asset.type,
    `${Math.round(asset.width)}×${Math.round(asset.height)}`,
    asset.fileName ?? '(no file name)',
    asset.fileSize !== undefined ? megabytes(asset.fileSize) : undefined,
    asset.mimeType,
    asset.duration !== undefined ? `${(asset.duration / 1000).toFixed(1)} s` : undefined
  ]
    .filter((part) => part !== undefined)
    .join(' · ')

function Button({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  const onPressRef = useRef(onPress)
  onPressRef.current = disabled ? () => {} : onPress
  const gestures = useMemo(() => {
    const gesture = new TapGestureRecognizer()
    gesture.onTap = () => onPressRef.current()
    return [gesture]
  }, [])
  return (
    <View
      layout={{ paddingVertical: 12, paddingHorizontal: 16, alignItems: 'center' }}
      style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)', opacity: disabled ? 0.5 : 1 }}
      gestureRecognizers={gestures}
    >
      <Text fontSize={16} color="#0a84ff">
        {label}
      </Text>
    </View>
  )
}

function Line({ text, size = 15, secondary = false }: { text: string; size?: number; secondary?: boolean }) {
  const colorScheme = useColorScheme()
  return (
    <Text fontSize={size} color={secondary ? 0x8e8e93ff : colorScheme === 'dark' ? 'white' : 'black'}>
      {text}
    </Text>
  )
}

function Section({ title }: { title: string }) {
  return (
    <Text fontSize={13} color={0x8e8e93ff} layout={{ marginTop: 12 }}>
      {title}
    </Text>
  )
}

function AssetCard({ asset, index }: { asset: ImagePickerAsset; index: number }) {
  const [load, setLoad] = useState('Loading…')
  const loader = useMemo(
    () =>
      asset.type === 'image'
        ? new ImageLoader(async () => {
            try {
              const image = await ImageFactory.loadFromFileAsync(decodeURIComponent(asset.uri.replace(/^file:\/\//, '')))
              setLoad('Shown from its file:// URI.')
              return image
            } catch (error) {
              setLoad(`Couldn't show it: ${String(error)}`)
              throw error
            }
          })
        : undefined,
    [asset]
  )
  return (
    <View layout={{ gap: 6, marginTop: 8 }}>
      <Line text={`#${index + 1}`} size={13} secondary />
      {loader !== undefined ? (
        <>
          <Image
            image={loader}
            resizeMode="contain"
            layout={{ height: 220 }}
            style={{ cornerRadius: 12, background: 'rgba(120, 120, 128, 0.16)' }}
          />
          <Line text={load} size={13} />
        </>
      ) : (
        <Line text="Videos show as metadata only." size={13} secondary />
      )}
      <Line text={metadata(asset)} />
      <Line text={asset.uri} size={12} secondary />
    </View>
  )
}

export function App() {
  const insets = useSafeAreaInsets()
  const [outcome, setOutcome] = useState<Outcome>({ _tag: 'None' })
  const [permission, setPermission] = useState('Camera permission not checked yet.')
  const busy = outcome._tag === 'Busy'

  const run = (label: string, task: () => Promise<ImagePickerResult>) => {
    setOutcome({ _tag: 'Busy', label })
    task().then(
      (result) => setOutcome({ _tag: 'Picked', result }),
      (error: unknown) => setOutcome({ _tag: 'Failed', message: describeError(error) })
    )
  }
  const pick = (label: string, options: ImageLibraryOptions) => run(label, () => launchImageLibraryAsync(options))
  const checkPermission = (task: () => Promise<PermissionResponse>) =>
    task().then(
      (response) => setPermission(describePermission(response)),
      (error: unknown) => setPermission(describeError(error))
    )

  const assets = outcome._tag === 'Picked' ? outcome.result.assets : []
  return (
    <ScrollView layout={{ flex: 1 }}>
      <ScrollViewContent layout={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 20, paddingHorizontal: 20, gap: 10 }}>
        <Text fontSize={28} color={0x0a84ffff}>
          nitro-ui-image-picker
        </Text>
        <Line
          text="The library picker (PHPicker on iOS, the photo picker on Android) needs no permission. The camera asks for it first."
          secondary
        />

        <Section title="LIBRARY" />
        <Button label="Pick a photo" disabled={busy} onPress={() => pick('Picking a photo', { mediaTypes: 'images' })} />
        <Button
          label="Pick up to 3 photos or videos"
          disabled={busy}
          onPress={() =>
            pick('Picking up to 3', { mediaTypes: 'all', allowsMultipleSelection: true, selectionLimit: 3 })
          }
        />
        <Button
          label="Pick any number of photos"
          disabled={busy}
          onPress={() => pick('Picking photos', { mediaTypes: 'images', allowsMultipleSelection: true })}
        />
        <Button label="Pick a video" disabled={busy} onPress={() => pick('Picking a video', { mediaTypes: 'videos' })} />
        <Button
          label="Pick a photo at quality 0.5 (JPEG)"
          disabled={busy}
          onPress={() => pick('Picking a compressed photo', { mediaTypes: 'images', quality: 0.5 })}
        />

        <Section title="CAMERA" />
        <Button
          label="Take a photo at quality 0.8"
          disabled={busy}
          onPress={() => run('Taking a photo', () => launchCameraAsync({ quality: 0.8 }))}
        />
        <Button label="Get camera permission" onPress={() => checkPermission(getCameraPermissionsAsync)} />
        <Button label="Request camera permission" onPress={() => checkPermission(requestCameraPermissionsAsync)} />
        <Line text={permission} />

        <Section title="TYPED FAILURES" />
        <Button label="Pick at quality 2 (ERR_INVALID_OPTIONS)" onPress={() => pick('Picking', { quality: 2 })} />
        <Button
          label="Pick with selectionLimit -1 (ERR_INVALID_OPTIONS)"
          onPress={() => pick('Picking', { allowsMultipleSelection: true, selectionLimit: -1 })}
        />
        <Button
          label="Pick with selectionLimit 1.5 (ERR_INVALID_OPTIONS)"
          onPress={() => pick('Picking', { allowsMultipleSelection: true, selectionLimit: 1.5 })}
        />
        <Button
          label="Pick with mediaTypes gifs (ERR_INVALID_OPTIONS)"
          onPress={() => pick('Picking', { mediaTypes: 'gifs' as ImageLibraryOptions['mediaTypes'] })}
        />
        <Button
          label="Take a photo at quality -1 (ERR_INVALID_OPTIONS)"
          onPress={() => run('Taking a photo', () => launchCameraAsync({ quality: -1 }))}
        />
        <Button
          label="Open two pickers at once (ERR_PICKER_BUSY)"
          disabled={busy}
          onPress={() => {
            launchImageLibraryAsync().catch(() => {})
            pick('Opening a second picker', {})
          }}
        />

        <Section title="RESULT" />
        <Line text={describeOutcome(outcome)} size={17} />
        {assets.map((asset, index) => (
          <AssetCard key={asset.uri} asset={asset} index={index} />
        ))}
      </ScrollViewContent>
    </ScrollView>
  )
}
