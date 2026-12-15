import { Image, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import type { PostRow } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Badge, Card, Empty, ErrorBox, H2, Loading, Muted, Screen, styles } from '../../src/ui';
import { space } from '../../src/theme';
import { day } from '../../src/format';

function PostCard({ p }: { p: PostRow }) {
  const scheduled =
    p.status === 'published' && p.publishedAt && new Date(p.publishedAt) > new Date();
  return (
    <Pressable onPress={() => router.push(`/post/${p.id}`)} accessibilityRole="button">
      <Card style={{ flexDirection: 'row', gap: space(3) }}>
        {p.cover ? (
          <Image
            source={{ uri: p.cover }}
            style={{ width: 72, height: 72, borderRadius: 10 }}
            accessibilityIgnoresInvertColors
          />
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Badge
            label={
              p.status === 'draft'
                ? 'Draft'
                : scheduled
                  ? `Scheduled ${day(p.publishedAt!)}`
                  : `Published ${p.publishedAt ? day(p.publishedAt) : ''}`
            }
            tone={p.status === 'draft' ? 'warning' : scheduled ? 'accent' : 'success'}
          />
          <Text style={styles.title} numberOfLines={2}>
            {p.title}
          </Text>
          {p.authors.length ? <Muted numberOfLines={1}>{p.authors.join(', ')}</Muted> : null}
        </View>
      </Card>
    </Pressable>
  );
}

export default function Posts() {
  const { data, error, refreshing, reload } = useLoad<{ posts: PostRow[] }>('posts');
  if (!data)
    return error ? (
      <Screen>
        <ErrorBox message={error} onRetry={reload} />
      </Screen>
    ) : (
      <Loading />
    );
  const drafts = data.posts.filter((p) => p.status === 'draft');
  const published = data.posts.filter((p) => p.status === 'published');
  return (
    <Screen refreshing={refreshing} onRefresh={reload}>
      {error ? <ErrorBox message={error} /> : null}
      <H2>Drafts</H2>
      {drafts.length ? (
        drafts.map((p) => <PostCard key={p.id} p={p} />)
      ) : (
        <Empty title="No draft" text="Write posts in the web admin; publish them from here." />
      )}
      <H2>Published</H2>
      {published.map((p) => (
        <PostCard key={p.id} p={p} />
      ))}
    </Screen>
  );
}
