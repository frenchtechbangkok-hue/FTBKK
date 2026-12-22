import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { api, type MessageDetail } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Badge, Button, Card, ErrorBox, H2, Loading, Muted, Screen, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';
import { ago, dayTime } from '../../src/format';

type Move = 'new' | 'answered' | 'handled' | 'spam' | 'deleted';

/**
 * One message from the contact form: the whole text, a reply sent by email from the site (the
 * answer comes back to the admin's own mailbox), notes for the team, and the folder buttons.
 */
export default function MessageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useLoad<MessageDetail>(`messages/${id}`);
  const [mode, setMode] = useState<'reply' | 'note' | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  const first = data.name === 'Anonymous' ? '' : (data.name.split(' ')[0] ?? '');

  const run = async (body: Record<string, unknown>, after?: () => void) => {
    setBusy(true);
    try {
      await api(`messages/${data.id}`, body);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setMode(null);
      setText('');
      after?.();
      await reload();
    } catch (e) {
      Alert.alert('Not done', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const open = (m: 'reply' | 'note') => {
    setMode(m);
    setText(m === 'reply' ? `Hello ${first},\n\n` : '');
  };

  const send = () =>
    Alert.alert(
      `Send your reply to ${data.email}?`,
      'It goes from the website. When they answer, it comes to your own email.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Send', onPress: () => void run({ action: 'reply', body: text }) },
      ],
    );

  const move = (action: Move) => {
    const go = () =>
      run({ action }, action === 'deleted' || action === 'spam' ? router.back : undefined);
    if (action === 'spam')
      Alert.alert(
        'Move to Spam?',
        `${data.email} is also blocked: their next messages go straight to Spam. Unblock in the web admin.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Spam', style: 'destructive', onPress: () => void go() },
        ],
      );
    else void go();
  };

  const moves = (
    [
      ['answered', 'Mark answered'],
      ['handled', 'Mark handled'],
      ['new', 'Back to Inbox'],
    ] as const
  ).filter(([s]) => s !== data.status);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={100}
    >
      <Screen>
        <Stack.Screen options={{ title: data.folderLabel }} />
        <Card style={{ gap: space(2) }}>
          <Text style={{ fontSize: 20, fontWeight: '700', color: colors.navy }}>{data.name}</Text>
          {data.company ? <Muted>{data.company}</Muted> : null}
          <Text
            style={{ color: colors.accent, fontSize: 15 }}
            onPress={() => Linking.openURL(`mailto:${data.email}`)}
            selectable
          >
            {data.email}
          </Text>
          <View style={styles.row}>
            <Badge label={data.topic} tone="accent" />
            <Muted style={{ fontSize: 13 }}>{dayTime(data.createdAt)}</Muted>
          </View>
          <Text style={[styles.body, { marginTop: space(2) }]} selectable>
            {data.message}
          </Text>
          {data.details.map((d) => (
            <Muted key={d.label} style={{ fontSize: 13 }}>
              {d.label}: {d.value}
            </Muted>
          ))}
        </Card>

        {mode ? (
          <Card style={{ gap: space(3) }}>
            <Text style={styles.title}>
              {mode === 'reply' ? `Reply to ${first || data.email}` : 'Note for the team'}
            </Text>
            <TextInput
              style={[
                styles.input,
                { minHeight: 160, paddingTop: 12, textAlignVertical: 'top', fontSize: 15 },
              ]}
              value={text}
              onChangeText={setText}
              multiline
              autoFocus
              accessibilityLabel={mode === 'reply' ? 'Your reply' : 'Note'}
            />
            {mode === 'reply' ? (
              <Muted style={{ fontSize: 13 }}>
                Signed with your first name and La French Tech Bangkok; their message is quoted
                below. The message then moves to Answered.
              </Muted>
            ) : null}
            <View style={{ flexDirection: 'row', gap: space(2) }}>
              <View style={{ flex: 1 }}>
                <Button label="Cancel" variant="secondary" onPress={() => setMode(null)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  label={mode === 'reply' ? 'Send' : 'Save note'}
                  busy={busy}
                  disabled={!text.trim() || (mode === 'reply' && text.trim() === `Hello ${first},`)}
                  onPress={mode === 'reply' ? send : () => void run({ action: 'note', body: text })}
                />
              </View>
            </View>
          </Card>
        ) : (
          <View style={{ gap: space(2) }}>
            {data.email ? <Button label="Reply" onPress={() => open('reply')} /> : null}
            <View style={{ flexDirection: 'row', gap: space(2), flexWrap: 'wrap' }}>
              {moves.map(([s, label]) => (
                <View key={s} style={{ flexGrow: 1 }}>
                  <Button
                    label={label}
                    variant="secondary"
                    small
                    busy={busy}
                    onPress={() => move(s)}
                  />
                </View>
              ))}
            </View>
            <Button label="Add a note" variant="quiet" onPress={() => open('note')} />
          </View>
        )}

        {data.notes.length ? <H2>History</H2> : null}
        {data.notes.map((n) => (
          <Card key={n.id} style={{ gap: space(1) }}>
            <Muted style={{ fontSize: 13 }}>
              {n.author.split('@')[0]} · {ago(n.at)}
            </Muted>
            <Text style={n.kind === 'status' ? styles.muted : styles.body} selectable>
              {n.body}
            </Text>
          </Card>
        ))}

        {!mode ? (
          <View style={{ flexDirection: 'row', gap: space(2) }}>
            <View style={{ flex: 1 }}>
              <Button label="Spam" variant="quiet" onPress={() => move('spam')} />
            </View>
            <View style={{ flex: 1 }}>
              <Button label="Delete" variant="quiet" onPress={() => move('deleted')} />
            </View>
          </View>
        ) : null}
      </Screen>
    </KeyboardAvoidingView>
  );
}
