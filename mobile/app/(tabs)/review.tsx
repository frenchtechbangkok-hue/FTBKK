import { useEffect, useState } from 'react';
import { Alert, Linking, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { api, type Member, type ReviewItem } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import {
  Badge,
  Button,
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

type Tab = 'members' | 'listings';

/** A reason typed before a reject or a suspend (it is emailed / kept for the team). */
function ReasonBox({
  label,
  hint,
  onCancel,
  onConfirm,
}: {
  label: string;
  hint: string;
  onCancel: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <View style={{ gap: space(2), marginTop: space(3) }}>
      <Muted>{hint}</Muted>
      <TextInput
        style={[
          styles.input,
          { minHeight: 80, paddingTop: 12, textAlignVertical: 'top', fontSize: 15 },
        ]}
        value={reason}
        onChangeText={setReason}
        multiline
        accessibilityLabel="Reason"
        autoFocus
      />
      <View style={{ flexDirection: 'row', gap: space(2) }}>
        <View style={{ flex: 1 }}>
          <Button label="Cancel" variant="secondary" small onPress={onCancel} />
        </View>
        <View style={{ flex: 1 }}>
          <Button
            label={label}
            variant="danger"
            small
            busy={busy}
            disabled={reason.trim().length < 5}
            onPress={async () => {
              setBusy(true);
              await onConfirm(reason.trim());
              setBusy(false);
            }}
          />
        </View>
      </View>
    </View>
  );
}

function MemberCard({ m, onDone }: { m: Member; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [suspending, setSuspending] = useState(false);
  const act = async (body: object) => {
    try {
      await api('members', body);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Card>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Text style={[styles.title, { flex: 1 }]}>{m.name}</Text>
        <Muted style={{ fontSize: 12 }}>joined {ago(m.joinedAt)}</Muted>
      </View>
      {m.company || m.jobTitle ? (
        <Text style={styles.body}>{[m.jobTitle, m.company].filter(Boolean).join(' at ')}</Text>
      ) : null}
      <Muted>{m.profile}</Muted>
      {m.interests.length ? <Muted>Interests: {m.interests.join(', ')}</Muted> : null}
      {m.howHeard ? <Muted>Heard of us: {m.howHeard}</Muted> : null}
      <Muted selectable>{m.email}</Muted>
      {m.linkedin ? (
        <Text
          style={{ color: colors.accent, marginTop: space(1) }}
          onPress={() => Linking.openURL(m.linkedin!)}
        >
          LinkedIn profile
        </Text>
      ) : null}
      {m.reviewedBy ? (
        <Muted style={{ fontSize: 12, marginTop: space(1) }}>Reviewed by {m.reviewedBy}</Muted>
      ) : null}
      {suspending ? (
        <ReasonBox
          label="Suspend"
          hint="Why? For the team only: the member isn't told."
          onCancel={() => setSuspending(false)}
          onConfirm={(reason) => act({ action: 'suspend', ids: [m.id], reason })}
        />
      ) : m.status === 'active' && !m.reviewedBy ? (
        <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(3) }}>
          <View style={{ flex: 2 }}>
            <Button
              label="Looks good"
              small
              busy={busy}
              onPress={async () => {
                setBusy(true);
                await act({ action: 'review', ids: [m.id] });
                setBusy(false);
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Suspend" variant="danger" small onPress={() => setSuspending(true)} />
          </View>
        </View>
      ) : m.status === 'suspended' ? (
        <View style={{ marginTop: space(2) }}>
          <Badge label="Suspended" tone="warning" />
        </View>
      ) : null}
    </Card>
  );
}

function Members() {
  const [tab, setTab] = useState<'review' | 'recent'>('review');
  const { data, error, reload } = useLoad<{ members: Member[] }>(`members?tab=${tab}`);
  const [busy, setBusy] = useState(false);
  const list = data?.members ?? [];
  return (
    <>
      <Segments
        value={tab}
        onChange={setTab}
        options={[
          { value: 'review', label: 'To review' },
          { value: 'recent', label: 'Joined in 30 days' },
        ]}
      />
      {error ? <ErrorBox message={error} onRetry={reload} /> : null}
      {!data ? (
        <Loading />
      ) : !list.length ? (
        <Empty
          title={tab === 'review' ? 'No member to review' : 'Nobody joined in 30 days'}
          text="New members are active right away; reviewing them only marks that the team saw them."
        />
      ) : (
        <>
          {tab === 'review' && list.length > 1 ? (
            <Button
              label={`Mark all ${list.length} as reviewed`}
              variant="secondary"
              busy={busy}
              onPress={() =>
                Alert.alert('Mark all as reviewed?', `${list.length} members`, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Mark all',
                    onPress: async () => {
                      setBusy(true);
                      try {
                        await api('members', { action: 'review', ids: list.map((m) => m.id) });
                      } finally {
                        setBusy(false);
                        void reload();
                      }
                    },
                  },
                ])
              }
            />
          ) : null}
          {list.map((m) => (
            <MemberCard key={m.id} m={m} onDone={reload} />
          ))}
        </>
      )}
    </>
  );
}

function ListingCard({ it, onDone }: { it: ReviewItem; onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const decide = async (action: 'approve' | 'reject', reason = '') => {
    try {
      await api('listings', { action, kind: it.kind, id: it.id, reason });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      onDone();
    } catch (e) {
      Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
    }
  };
  return (
    <Card>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Badge label={it.kindLabel} tone="accent" />
        <Muted style={{ fontSize: 12 }}>{ago(it.at)}</Muted>
      </View>
      <Text style={[styles.title, { marginTop: space(2) }]}>{it.title}</Text>
      <View style={{ marginTop: space(2), gap: space(1) }}>
        {it.details.map((d) => (
          <Text key={d.label} style={styles.body}>
            <Text style={{ fontWeight: '600' }}>{d.label}: </Text>
            {d.value}
          </Text>
        ))}
        {it.diff.map((d) => (
          <View key={d.field} style={{ marginTop: space(1) }}>
            <Text style={{ fontWeight: '600', color: colors.ink }}>{d.field}</Text>
            <Muted style={{ textDecorationLine: 'line-through' }}>{d.before}</Muted>
            <Text style={styles.body}>{d.after}</Text>
          </View>
        ))}
      </View>
      {rejecting ? (
        <ReasonBox
          label="Reject"
          hint="Why? This is emailed to the person."
          onCancel={() => setRejecting(false)}
          onConfirm={(reason) => decide('reject', reason)}
        />
      ) : (
        <View style={{ flexDirection: 'row', gap: space(2), marginTop: space(3) }}>
          <View style={{ flex: 2 }}>
            <Button
              label="Approve"
              small
              busy={busy}
              onPress={async () => {
                setBusy(true);
                await decide('approve');
                setBusy(false);
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Button label="Reject" variant="danger" small onPress={() => setRejecting(true)} />
          </View>
        </View>
      )}
      <Text
        style={{ color: colors.accent, marginTop: space(3) }}
        onPress={() => Linking.openURL(it.url)}
      >
        Open the listing on the web admin
      </Text>
    </Card>
  );
}

function Listings() {
  const { data, error, reload } = useLoad<{ items: ReviewItem[] }>('listings');
  if (error) return <ErrorBox message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  if (!data.items.length)
    return (
      <Empty
        title="No listing to review"
        text="New listings, changes, claims and company memberships show up here."
      />
    );
  return (
    <>
      <Muted>Oldest first. Target: within 5 days. The person gets an email either way.</Muted>
      {data.items.map((it) => (
        <ListingCard key={`${it.kind}-${it.id}`} it={it} onDone={reload} />
      ))}
    </>
  );
}

export default function Review() {
  const params = useLocalSearchParams<{ tab?: string }>();
  const [tab, setTab] = useState<Tab>(params.tab === 'listings' ? 'listings' : 'members');
  useEffect(() => {
    if (params.tab === 'listings' || params.tab === 'members') setTab(params.tab);
  }, [params.tab]);
  return (
    <Screen>
      <Segments
        value={tab}
        onChange={setTab}
        options={[
          { value: 'members', label: 'Members' },
          { value: 'listings', label: 'Ecosystem listings' },
        ]}
      />
      {tab === 'members' ? <Members /> : <Listings />}
    </Screen>
  );
}
