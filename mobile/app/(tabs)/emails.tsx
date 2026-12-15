import { Linking, Pressable, Text, View } from 'react-native';
import type { Emails, Figures } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Card, Empty, ErrorBox, H2, Loading, Muted, Screen, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';
import { day, dayTime, pct } from '../../src/format';

function Rates({ f }: { f: Figures | null }) {
  if (!f) return <Muted style={{ fontSize: 13 }}>No delivery figures yet.</Muted>;
  const items = [
    ['Sent', String(f.sent)],
    ['Delivered', pct(f.delivered, f.sent)],
    ['Opened', pct(f.opened, f.delivered || f.sent)],
    ['Clicked', pct(f.clicked, f.delivered || f.sent)],
  ];
  return (
    <View style={{ flexDirection: 'row', marginTop: space(2) }}>
      {items.map(([label, value]) => (
        <View key={label} style={{ flex: 1 }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.navy }}>{value}</Text>
          <Muted style={{ fontSize: 12 }}>{label}</Muted>
        </View>
      ))}
    </View>
  );
}

export default function EmailsScreen() {
  const { data, error, refreshing, reload } = useLoad<Emails>('emails');
  if (!data)
    return error ? (
      <Screen>
        <ErrorBox message={error} onRetry={reload} />
      </Screen>
    ) : (
      <Loading />
    );
  const m = data.last30Days;
  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {error ? <ErrorBox message={error} /> : null}
      <H2>All emails, last 30 days</H2>
      <Card>
        <Rates f={m} />
        {m && (m.bounced || m.complained) ? (
          <Muted style={{ marginTop: space(2) }}>
            {m.bounced} bounced, {m.complained} marked as spam
          </Muted>
        ) : null}
      </Card>

      {data.scheduled.length ? <H2>Scheduled</H2> : null}
      {data.scheduled.map((n) => (
        <Pressable key={n.id} onPress={() => Linking.openURL(n.url)} accessibilityRole="link">
          <Card>
            <Text style={styles.title}>{n.subject}</Text>
            <Muted>{n.scheduledAt ? `Goes out ${dayTime(n.scheduledAt)}` : 'Scheduled'}</Muted>
          </Card>
        </Pressable>
      ))}

      <H2>Newsletters sent</H2>
      {data.newsletters.length ? (
        data.newsletters.map((n) => (
          <Pressable key={n.id} onPress={() => Linking.openURL(n.url)} accessibilityRole="link">
            <Card>
              <Text style={styles.title}>{n.subject}</Text>
              <Muted>
                {n.status === 'sending'
                  ? 'Sending now'
                  : n.status === 'failed'
                    ? 'Failed'
                    : n.sentAt
                      ? day(n.sentAt)
                      : ''}
                {n.recipients ? ` · ${n.sentCount ?? 0} of ${n.recipients} sent` : ''}
              </Muted>
              <Rates f={n.figures} />
            </Card>
          </Pressable>
        ))
      ) : (
        <Empty title="No newsletter sent yet" />
      )}

      <H2>Community emails</H2>
      {data.community.length ? (
        data.community.map((c) => (
          <Card key={c.id}>
            <Text style={styles.title}>{c.subject}</Text>
            <Muted>
              {day(c.at)} · {c.recipients} recipients · by {c.sentBy}
            </Muted>
            <Rates f={c.figures} />
          </Card>
        ))
      ) : (
        <Empty title="No community email sent yet" />
      )}
    </Screen>
  );
}
