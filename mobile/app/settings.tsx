import { useState } from 'react';
import { Alert, Linking, Switch, Text, View } from 'react-native';
import Constants from 'expo-constants';
import { SITE_URL, api, type AlertChoice, type Alerts, type Me } from '../src/api';
import { useAuth } from '../src/auth';
import { registerForPush } from '../src/push';
import { useLoad } from '../src/useLoad';
import { Button, Card, ErrorBox, H2, Loading, Muted, Screen, styles } from '../src/ui';
import { colors, space } from '../src/theme';

function Choice({
  text,
  label,
  value,
  onChange,
  disabled,
}: {
  text: string;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
      <Switch
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.brand }}
        accessibilityLabel={label}
      />
      <Muted>{text}</Muted>
    </View>
  );
}

/** One alert: its name, when it comes, and its two switches. */
function AlertRow({
  alert,
  pushAllowed,
  onChange,
}: {
  alert: AlertChoice;
  pushAllowed: boolean;
  onChange: (patch: Partial<Pick<AlertChoice, 'push' | 'email'>>) => void;
}) {
  return (
    <View style={{ paddingVertical: space(2), gap: space(1) }}>
      <Text style={styles.title}>{alert.label}</Text>
      <Muted>{alert.hint}</Muted>
      <View style={{ flexDirection: 'row', gap: space(6), marginTop: space(1) }}>
        <Choice
          text="Push"
          label={`${alert.label} by push`}
          value={alert.push}
          disabled={!pushAllowed}
          onChange={(push) => onChange({ push })}
        />
        <Choice
          text="Email"
          label={`${alert.label} by email`}
          value={alert.email}
          onChange={(email) => onChange({ email })}
        />
      </View>
    </View>
  );
}

export default function Settings() {
  const { signOut } = useAuth();
  const { data, error, reload } = useLoad<Me>('me');
  const alerts = useLoad<Alerts>('alerts');
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  const d = data.device;
  const pushAllowed = d.push || !!alerts.data?.push;

  const change = async (key: string, patch: Partial<Pick<AlertChoice, 'push' | 'email'>>) => {
    if (alerts.data)
      alerts.setData({
        ...alerts.data,
        alerts: alerts.data.alerts.map((a) => (a.key === key ? { ...a, ...patch } : a)),
      });
    try {
      await api('alerts', { [key]: patch });
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
      void alerts.reload();
    }
  };

  return (
    <Screen>
      <Card>
        <Muted>Signed in as</Muted>
        <Text style={styles.title}>{data.email}</Text>
        <Muted>on {d.name}</Muted>
      </Card>

      <H2>My alerts</H2>
      <Card>
        {!pushAllowed && (
          <View style={{ gap: space(3), paddingBottom: space(2) }}>
            <Muted>Notifications are off on this phone: push alerts can't reach it.</Muted>
            <Button
              label="Turn on notifications"
              busy={busy}
              onPress={async () => {
                setBusy(true);
                const ok = await registerForPush(true);
                setBusy(false);
                if (ok) {
                  void reload();
                  void alerts.reload();
                } else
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
        {alerts.data ? (
          alerts.data.alerts.map((a) => (
            <AlertRow
              key={a.key}
              alert={a}
              pushAllowed={pushAllowed}
              onChange={(patch) => void change(a.key, patch)}
            />
          ))
        ) : alerts.error ? (
          <ErrorBox message={alerts.error} onRetry={alerts.reload} />
        ) : (
          <Loading />
        )}
        <Muted style={{ marginTop: space(2) }}>
          Push goes to every phone where you signed in. The same choices are in the web admin, under
          Settings &gt; My alerts.
        </Muted>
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
