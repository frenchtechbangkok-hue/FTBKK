import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { EventRow } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Badge, Card, Empty, ErrorBox, H2, Loading, Muted, Screen, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';
import { dayTime } from '../../src/format';

function Fill({ value, of }: { value: number; of: number | null }) {
  if (!of) return null;
  return (
    <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.line, marginTop: space(2) }}>
      <View
        style={{
          height: 6,
          borderRadius: 3,
          width: `${Math.min(100, (value / of) * 100)}%`,
          backgroundColor: value >= of ? colors.brand : colors.accent,
        }}
      />
    </View>
  );
}

function EventCard({ e, past }: { e: EventRow; past?: boolean }) {
  return (
    <Pressable onPress={() => router.push(`/event/${e.id}`)} accessibilityRole="button">
      <Card>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Muted>{dayTime(e.startsAt)}</Muted>
          {e.status === 'draft' ? (
            <Badge label="Draft" />
          ) : e.online ? (
            <Badge label="Online" tone="accent" />
          ) : null}
        </View>
        <Text style={[styles.title, { marginTop: space(1) }]}>{e.title}</Text>
        {e.venue ? <Muted>{e.venue}</Muted> : null}
        <Text style={[styles.body, { marginTop: space(1) }]}>
          {e.noRegistration
            ? 'No registration needed'
            : past
              ? `${e.attended} came of ${e.registered} registered`
              : `${e.registered}${e.capacity ? ` / ${e.capacity}` : ''} registered${e.waitlist ? ` · ${e.waitlist} waitlist` : ''}${e.attended ? ` · ${e.attended} checked in` : ''}`}
        </Text>
        {!past && !e.noRegistration ? <Fill value={e.registered} of={e.capacity} /> : null}
      </Card>
    </Pressable>
  );
}

export default function Events() {
  const { data, error, refreshing, reload } = useLoad<{ upcoming: EventRow[]; past: EventRow[] }>(
    'events',
  );
  if (!data)
    return error ? (
      <Screen>
        <ErrorBox message={error} onRetry={reload} />
      </Screen>
    ) : (
      <Loading />
    );
  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {error ? <ErrorBox message={error} /> : null}
      <H2>Coming up</H2>
      {data.upcoming.length ? (
        data.upcoming.map((e) => <EventCard key={e.id} e={e} />)
      ) : (
        <Empty title="No upcoming event" text="Create events in the web admin." />
      )}
      {data.past.length ? <H2>Recent</H2> : null}
      {data.past.map((e) => (
        <EventCard key={e.id} e={e} past />
      ))}
    </Screen>
  );
}
