import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { AuthProvider, useAuth } from '../src/auth';
import { Loading } from '../src/ui';
import { colors } from '../src/theme';

/** Where a tapped notification goes (its data.screen, set by the site's lib/app-push.ts). */
function openFromNotification(data: Record<string, unknown> | undefined) {
  const screen = data?.screen;
  if (screen === 'event' && typeof data?.id === 'number') router.push(`/event/${data.id}`);
  else if (screen === 'members' || screen === 'listings')
    router.navigate({ pathname: '/review', params: { tab: screen } });
  else if (screen === 'post' && typeof data?.id === 'number') router.push(`/post/${data.id}`);
  else if (screen === 'posts') router.navigate('/posts');
  else if (screen === 'message' && typeof data?.id === 'number') router.push(`/message/${data.id}`);
  else if (screen === 'messages') router.navigate('/messages');
  else if (screen === 'agenda') router.navigate({ pathname: '/events', params: { tab: 'agenda' } });
  else router.navigate('/');
}

function Gate() {
  const { state } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (state === 'loading') return;
    const onSignIn = segments[0] === 'sign-in';
    if (state === 'signedOut' && !onSignIn) router.replace('/sign-in');
    if (state === 'signedIn' && onSignIn) router.replace('/');
  }, [state, segments]);

  // A tapped notification: the one that opened the app, then any tapped while it runs.
  useEffect(() => {
    if (state !== 'signedIn' || Platform.OS === 'web') return;
    void Notifications.getLastNotificationResponseAsync().then((r) => {
      if (r) openFromNotification(r.notification.request.content.data);
    });
    const sub = Notifications.addNotificationResponseReceivedListener((r) =>
      openFromNotification(r.notification.request.content.data),
    );
    return () => sub.remove();
  }, [state]);

  if (state === 'loading') return <Loading />;
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.navy },
        headerTintColor: colors.paper,
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: colors.surface },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      <Stack.Screen name="event/[id]" options={{ title: 'Event' }} />
      <Stack.Screen name="event/scan" options={{ title: 'Scan a ticket', presentation: 'modal' }} />
      <Stack.Screen name="post/[id]" options={{ title: 'Post' }} />
      <Stack.Screen name="message/[id]" options={{ title: 'Message' }} />
      <Stack.Screen name="agenda/[id]" options={{ title: 'Tech agenda' }} />
      <Stack.Screen name="emails-sent" options={{ title: 'Emails we sent' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <StatusBar style="light" />
      <Gate />
    </AuthProvider>
  );
}
