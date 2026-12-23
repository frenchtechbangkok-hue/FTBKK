import { useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Device from 'expo-device';
import { SITE_URL, api } from '../src/api';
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

  const verify = async (value = code) => {
    if (value.length !== 6) return;
    setBusy(true);
    setError('');
    try {
      const device = Device.deviceName ?? `${Device.modelName ?? 'Phone'}`;
      const res = await api<{ token: string }>('verify', { email, code: value, device });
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
          style={{ width: 72, height: 72, alignSelf: 'center', borderRadius: 16 }}
          accessibilityLabel="La French Tech Bangkok"
        />
        <Text style={{ fontSize: 24, fontWeight: '700', color: colors.navy, textAlign: 'center' }}>
          {step === 'email' ? 'Sign in' : 'Check your email'}
        </Text>
        {step === 'email' ? (
          <>
            <Muted style={{ textAlign: 'center' }}>We email you a code. No password.</Muted>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={setEmail}
              placeholder="Your email"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoComplete="email"
              autoCorrect={false}
              autoFocus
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
            <Muted style={{ textAlign: 'center' }}>Type the 6-digit code sent to {email}.</Muted>
            <TextInput
              style={[styles.input, { fontSize: 28, letterSpacing: 8, textAlign: 'center' }]}
              value={code}
              onChangeText={(t) => {
                const v = t.replace(/\D/g, '').slice(0, 6);
                setCode(v);
                // The code pasted or filled from the email signs in at once.
                if (v.length === 6 && !busy) void verify(v);
              }}
              placeholder="000000"
              placeholderTextColor={colors.line}
              keyboardType="number-pad"
              textContentType="oneTimeCode"
              autoComplete="one-time-code"
              accessibilityLabel="Code from the email"
              autoFocus
            />
            <Button
              label="Sign in"
              onPress={() => void verify()}
              busy={busy}
              disabled={code.length !== 6}
            />
            <Button
              label="Use another email"
              variant="quiet"
              onPress={() => {
                setCode('');
                setStep('email');
              }}
            />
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
      </KeyboardAvoidingView>
      <View style={{ paddingBottom: space(4), alignItems: 'center', gap: space(1) }}>
        <Muted style={{ fontSize: 13 }}>
          Only for the emails listed in Settings &gt; Mobile app.
        </Muted>
        <Text
          style={{ color: colors.accent, fontSize: 13 }}
          accessibilityRole="link"
          onPress={() => Linking.openURL(`${SITE_URL}/admin`)}
        >
          {`${SITE_URL.replace(/^https:\/\//, '')}/admin`}
        </Text>
      </View>
    </SafeAreaView>
  );
}
