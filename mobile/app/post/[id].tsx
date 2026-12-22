import { useState } from 'react';
import { Alert, Image, Linking, Platform, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Stack, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { SITE_URL, api, type PostDetail } from '../../src/api';
import { useLoad } from '../../src/useLoad';
import { Badge, Button, Card, ErrorBox, Loading, Muted, Screen, styles } from '../../src/ui';
import { colors, space } from '../../src/theme';
import { dayTime } from '../../src/format';

/**
 * For an older site without the HTML preview: Markdown shown as plain paragraphs (headings bold, the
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

/** The page around the post's HTML: the blog's look, pictures fitted to the phone's width. */
const page = (html: string) => `<!doctype html><html><head>
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>
  body { margin: 0; padding: 0; font: 16px/1.55 -apple-system, system-ui, Roboto, sans-serif;
    color: ${colors.ink}; background: ${colors.paper}; overflow-wrap: break-word; }
  h1, h2, h3, h4 { color: ${colors.navy}; line-height: 1.25; margin: 1.2em 0 .5em; }
  h1 { font-size: 24px; } h2 { font-size: 21px; } h3 { font-size: 18px; }
  p, ul, ol, blockquote, table { margin: 0 0 1em; }
  a { color: ${colors.accent}; }
  img { max-width: 100%; height: auto; border-radius: 10px; display: block; margin: 1em auto; }
  blockquote { border-left: 3px solid ${colors.line}; padding-left: 12px; color: ${colors.muted}; }
  table { border-collapse: collapse; width: 100%; font-size: 14px; display: block; overflow-x: auto; }
  th, td { border: 1px solid ${colors.line}; padding: 6px 8px; text-align: left; }
  #post > :first-child { margin-top: 0; }
</style></head><body><div id="post">${html}</div>
<script>
  // Tell the app the page's height so it can show the whole post without a second scroll.
  function size() { window.ReactNativeWebView.postMessage(String(document.getElementById('post').scrollHeight)); }
  window.addEventListener('load', size);
  Array.from(document.images).forEach(function (i) { i.addEventListener('load', size); });
  new ResizeObserver(size).observe(document.getElementById('post'));
  size();
</script></body></html>`;

/** The post as the blog shows it, pictures included; a tapped link opens in the browser. */
function Preview({ html }: { html: string }) {
  const [height, setHeight] = useState(300);
  return (
    <WebView
      originWhitelist={['*']}
      source={{ html: page(html), baseUrl: SITE_URL }}
      style={{ height, backgroundColor: 'transparent' }}
      scrollEnabled={false}
      onMessage={(e) => {
        const h = Number(e.nativeEvent.data);
        if (h > 0) setHeight(Math.ceil(h) + 8);
      }}
      onShouldStartLoadWithRequest={(r) => {
        // The page itself loads in place; any link the person taps opens outside the app.
        // (Android only asks for later loads, which are always taps; iOS says which.)
        if (Platform.OS === 'ios' && r.navigationType !== 'click') return true;
        void Linking.openURL(r.url);
        return false;
      }}
      setSupportMultipleWindows={false}
      accessibilityLabel="Post text"
    />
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
        {data.html ? <Preview html={data.html} /> : <Body md={data.bodyMd} />}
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
