import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Device from 'expo-device';
import { api } from '../src/api';
import { useAuth } from '../src/auth';
import { Button, Muted, styles } from '../src/ui';
import { colors, space } from '../src/theme';
import { registerForPush } from '../src/push';

/** Email, then the 6-digit code the site emails (lib/app-auth.ts). */
export default function SignIn() {
  const { signIn } = useAuth();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const sendCode = async () => {
    setBusy(true);
    setError('');
    try {
      await api('sign-in', { email });
      setStep('code');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      const device = Device.deviceName ?? `${Device.modelName ?? 'Phone'}`;
      const res = await api<{ token: string }>('verify', { email, code, device });
      await signIn(res.token);
      void registerForPush();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.paper }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, padding: space(6), justifyContent: 'center', gap: space(4) }}
      >
        <Image
          source={require('../assets/icon.png')}
          style={{ width: 120, height: 120, alignSelf: 'center' }}
          accessibilityLabel="La French Tech Bangkok"
        />
        <Text style={{ fontSize: 26, fontWeight: '700', color: colors.navy, textAlign: 'center' }}>
          Board admin
        </Text>
        {step === 'email' ? (
          <>
            <Muted style={{ textAlign: 'center' }}>
              Sign in with the email the team added in Settings &gt; Mobile app. We email you a
              code.
            </Muted>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              accessibilityLabel="Email"
              returnKeyType="send"
              onSubmitEditing={sendCode}
            />
            <Button
              label="Email me a code"
              onPress={sendCode}
              busy={busy}
              disabled={!email.includes('@')}
            />
          </>
        ) : (
          <>
            <Muted style={{ textAlign: 'center' }}>
              If {email} can use the app, a 6-digit code is on its way. It works for 10 minutes.
            </Muted>
            <TextInput
              style={[styles.input, { fontSize: 28, letterSpacing: 8, textAlign: 'center' }]}
              value={code}
              onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              placeholderTextColor={colors.line}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              accessibilityLabel="Code from the email"
              autoFocus
            />
            <Button label="Sign in" onPress={verify} busy={busy} disabled={code.length !== 6} />
            <Button label="Use another email" variant="quiet" onPress={() => setStep('email')} />
          </>
        )}
        {error ? (
          <Text
            style={{ color: colors.danger, textAlign: 'center' }}
            accessibilityLiveRegion="polite"
          >
            {error}
          </Text>
        ) : null}
        <View />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
