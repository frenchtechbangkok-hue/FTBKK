import { useState } from 'react';
import { Alert, Image, Linking, Text, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { api, type PostDetail } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Badge, Button, Card, ErrorBox, Loading, Muted, Screen, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';
import { dayTime } from '../../src/format';

/**
 * The post's text, readable on a phone: Markdown shown as plain paragraphs (headings bold, the
 * link and image syntax reduced to their words). The web page is one tap away.
 */
function Body({ md }: { md: string }) {
  const blocks = md
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b && !/^\{\{.*\}\}$/.test(b));
  return (
    <View style={{ gap: space(3) }}>
      {blocks.map((b, i) => {
        const heading = /^#{1,6}\s+/.test(b);
        const text = b
          .replace(/^#{1,6}\s+/, '')
          .replace(/!\[([^\]]*)\]\([^)]*\)/g, '[picture: $1]')
          .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
          .replace(/(\*\*|__)(.*?)\1/g, '$2')
          .replace(/^[-*]\s+/gm, '• ');
        return (
          <Text
            key={i}
            style={heading ? [styles.title, { fontSize: 18, color: colors.navy }] : styles.body}
          >
            {text}
          </Text>
        );
      })}
    </View>
  );
}

export default function PostScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, error, reload } = useLoad<PostDetail>(`posts/${id}`);
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <ErrorBox message={error} onRetry={reload} /> : <Loading />;
  const live =
    data.status === 'published' && (!data.publishedAt || new Date(data.publishedAt) <= new Date());
  const scheduled = data.status === 'published' && !live;

  const change = (action: 'publish' | 'unpublish') =>
    Alert.alert(
      action === 'publish' ? 'Publish this post now?' : 'Take this post off the blog?',
      action === 'publish'
        ? 'It appears on the blog right away. Sharing on social media stays in the web admin.'
        : 'It goes back to draft; its web address stops working until it is published again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action === 'publish' ? 'Publish' : 'Unpublish',
          style: action === 'publish' ? 'default' : 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await api(`posts/${data.id}`, { action });
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              await reload();
            } catch (e) {
              Alert.alert('Not saved', e instanceof Error ? e.message : String(e));
            } finally {
              setBusy(false);
            }
          },
        },
      ],
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: data.status === 'draft' ? 'Draft' : 'Post' }} />
      <Card style={{ gap: space(3) }}>
        <Badge
          label={
            data.status === 'draft'
              ? 'Draft'
              : scheduled
                ? `Scheduled ${dayTime(data.publishedAt!)}`
                : 'Published'
          }
          tone={data.status === 'draft' ? 'warning' : scheduled ? 'accent' : 'success'}
        />
        <Text style={{ fontSize: 22, fontWeight: '700', color: colors.navy }}>{data.title}</Text>
        {data.authors.length ? <Muted>By {data.authors.join(', ')}</Muted> : null}
        {data.status === 'draft' || scheduled ? (
          <Button label="Publish now" onPress={() => change('publish')} busy={busy} />
        ) : (
          <Button
            label="Open on the blog"
            variant="secondary"
            onPress={() => Linking.openURL(data.url)}
          />
        )}
        <Button
          label="Edit on the web admin"
          variant="quiet"
          onPress={() => Linking.openURL(data.editUrl)}
        />
      </Card>
      {data.cover ? (
        <Image
          source={{ uri: data.cover }}
          style={{ width: '100%', aspectRatio: 1.9, borderRadius: 14 }}
          accessibilityLabel="Cover picture"
        />
      ) : null}
      <Card>
        {data.excerpt ? (
          <Text style={[styles.body, { fontStyle: 'italic', marginBottom: space(3) }]}>
            {data.excerpt}
          </Text>
        ) : null}
        <Body md={data.bodyMd} />
      </Card>
      {live ? (
        <Button
          label="Unpublish"
          variant="danger"
          onPress={() => change('unpublish')}
          busy={busy}
        />
      ) : null}
    </Screen>
  );
}
