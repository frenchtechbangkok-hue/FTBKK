import { useState } from 'react';
import { Alert, Image, Linking, Text, View } from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { api, type AgendaDetail } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Badge, Button, Card, ErrorBox, H2, Loading, Muted, Screen, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';

type Action = 'publish' | 'reject' | 'hide' | 'review' | 'merge';

const STATUS: Record<
  AgendaDetail['status'],
  { label: string; tone: 'success' | 'warning' | 'neutral' }
> = {
  pending: { label: 'Being read', tone: 'neutral' },
  review: { label: 'To review', tone: 'warning' },
  published: { label: 'Published', tone: 'success' },
  hidden: { label: 'Hidden', tone: 'neutral' },
  rejected: { label: 'Not relevant', tone: 'neutral' },
};

const DONE: Record<Action, string> = {
  publish: 'Published on the Tech agenda.',
  reject: 'Marked as not relevant.',
  hide: 'Hidden from the Tech agenda.',
  review: 'Back in To review.',
  merge: 'Merged into the other event.',
};

/** One Tech agenda event (an event by someone else), with the team's decision buttons. */
export default function AgendaEventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload, setData } = useLoad<AgendaDetail>(`agenda/${id}`);
  const [busy, setBusy] = useState<Action | null>(null);
  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  const s = STATUS[data.status];

  const act = async (action: Action) => {
    setBusy(action);
    try {
      const next = await api<AgendaDetail>(`agenda/${data.id}`, { action });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      if (action === 'merge') {
        Alert.alert('Done', DONE.merge);
        router.back();
      } else {
        setData(next);
        // From To review, go back to the list for the next one.
        if (data.status === 'review') router.back();
      }
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const rows: [string, string | null][] = [
    ['When', data.when],
    ['Where', [data.venue, data.city ?? data.region].filter(Boolean).join(', ') || null],
    ['Address', data.address],
    ['Price', data.price],
    ['Organiser', data.organiser],
    ['Language', data.language],
    ['Topics', data.topics.join(', ') || null],
    ['Found via', data.foundVia || null],
    ['Suggested by', data.suggestedBy],
  ];

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Tech agenda' }} />
      {data.image ? (
        <Image
          source={{ uri: data.image }}
          style={{
            width: '100%',
            aspectRatio: 1.9,
            borderRadius: 14,
            backgroundColor: colors.line,
          }}
          resizeMode="cover"
          accessibilityLabel={`Picture of ${data.title}`}
        />
      ) : null}
      <Card style={{ gap: space(2) }}>
        <View style={[styles.row, { gap: space(2), flexWrap: 'wrap' }]}>
          <Badge label={s.label} tone={s.tone} />
          {data.big ? <Badge label="Big conference" tone="brand" /> : null}
        </View>
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.navy }}>{data.title}</Text>
        {data.summary ? <Text style={styles.body}>{data.summary}</Text> : null}
        {rows
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <Text key={k} style={styles.body}>
              <Text style={{ fontWeight: '600' }}>{k}: </Text>
              {v}
            </Text>
          ))}
      </Card>

      {data.notes.length || data.duplicateOf ? (
        <Card style={{ gap: space(2), borderColor: colors.warning }}>
          <Text style={[styles.title, { color: colors.warning }]}>To check</Text>
          {data.duplicateOf ? (
            <Text style={styles.body}>
              Maybe the same event as “{data.duplicateOf.title}” (
              {STATUS[data.duplicateOf.status as AgendaDetail['status']]?.label ??
                data.duplicateOf.status}
              ). Merge keeps that one; Publish keeps both.
            </Text>
          ) : null}
          {data.notes.map((n) => (
            <Text key={n} style={styles.body}>
              • {n}
            </Text>
          ))}
        </Card>
      ) : null}

      <View style={{ gap: space(2) }}>
        {data.status !== 'published' ? (
          <Button label="Publish" busy={busy === 'publish'} onPress={() => act('publish')} />
        ) : null}
        {data.duplicateOf ? (
          <Button
            label="Merge into the other event"
            variant="secondary"
            busy={busy === 'merge'}
            onPress={() => act('merge')}
          />
        ) : null}
        {data.status === 'review' || data.status === 'pending' ? (
          <Button
            label="Not relevant"
            variant="secondary"
            busy={busy === 'reject'}
            onPress={() => act('reject')}
          />
        ) : null}
        {data.status === 'published' ? (
          <Button
            label="Hide from the agenda"
            variant="danger"
            busy={busy === 'hide'}
            onPress={() => act('hide')}
          />
        ) : null}
        {data.status === 'hidden' || data.status === 'rejected' || data.status === 'published' ? (
          <Button
            label="Back to review"
            variant="quiet"
            busy={busy === 'review'}
            onPress={() => act('review')}
          />
        ) : null}
      </View>

      <Card style={{ gap: space(1) }}>
        <Button
          label="Open the organiser's page"
          variant="quiet"
          onPress={() => Linking.openURL(data.link)}
        />
        {data.publicUrl ? (
          <Button
            label="See it on our Tech agenda"
            variant="quiet"
            onPress={() => Linking.openURL(data.publicUrl!)}
          />
        ) : null}
        <Button
          label="Edit on the web admin"
          variant="quiet"
          onPress={() => Linking.openURL(data.editUrl)}
        />
      </Card>

      {data.description ? (
        <>
          <H2>About</H2>
          <Card>
            <Text style={styles.body} selectable>
              {data.description}
            </Text>
          </Card>
        </>
      ) : null}
      {data.lineup.length ? (
        <>
          <H2>Speakers</H2>
          <Card>
            <Muted>{data.lineup.join(' · ')}</Muted>
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
