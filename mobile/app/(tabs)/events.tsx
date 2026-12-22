import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { Agenda, AgendaRow, EventRow } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  H2,
  Loading,
  Muted,
  Screen,
  Segments,
  styles,
} from '../../src/ui';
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

function OurEvents() {
  const { data, error, reload } = useLoad<{ upcoming: EventRow[]; past: EventRow[] }>('events');
  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  return (
    <>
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
    </>
  );
}

/** A Tech agenda event (someone else's): picture, date, place, price, warnings. */
function AgendaCard({ e }: { e: AgendaRow }) {
  return (
    <Pressable onPress={() => router.push(`/agenda/${e.id}`)} accessibilityRole="button">
      <Card style={{ flexDirection: 'row', gap: space(3) }}>
        {e.image ? (
          <Image
            source={{ uri: e.image }}
            style={{ width: 72, height: 72, borderRadius: 10, backgroundColor: colors.line }}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <View style={{ flex: 1, gap: space(1) }}>
          <Muted style={{ fontSize: 13 }}>
            {e.when} · {e.city ?? e.region}
          </Muted>
          <Text style={styles.title} numberOfLines={2}>
            {e.title}
          </Text>
          {e.organiser ? (
            <Muted style={{ fontSize: 13 }} numberOfLines={1}>
              {e.organiser}
              {e.price ? ` · ${e.price}` : ''}
            </Muted>
          ) : null}
          <View style={[styles.row, { gap: space(2), flexWrap: 'wrap' }]}>
            {e.big ? <Badge label="Big conference" tone="brand" /> : null}
            {e.maybeDuplicate ? <Badge label="Maybe a duplicate" tone="warning" /> : null}
            {e.warnings ? <Badge label={`${e.warnings} to check`} tone="warning" /> : null}
          </View>
        </View>
      </Card>
    </Pressable>
  );
}

function TechAgenda() {
  const { data, error, reload } = useLoad<Agenda>('agenda');
  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  return (
    <>
      {error ? <ErrorBox message={error} /> : null}
      <H2>To review{data.review.length ? ` (${data.review.length})` : ''}</H2>
      {data.review.length ? (
        <>
          <Muted>Found by the agenda's checks. Publish the ones worth sharing.</Muted>
          {data.review.map((e) => (
            <AgendaCard key={e.id} e={e} />
          ))}
        </>
      ) : (
        <Empty title="Nothing to review" text="New events found by the checks show up here." />
      )}
      <H2>Published, coming up</H2>
      {data.upcoming.length ? (
        data.upcoming.map((e) => <AgendaCard key={e.id} e={e} />)
      ) : (
        <Empty title="No published event coming up" />
      )}
      {data.upcomingTotal > data.upcoming.length ? (
        <Muted>
          {data.upcomingTotal - data.upcoming.length} more on the web admin's Tech agenda page.
        </Muted>
      ) : null}
    </>
  );
}

type Tab = 'ours' | 'agenda';

export default function Events() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'agenda' ? 'agenda' : 'ours');
  useEffect(() => {
    if (params.tab === 'agenda' || params.tab === 'ours') setTab(params.tab);
  }, [params.tab]);
  const [pull, setPull] = useState(0);
  return (
    <Screen refreshing={false} onRefresh={() => setPull((n) => n + 1)}>
      <Segments
        value={tab}
        onChange={setTab}
        options={[
          { value: 'ours', label: 'Our events' },
          { value: 'agenda', label: 'Tech agenda' },
        ]}
      />
      {tab === 'ours' ? <OurEvents key={pull} /> : <TechAgenda key={pull} />}
    </Screen>
  );
}
