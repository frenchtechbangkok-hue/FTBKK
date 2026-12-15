import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Linking,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { api, type EventDetail, type Person } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { setScanHandler } from '../../src/scan';
import { Badge, Button, ErrorBox, Loading, Muted, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';
import { dayTime, plural } from '../../src/format';

const normalize = (s: string) =>
  s
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');

/** People count: someone with 2 guests is 3 people at the door. */
const seats = (list: Person[]) => list.reduce((n, p) => n + 1 + p.guests, 0);

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, refreshing, reload, setData } = useLoad<EventDetail>(`events/${id}`);
  const [q, setQ] = useState('');

  const toggle = useCallback(
    async (p: Person, undo = p.status === 'attended') => {
      if (!data) return;
      try {
        const row = await api<{ status: Person['status'] }>('checkin', {
          id: p.id,
          eventId: data.event.id,
          undo,
        });
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setData({
          ...data,
          people: data.people.map((x) =>
            x.id === p.id
              ? { ...x, status: row.status, checkedInAt: undo ? null : new Date().toISOString() }
              : x,
          ),
        });
      } catch (e) {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        Alert.alert('Not checked in', e instanceof Error ? e.message : String(e));
        void reload();
      }
    },
    [data, setData, reload],
  );

  const people = useMemo(() => {
    if (!data) return [];
    const words = q.trim().toLowerCase();
    if (!words) return data.people;
    const code = normalize(q);
    return data.people.filter(
      (p) =>
        [p.name, p.email, p.company, p.phone]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(words) ||
        (code.length >= 4 && p.code.includes(code)),
    );
  }, [data, q]);

  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  const { event } = data;
  const going = data.people.filter((p) => p.status !== 'waitlist');
  const inside = data.people.filter((p) => p.status === 'attended');
  const canCheckIn = !event.noCheckIn && !event.noRegistration;

  const scan = () => {
    setScanHandler((text) => {
      const code = normalize(text.split(/[/=?]/).pop() ?? text);
      const p = data.people.find((x) => x.code === code);
      if (!p) return { ok: false, message: 'No registration with this ticket for this event.' };
      if (p.status === 'attended') return { ok: true, message: `${p.name} is already checked in.` };
      void toggle(p, false);
      return {
        ok: true,
        message: `${p.name} checked in${p.guests ? ` with ${plural(p.guests, 'guest')}` : ''}.`,
      };
    });
    router.push('/event/scan');
  };

  return (
    <>
      <Stack.Screen options={{ title: event.title }} />
      <FlatList
        style={{ backgroundColor: colors.surface }}
        contentContainerStyle={{ padding: space(4), gap: space(2), paddingBottom: space(12) }}
        data={people}
        keyExtractor={(p) => String(p.id)}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={reload} tintColor={colors.brand} />
        }
        ListHeaderComponent={
          <View style={{ gap: space(3), marginBottom: space(2) }}>
            <Muted>
              {dayTime(event.startsAt)}
              {event.venue ? ` · ${event.venue}` : ''}
            </Muted>
            <View style={{ flexDirection: 'row', gap: space(3) }}>
              <View style={[styles.card, { flex: 1, padding: space(3) }]}>
                <Muted>Registered</Muted>
                <Text style={{ fontSize: 26, fontWeight: '700', color: colors.navy }}>
                  {seats(going)}
                  {event.capacity ? (
                    <Text style={{ fontSize: 16, color: colors.muted }}> / {event.capacity}</Text>
                  ) : null}
                </Text>
              </View>
              {canCheckIn ? (
                <View style={[styles.card, { flex: 1, padding: space(3) }]}>
                  <Muted>Checked in</Muted>
                  <Text style={{ fontSize: 26, fontWeight: '700', color: colors.success }}>
                    {seats(inside)}
                  </Text>
                </View>
              ) : null}
              {event.waitlist ? (
                <View style={[styles.card, { flex: 1, padding: space(3) }]}>
                  <Muted>Waitlist</Muted>
                  <Text style={{ fontSize: 26, fontWeight: '700', color: colors.warning }}>
                    {event.waitlist}
                  </Text>
                </View>
              ) : null}
            </View>
            {canCheckIn ? <Button label="Scan a ticket" onPress={scan} /> : null}
            <TextInput
              style={styles.input}
              value={q}
              onChangeText={setQ}
              placeholder="Search name, email, company or code"
              placeholderTextColor={colors.muted}
              autoCorrect={false}
              clearButtonMode="while-editing"
              accessibilityLabel="Search attendees"
            />
            <View style={[styles.row, { justifyContent: 'space-between' }]}>
              <Text style={{ color: colors.accent }} onPress={() => Linking.openURL(event.url)}>
                Public page
              </Text>
              {canCheckIn ? (
                <Text
                  style={{ color: colors.accent }}
                  onPress={() => Linking.openURL(data.webCheckIn)}
                >
                  Walk-ins: web check-in
                </Text>
              ) : null}
            </View>
          </View>
        }
        ListEmptyComponent={<Muted>{q ? 'Nobody matches.' : 'No registration yet.'}</Muted>}
        renderItem={({ item: p }) => {
          const here = p.status === 'attended';
          return (
            <Pressable
              disabled={!canCheckIn || p.status === 'waitlist'}
              onPress={() =>
                here
                  ? Alert.alert(`Undo ${p.name}'s check-in?`, undefined, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Undo', style: 'destructive', onPress: () => void toggle(p, true) },
                    ])
                  : void toggle(p, false)
              }
              accessibilityRole="button"
              accessibilityState={{ checked: here }}
              accessibilityHint={canCheckIn ? (here ? 'Undo the check-in' : 'Check in') : undefined}
              style={({ pressed }) => [
                styles.card,
                styles.row,
                { padding: space(3) },
                here && { borderColor: colors.success, backgroundColor: '#F1FAF4' },
                pressed && { opacity: 0.7 },
              ]}
            >
              {canCheckIn ? (
                <Ionicons
                  name={here ? 'checkmark-circle' : 'ellipse-outline'}
                  size={30}
                  color={here ? colors.success : colors.line}
                />
              ) : null}
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>
                  {p.name}
                  {p.guests ? <Text style={{ color: colors.muted }}> +{p.guests}</Text> : null}
                </Text>
                {p.company ? <Muted>{p.company}</Muted> : null}
                {p.note ? <Muted style={{ fontStyle: 'italic' }}>“{p.note}”</Muted> : null}
              </View>
              {p.status === 'waitlist' ? (
                <Badge label="Waitlist" tone="warning" />
              ) : p.walkIn ? (
                <Badge label="Walk-in" />
              ) : null}
            </Pressable>
          );
        }}
      />
    </>
  );
}
