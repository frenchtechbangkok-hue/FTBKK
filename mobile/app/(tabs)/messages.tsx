import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { MessageFolder, MessageRow, Messages } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import {
  Badge,
  Card,
  Empty,
  ErrorBox,
  Loading,
  Muted,
  Screen,
  Segments,
  styles,
} from '../../src/ui';
import { colors, space } from '../../src/theme';
import { ago } from '../../src/format';

const FOLDERS: { value: MessageFolder; label: string }[] = [
  { value: 'new', label: 'Inbox' },
  { value: 'answered', label: 'Answered' },
  { value: 'handled', label: 'Handled' },
];

function MessageCard({ m }: { m: MessageRow }) {
  return (
    <Pressable
      onPress={() => router.push(`/message/${m.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Message from ${m.name}`}
    >
      <Card style={{ gap: space(1) }}>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={[styles.title, { flex: 1 }]} numberOfLines={1}>
            {m.name}
            {m.company ? <Text style={styles.muted}> · {m.company}</Text> : null}
          </Text>
          <Muted style={{ fontSize: 13 }}>{ago(m.createdAt)}</Muted>
        </View>
        <Badge label={m.topic} tone="accent" />
        <Text style={styles.body} numberOfLines={3}>
          {m.preview}
        </Text>
      </Card>
    </Pressable>
  );
}

/** Messages people sent through the website's contact form, to read and answer from the phone. */
export default function MessagesScreen() {
  const params = useLocalSearchParams<{ folder?: string }>();
  const [folder, setFolder] = useState<MessageFolder>('new');
  useEffect(() => {
    const f = FOLDERS.find((x) => x.value === params.folder);
    if (f) setFolder(f.value);
  }, [params.folder]);
  const { data, error, refreshing, reload } = useLoad<Messages>(`messages?folder=${folder}`);
  const label = (f: (typeof FOLDERS)[number]) =>
    data && data.counts[f.value] ? `${f.label} ${data.counts[f.value]}` : f.label;
  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      <Segments
        value={folder}
        onChange={setFolder}
        options={FOLDERS.map((f) => ({ value: f.value, label: label(f) }))}
      />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!data ? (
        error ? null : (
          <Loading />
        )
      ) : data.messages.length ? (
        data.messages.map((m) => <MessageCard key={m.id} m={m} />)
      ) : (
        <Empty
          title={folder === 'new' ? 'Inbox is empty' : 'Nothing here yet'}
          text={
            folder === 'new'
              ? 'New messages from the contact form show up here.'
              : 'Messages move here once answered or handled.'
          }
        />
      )}
      <Pressable
        onPress={() => router.push('/emails-sent')}
        accessibilityRole="button"
        style={[styles.row, { justifyContent: 'center', paddingVertical: space(3) }]}
      >
        <Ionicons name="stats-chart-outline" size={18} color={colors.accent} />
        <Text style={{ color: colors.accent, fontSize: 15, fontWeight: '600' }}>
          Emails we sent: newsletters and figures
        </Text>
      </Pressable>
    </Screen>
  );
}
