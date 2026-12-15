import { useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { handleScan, type ScanResult } from '../../src/scan';
import { Button, Loading, Muted } from '../../src/ui';
import { colors, space } from '../../src/theme';

/** Scans ticket QR codes one after the other; each result shows for a moment. */
export default function Scan() {
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<ScanResult | null>(null);
  const last = useRef({ text: '', at: 0 });

  if (!permission) return <Loading />;
  if (!permission.granted)
    return (
      <View style={{ flex: 1, padding: space(6), justifyContent: 'center', gap: space(4) }}>
        <Text style={{ fontSize: 18, color: colors.ink, textAlign: 'center' }}>
          The camera reads the QR code on each ticket.
        </Text>
        {permission.canAskAgain ? (
          <Button label="Allow the camera" onPress={requestPermission} />
        ) : (
          <Muted style={{ textAlign: 'center' }}>
            The camera was refused. Turn it on in the phone's Settings for this app, or search by
            name instead.
          </Muted>
        )}
      </View>
    );

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={({ data }) => {
          const now = Date.now();
          // The same code stays in view for a while: read it once every 3 seconds at most.
          if (data === last.current.text && now - last.current.at < 3000) return;
          last.current = { text: data, at: now };
          const r = handleScan(data);
          void Haptics.notificationAsync(
            r.ok
              ? Haptics.NotificationFeedbackType.Success
              : Haptics.NotificationFeedbackType.Error,
          );
          setResult(r);
        }}
      />
      <View
        accessibilityLiveRegion="polite"
        style={{
          position: 'absolute',
          left: space(4),
          right: space(4),
          bottom: space(10),
          padding: space(4),
          borderRadius: 14,
          backgroundColor: result
            ? result.ok
              ? colors.success
              : colors.danger
            : 'rgba(22,11,71,0.85)',
        }}
      >
        <Text style={{ color: colors.paper, fontSize: 17, fontWeight: '600', textAlign: 'center' }}>
          {result?.message ?? 'Point the camera at the QR code on the ticket.'}
        </Text>
      </View>
    </View>
  );
}
