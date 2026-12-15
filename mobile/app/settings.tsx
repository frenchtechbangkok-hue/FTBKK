import { useState } from 'react';
import { Alert, Linking, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { SITE_URL, api, type Me } from '../src/api';
import { useAuth } from '../src/auth';
import { registerForPush } from '../src/push';
import { useLoad } from '../src/useLoad';
import { Button, Card, ErrorBox, H2, Loading, Muted, Screen, styles } from '../src/ui';
import { colors, space } from '../src/theme';

function Toggle({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={[styles.row, { paddingVertical: space(2) }]}>
      <View style={{ flex: 1 }}>
        <Text style={styles.title}>{label}</Text>
        <Muted>{hint}</Muted>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.brand }}
        accessibilityLabel={label}
      />
    </View>
  );
}

export default function Settings() {
  const { signOut } = useAuth();
  const { data, error, reload, setData } = useLoad<Me>('me');
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  const d = data.device;

  const set = async (patch: Partial<Me['device']>) => {
    setData({ ...data, device: { ...d, ...patch } });
    try {
      await api('device', patch);
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
      void reload();
    }
  };

  return (
    <Screen>
      <Card>
        <Muted>Signed in as</Muted>
        <Text style={styles.title}>{data.email}</Text>
        <Muted>on {d.name}</Muted>
      </Card>

      <H2>Notifications</H2>
      <Card>
        {d.push ? (
          <>
            <Toggle
              label="New to review"
              hint="New members, listing requests and messages, gathered in one notification."
              value={d.notifyWaiting}
              onChange={(v) => set({ notifyWaiting: v })}
            />
            <Toggle
              label="Event today"
              hint="At 9:00 on the day of an event, with its registrations and check-in."
              value={d.notifyEvents}
              onChange={(v) => set({ notifyEvents: v })}
            />
          </>
        ) : (
          <View style={{ gap: space(3) }}>
            <Muted>Notifications are off on this phone.</Muted>
            <Button
              label="Turn on notifications"
              busy={busy}
              onPress={async () => {
                setBusy(true);
                const ok = await registerForPush(true);
                setBusy(false);
                if (ok) void reload();
                else
                  Alert.alert(
                    'Notifications are blocked',
                    'Allow them for this app in the phone settings, then try again.',
                    [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Open settings', onPress: () => Linking.openSettings() },
                    ],
                  );
              }}
            />
          </View>
        )}
      </Card>

      <H2>Website</H2>
      <Card style={{ gap: space(2) }}>
        <Button
          label="Open the web admin"
          variant="secondary"
          onPress={() => Linking.openURL(`${SITE_URL}/admin`)}
        />
        <Muted>
          Everything else (creating events, writing posts, newsletters, settings) stays in the web
          admin.
        </Muted>
      </Card>

      <Button
        label="Sign out"
        variant="danger"
        onPress={() =>
          Alert.alert('Sign out of this phone?', undefined, [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Sign out', style: 'destructive', onPress: () => void signOut() },
          ])
        }
      />
      <Muted style={{ textAlign: 'center', fontSize: 12 }}>
        Version {Constants.expoConfig?.version}
      </Muted>
    </Screen>
  );
}
