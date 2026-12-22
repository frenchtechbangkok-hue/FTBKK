import { Linking, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { Home } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Badge, Card, ErrorBox, H2, Loading, Muted, Screen, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';
import { ago, dayTime } from '../../src/format';

function Figure({ label, total, previous }: { label: string; total: number; previous: number }) {
  const diff = total - previous;
  return (
    <Card style={{ flex: 1 }}>
      <Muted>{label}</Muted>
      <Text style={{ fontSize: 30, fontWeight: '700', color: colors.navy }}>{total}</Text>
      <Text
        style={{
          fontSize: 13,
          color: diff > 0 ? colors.success : diff < 0 ? colors.danger : colors.muted,
        }}
      >
        {diff === 0
          ? 'Same as the week before'
          : `${diff > 0 ? '+' : '−'}${Math.abs(diff)} vs the week before`}
      </Text>
    </Card>
  );
}

export default function HomeScreen() {
  const { data, error, refreshing, reload } = useLoad<Home>('home');
  if (!data)
    return error ? (
      <Screen>
        <ErrorBox message={error} onRetry={reload} />
      </Screen>
    ) : (
      <Loading />
    );
  const open = (w: Home['waiting'][number]) => {
    if (w.screen === 'members' || w.screen === 'listings')
      router.navigate({ pathname: '/review', params: { tab: w.screen } });
    else if (w.screen === 'posts') router.navigate('/posts');
    else if (w.screen === 'messages') router.navigate('/messages');
    else if (w.screen === 'agenda')
      router.navigate({ pathname: '/events', params: { tab: 'agenda' } });
    else void Linking.openURL(w.url);
  };
  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {error ? <ErrorBox message={error} /> : null}
      <Text
        style={{ fontSize: 24, fontWeight: '700', color: colors.navy }}
        accessibilityRole="header"
      >
        {data.greeting}
      </Text>

      <H2>Waiting for you</H2>
      {data.waiting.length ? (
        <Card style={{ padding: 0 }}>
          {data.waiting.map((w, i) => (
            <Pressable
              key={w.label}
              onPress={() => open(w)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.row,
                { padding: space(4), borderTopWidth: i ? 1 : 0, borderColor: colors.line },
                pressed && { backgroundColor: colors.surface },
              ]}
            >
              <View
                style={{
                  minWidth: 34,
                  height: 34,
                  borderRadius: 17,
                  backgroundColor: colors.brand,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 6,
                }}
              >
                <Text style={{ color: colors.paper, fontWeight: '700' }}>{w.count}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{w.label}</Text>
                {w.note ? (
                  <Text style={{ fontSize: 13, color: w.alert ? colors.danger : colors.muted }}>
                    {w.note}
                  </Text>
                ) : null}
              </View>
              <Ionicons
                name={w.screen ? 'chevron-forward' : 'open-outline'}
                size={18}
                color={colors.muted}
              />
            </Pressable>
          ))}
        </Card>
      ) : (
        <Card>
          <Text style={styles.title}>All clear</Text>
          <Muted>Nothing to review right now.</Muted>
        </Card>
      )}

      <H2>Last 7 days</H2>
      <View style={{ flexDirection: 'row', gap: space(3) }}>
        <Figure label="Registrations" {...data.week.registrations} />
        <Figure label="New members" {...data.week.members} />
      </View>

      <H2>Next events</H2>
      {data.events.length ? (
        data.events.map((e) => (
          <Pressable
            key={e.id}
            onPress={() => router.push(`/event/${e.id}`)}
            accessibilityRole="button"
          >
            <Card>
              <View style={[styles.row, { justifyContent: 'space-between' }]}>
                <Badge
                  label={e.when}
                  tone={e.when === 'today' || e.when === 'now' ? 'brand' : 'accent'}
                />
                <Muted>{dayTime(e.startsAt)}</Muted>
              </View>
              <Text style={[styles.title, { marginTop: space(2) }]}>{e.title}</Text>
              <Muted>
                {e.noRegistration
                  ? 'No registration needed'
                  : `${e.registered}${e.capacity ? ` / ${e.capacity}` : ''} registered${e.waitlist ? `, ${e.waitlist} on the waitlist` : ''}`}
              </Muted>
            </Card>
          </Pressable>
        ))
      ) : (
        <Muted>No upcoming event published.</Muted>
      )}

      <H2>Latest activity</H2>
      <Card style={{ gap: space(3) }}>
        {data.activity.map((a, i) => (
          <View key={i} style={{ flexDirection: 'row', gap: space(2) }}>
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                marginTop: 7,
                backgroundColor:
                  a.kind === 'registration'
                    ? colors.brand
                    : a.kind === 'member'
                      ? colors.accent
                      : a.kind === 'listing'
                        ? colors.success
                        : colors.muted,
              }}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.body}>{a.text}</Text>
              <Muted style={{ fontSize: 12 }}>{ago(a.at)}</Muted>
            </View>
          </View>
        ))}
      </Card>
    </Screen>
  );
}
